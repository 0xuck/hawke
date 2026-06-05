import Firecrawl from '@mendable/firecrawl-js';
import sharp from 'sharp';
import { env } from '@/lib/env';
import { ErrorCode, PipelineError, USER_MESSAGES } from '@/lib/errors';
import { isBotProtected, isLoginWall, MIN_HTML_LENGTH } from './detect';
import { readPngDimensions } from './png';
import { SECTION_MEASURE_SCRIPT, readDomBlocksFromActions } from './dom-measure';
import type { DomBlockT } from '@/lib/schemas/dom-blocks';

// Higher than the original 30s: we now run executeJavascript + a second full-page
// screenshot action. Very long pages (e.g. stripe.com) need a generous budget to
// render and stitch two full-page captures.
const SCRAPE_TIMEOUT_MS = 110_000;
// Anthropic vision rejects images whose width or height exceeds 8000px. Full-page
// screenshots of long landing pages routinely exceed that, so we downscale the
// vision-bound buffer to fit. The aspect ratio is preserved, so section regions
// (normalized fractions) still map correctly onto the full-res CDN image used for display.
const MAX_VISION_EDGE = 7800;

async function capForVision(buf: Buffer): Promise<Buffer> {
  try {
    const meta = await sharp(buf).metadata();
    if ((meta.height ?? 0) <= MAX_VISION_EDGE && (meta.width ?? 0) <= MAX_VISION_EDGE) return buf;
    return await sharp(buf)
      .resize({ width: MAX_VISION_EDGE, height: MAX_VISION_EDGE, fit: 'inside', withoutEnlargement: true })
      .png()
      .toBuffer();
  } catch {
    return buf;
  }
}

interface ScrapeMeta {
  title?: string | null;
  description?: string | null;
  ogDescription?: string | null;
  statusCode?: number;
}

export interface ScrapedPage {
  screenshot: Buffer;
  screenshotUrl: string;
  screenshotWidth: number;
  screenshotHeight: number;
  // EXPERIMENTAL (section-boundary harness): DOM-measured section blocks and a
  // second full-page screenshot captured via a `screenshot` action AFTER the JS
  // measurement, so geometry and that screenshot share the same final layout.
  domBlocks: DomBlockT[];
  actionScreenshotUrl: string;
  actionScreenshotWidth: number;
  actionScreenshotHeight: number;
  rawHtml: string;
  metadata: {
    title: string;
    description: string | null;
    ogDescription: string | null;
    sourceUrl: string;
  };
}

let _client: Firecrawl | null = null;
function client(): Firecrawl {
  if (!_client) _client = new Firecrawl({ apiKey: env.FIRECRAWL_API_KEY });
  return _client;
}

async function fetchScreenshot(url: string): Promise<Buffer> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch screenshot: ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

export async function scrape(url: string, signal?: AbortSignal): Promise<ScrapedPage> {
  const initial = await firecrawlScrape(url, 2000, signal);
  return await postProcess(url, initial, /* allowRetry */ true, signal);
}

async function firecrawlScrape(
  url: string,
  waitForMs: number,
  signal?: AbortSignal,
): Promise<{ html: string; screenshotUrl: string; metadata: ScrapeMeta; statusCode: number; domBlocks: DomBlockT[]; actionScreenshotUrl: string }> {
  try {
    const doc = await client().scrape(url, {
      formats: ['html', { type: 'screenshot', fullPage: true }],
      actions: [
        { type: 'executeJavascript', script: SECTION_MEASURE_SCRIPT },
        { type: 'screenshot', fullPage: true },
      ],
      waitFor: waitForMs,
      timeout: SCRAPE_TIMEOUT_MS,
    });
    if (signal?.aborted) throw new PipelineError(ErrorCode.PIPELINE_TIMEOUT, USER_MESSAGES[ErrorCode.PIPELINE_TIMEOUT], 'scrape', true);
    const meta = (doc.metadata ?? {}) as ScrapeMeta;
    const actionScreenshots = (doc.actions as { screenshots?: string[] } | undefined)?.screenshots;
    return {
      html: doc.html ?? '',
      screenshotUrl: doc.screenshot ?? '',
      metadata: meta,
      statusCode: meta.statusCode ?? 200,
      domBlocks: readDomBlocksFromActions(doc.actions),
      actionScreenshotUrl: actionScreenshots?.[0] ?? '',
    };
  } catch (e) {
    if (e instanceof PipelineError) throw e;
    const msg = String((e as { message?: string })?.message ?? e);
    if (msg.includes('AbortError') || msg.includes('aborted')) {
      throw new PipelineError(ErrorCode.SCRAPE_TIMEOUT, USER_MESSAGES[ErrorCode.SCRAPE_TIMEOUT], 'scrape', true, e);
    }
    if (msg.includes('ENOTFOUND') || msg.includes('ECONNREFUSED') || msg.includes('DNS')) {
      throw new PipelineError(ErrorCode.UNREACHABLE_URL, USER_MESSAGES[ErrorCode.UNREACHABLE_URL], 'scrape', false, e);
    }
    if (msg.includes('timeout') || msg.includes('TIMEOUT')) {
      throw new PipelineError(ErrorCode.SCRAPE_TIMEOUT, USER_MESSAGES[ErrorCode.SCRAPE_TIMEOUT], 'scrape', true, e);
    }
    throw new PipelineError(ErrorCode.FIRECRAWL_API_ERROR, USER_MESSAGES[ErrorCode.FIRECRAWL_API_ERROR], 'scrape', true, e);
  }
}

async function postProcess(
  url: string,
  result: { html: string; screenshotUrl: string; metadata: ScrapeMeta; statusCode: number; domBlocks: DomBlockT[]; actionScreenshotUrl: string },
  allowRetry: boolean,
  signal?: AbortSignal,
): Promise<ScrapedPage> {
  if (isBotProtected({ statusCode: result.statusCode, html: result.html })) {
    throw new PipelineError(ErrorCode.BOT_PROTECTION, USER_MESSAGES[ErrorCode.BOT_PROTECTION], 'scrape', false);
  }
  if (isLoginWall(result.html, { title: result.metadata?.title })) {
    throw new PipelineError(ErrorCode.LOGIN_WALL, USER_MESSAGES[ErrorCode.LOGIN_WALL], 'scrape', false);
  }
  if (result.html.length < MIN_HTML_LENGTH) {
    if (!allowRetry) {
      throw new PipelineError(ErrorCode.CONTENT_TOO_SPARSE, USER_MESSAGES[ErrorCode.CONTENT_TOO_SPARSE], 'scrape', false);
    }
    const retried = await firecrawlScrape(url, 6000, signal);
    return await postProcess(url, retried, /* allowRetry */ false, signal);
  }
  if (!result.screenshotUrl) {
    throw new PipelineError(ErrorCode.FIRECRAWL_API_ERROR, 'Firecrawl returned no screenshot.', 'scrape', true);
  }
  const original = await fetchScreenshot(result.screenshotUrl);
  const screenshot = await capForVision(original);
  const { width, height } = readPngDimensions(screenshot);

  // Action screenshot is display-only for the comparison harness: fetch it just to
  // read its pixel dimensions (for the crop aspect ratio). Tolerate any failure.
  let actionScreenshotWidth = 0;
  let actionScreenshotHeight = 0;
  if (result.actionScreenshotUrl) {
    try {
      const actionBuf = await fetchScreenshot(result.actionScreenshotUrl);
      const dims = readPngDimensions(actionBuf);
      actionScreenshotWidth = dims.width;
      actionScreenshotHeight = dims.height;
    } catch {
      // display-only; ignore
    }
  }

  return {
    screenshot,
    screenshotUrl: result.screenshotUrl,
    screenshotWidth: width,
    screenshotHeight: height,
    domBlocks: result.domBlocks,
    actionScreenshotUrl: result.actionScreenshotUrl,
    actionScreenshotWidth,
    actionScreenshotHeight,
    rawHtml: result.html,
    metadata: {
      title: result.metadata?.title ?? '',
      description: result.metadata?.description ?? null,
      ogDescription: result.metadata?.ogDescription ?? null,
      sourceUrl: url,
    },
  };
}
