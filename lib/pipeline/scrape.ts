import sharp from 'sharp';
import { ErrorCode, PipelineError, USER_MESSAGES } from '@/lib/errors';
import { isBotProtected, isLoginWall, MIN_HTML_LENGTH } from './detect';
import { readPngDimensions } from './png';
import { isLikelyIncomplete, isTruncatedCapture } from './capture-guard';
import type { DomBlockT } from '@/lib/schemas/dom-blocks';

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
 * oversized/off-screen element), and fullPage capture then returns a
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

export interface ScrapeMeta {
  title?: string | null;
  description?: string | null;
  ogDescription?: string | null;
  statusCode?: number;
}

/** Engine-agnostic raw capture handed to `finishScrape`. A capture provides EITHER a
 * `screenshotUrl` (external CDN) or an in-memory `screenshotBuffer`
 * (Playwright). */
export interface RawCapture {
  html: string;
  metadata: ScrapeMeta;
  statusCode: number;
  domBlocks: DomBlockT[];
  vw: number;
  contentPx: number;
  screenshotUrl?: string;
  screenshotBuffer?: Buffer;
}

export interface ScrapedPage {
  screenshot: Buffer;
  screenshotUrl: string;
  screenshotWidth: number;
  screenshotHeight: number;
  // EXPERIMENTAL (section-boundary harness): DOM-measured section blocks.
  domBlocks: DomBlockT[];
  // Full-resolution screenshot (pre-`capForVision`), kept for slice-vision tiling.
  screenshotFull?: Buffer;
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

/**
 * Post-processing after scrape: detection
 * checks, the sparse/incomplete/truncated retry (via the engine's `recapture`),
 * screenshot capping, and the final `ScrapedPage`.
 */
export async function finishScrape(
  url: string,
  capture: RawCapture,
  allowRetry: boolean,
  recapture: (waitMs: number) => Promise<RawCapture>,
): Promise<ScrapedPage> {
  if (isBotProtected({ statusCode: capture.statusCode, html: capture.html })) {
    throw new PipelineError(ErrorCode.BOT_PROTECTION, USER_MESSAGES[ErrorCode.BOT_PROTECTION], 'scrape', false);
  }
  if (isLoginWall(capture.html, { title: capture.metadata?.title })) {
    throw new PipelineError(ErrorCode.LOGIN_WALL, USER_MESSAGES[ErrorCode.LOGIN_WALL], 'scrape', false);
  }
  const sparse = capture.html.length < MIN_HTML_LENGTH;
  const domShort = isLikelyIncomplete(capture.contentPx);
  // Retry once with a longer wait when the HTML is sparse OR the DOM rendered too
  // short (dynamic/lazy content not yet loaded).
  if ((sparse || domShort) && allowRetry) {
    return await finishScrape(url, await recapture(RETRY_WAIT_MS), /* allowRetry */ false, recapture);
  }
  if (sparse) {
    throw new PipelineError(ErrorCode.CONTENT_TOO_SPARSE, USER_MESSAGES[ErrorCode.CONTENT_TOO_SPARSE], 'scrape', false);
  }

  const original = capture.screenshotBuffer ?? null;
  if (!original) {
    throw new PipelineError(ErrorCode.SCRAPE_ERROR, 'Scrape returned no screenshot.', 'scrape', true);
  }

  // The screenshot can be truncated (captured fewer pixels than the DOM's real
  // content). Retry once; if still truncated, flag the result.
  const origDims = readPngDimensions(original);
  const truncated = isTruncatedCapture(origDims.height, origDims.width, capture.vw, capture.contentPx);
  if (truncated && allowRetry) {
    return await finishScrape(url, await recapture(RETRY_WAIT_MS), /* allowRetry */ false, recapture);
  }

  const contentCapped = await capContentHeight(original, capture.vw, capture.contentPx);
  const screenshot = await capForVision(contentCapped);
  const { width, height } = readPngDimensions(screenshot);

  return {
    screenshot,
    screenshotUrl: capture.screenshotUrl ?? '',
    screenshotWidth: width,
    screenshotHeight: height,
    domBlocks: capture.domBlocks,
    screenshotFull: original,
    incompleteCapture: domShort || truncated,
    rawHtml: capture.html,
    metadata: {
      title: capture.metadata?.title ?? '',
      description: capture.metadata?.description ?? null,
      ogDescription: capture.metadata?.ogDescription ?? null,
      sourceUrl: url,
    },
  };
}
