import Firecrawl from '@mendable/firecrawl-js';
import sharp from 'sharp';
import { env } from '@/lib/env';
import { ErrorCode, PipelineError, USER_MESSAGES } from '@/lib/errors';
import { isBotProtected, isLoginWall, MIN_HTML_LENGTH } from './detect';
import { readPngDimensions } from './png';
import { SECTION_MEASURE_SCRIPT, readMeasureResult } from './dom-measure';
import { isLikelyIncomplete, isTruncatedCapture } from './capture-guard';
import type { DomBlockT } from '@/lib/schemas/dom-blocks';

// One full-page screenshot (format) + a cheap executeJavascript measurement action.
// Banking/heavy sites can be slow to fully render; give them headroom.
const SCRAPE_TIMEOUT_MS = 70_000;
// Longer wait used on the single retry (sparse HTML or too-short render) to give
// dynamic/lazy content time to load before we capture again.
const RETRY_WAIT_MS = 9_000;
// Anthropic vision rejects images whose width or height exceeds 8000px. Full-page
// screenshots of long landing pages routinely exceed that, so we downscale the
// vision-bound buffer to fit. The aspect ratio is preserved, so section regions
// (normalized fractions) still map correctly onto the full-res CDN image used for display.
const MAX_VISION_EDGE = 7800;

/**
 * Some pages report a `scrollHeight` far larger than their visible content (an
 * oversized/off-screen element), and Firecrawl's fullPage capture then returns a
 * gigantic mostly-empty screenshot (e.g. 1920×99840) that downscales to an unusable
 * sliver and breaks fraction↔screenshot alignment. When the measured real content
 * height (CSS px, scaled to screenshot px) is much shorter than the capture, crop
 * the screenshot down to the real content so it matches the DOM-measured fractions.
 */
async function capContentHeight(buf: Buffer, vw: number, contentPx: number): Promise<Buffer> {
  if (!(vw > 0) || !(contentPx > 0)) return buf;
  try {
    const meta = await sharp(buf).metadata();
    const w = meta.width ?? 0;
    const h = meta.height ?? 0;
    if (w <= 0 || h <= 0) return buf;
    const target = Math.round(contentPx * (w / vw));
    if (target >= 200 && target < h && h > target * 1.3) {
      return await sharp(buf).extract({ left: 0, top: 0, width: w, height: target }).png().toBuffer();
    }
    return buf;
  } catch {
    return buf;
  }
}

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
  // EXPERIMENTAL (section-boundary harness): DOM-measured section blocks.
  domBlocks: DomBlockT[];
  // True when the page likely didn't fully render (short content) — framing/crops
  // for below-fold sections may be missing or cut; consumers should treat low-confidence.
  incompleteCapture: boolean;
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
): Promise<{ html: string; screenshotUrl: string; metadata: ScrapeMeta; statusCode: number; domBlocks: DomBlockT[]; vw: number; contentPx: number }> {
  try {
    const doc = await client().scrape(url, {
      formats: ['html', { type: 'screenshot', fullPage: true }],
      actions: [{ type: 'executeJavascript', script: SECTION_MEASURE_SCRIPT }],
      waitFor: waitForMs,
      timeout: SCRAPE_TIMEOUT_MS,
    });
    if (signal?.aborted) throw new PipelineError(ErrorCode.PIPELINE_TIMEOUT, USER_MESSAGES[ErrorCode.PIPELINE_TIMEOUT], 'scrape', true);
    const meta = (doc.metadata ?? {}) as ScrapeMeta;
    const measure = readMeasureResult(doc.actions);
    return {
      html: doc.html ?? '',
      screenshotUrl: doc.screenshot ?? '',
      metadata: meta,
      statusCode: meta.statusCode ?? 200,
      domBlocks: measure.blocks,
      vw: measure.vw,
      contentPx: measure.contentPx,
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
  result: { html: string; screenshotUrl: string; metadata: ScrapeMeta; statusCode: number; domBlocks: DomBlockT[]; vw: number; contentPx: number },
  allowRetry: boolean,
  signal?: AbortSignal,
): Promise<ScrapedPage> {
  if (isBotProtected({ statusCode: result.statusCode, html: result.html })) {
    throw new PipelineError(ErrorCode.BOT_PROTECTION, USER_MESSAGES[ErrorCode.BOT_PROTECTION], 'scrape', false);
  }
  if (isLoginWall(result.html, { title: result.metadata?.title })) {
    throw new PipelineError(ErrorCode.LOGIN_WALL, USER_MESSAGES[ErrorCode.LOGIN_WALL], 'scrape', false);
  }
  const sparse = result.html.length < MIN_HTML_LENGTH;
  const domShort = isLikelyIncomplete(result.contentPx);
  // Retry once with a longer wait when the HTML is sparse OR the DOM rendered too
  // short (dynamic/lazy content not yet loaded). The longer wait gives it time.
  if ((sparse || domShort) && allowRetry) {
    const retried = await firecrawlScrape(url, RETRY_WAIT_MS, signal);
    return await postProcess(url, retried, /* allowRetry */ false, signal);
  }
  if (sparse) {
    throw new PipelineError(ErrorCode.CONTENT_TOO_SPARSE, USER_MESSAGES[ErrorCode.CONTENT_TOO_SPARSE], 'scrape', false);
  }
  if (!result.screenshotUrl) {
    throw new PipelineError(ErrorCode.FIRECRAWL_API_ERROR, 'Firecrawl returned no screenshot.', 'scrape', true);
  }
  const original = await fetchScreenshot(result.screenshotUrl);

  // The screenshot can be truncated (Firecrawl captured fewer pixels than the DOM's
  // real content). Retry once with a longer wait; if still truncated, flag the result.
  const origDims = readPngDimensions(original);
  const truncated = isTruncatedCapture(origDims.height, origDims.width, result.vw, result.contentPx);
  if (truncated && allowRetry) {
    const retried = await firecrawlScrape(url, RETRY_WAIT_MS, signal);
    return await postProcess(url, retried, /* allowRetry */ false, signal);
  }

  const contentCapped = await capContentHeight(original, result.vw, result.contentPx);
  const screenshot = await capForVision(contentCapped);
  const { width, height } = readPngDimensions(screenshot);

  return {
    screenshot,
    screenshotUrl: result.screenshotUrl,
    screenshotWidth: width,
    screenshotHeight: height,
    domBlocks: result.domBlocks,
    incompleteCapture: domShort || truncated,
    rawHtml: result.html,
    metadata: {
      title: result.metadata?.title ?? '',
      description: result.metadata?.description ?? null,
      ogDescription: result.metadata?.ogDescription ?? null,
      sourceUrl: url,
    },
  };
}
