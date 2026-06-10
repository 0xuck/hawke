import type { Page } from 'playwright-core';
import sharp from 'sharp';
import { withPage } from './browser';
import { finishScrape, type RawCapture, type ScrapedPage } from './scrape';
import { SECTION_MEASURE_SCRIPT, readMeasureResult } from './dom-measure';
import { dismissOverlays, hideFloatingWidgets } from './overlays';
import { ErrorCode, PipelineError, USER_MESSAGES } from '@/lib/errors';

const GOTO_TIMEOUT_MS = 70_000;
// Serverless Chromium rasterizes screenshots in software (GPU is disabled to avoid a
// swiftshader crash), so a tall full-page capture can exceed Playwright's 30s default.
const SCREENSHOT_TIMEOUT_MS = 120_000;
// How long to wait at each scroll step so scroll-reveal animations finish and
// lazy content loads before we capture that band.
const REVEAL_WAIT_MS = 900;

/** Scroll the window through the whole page slowly, waiting at each step so
 * scroll-reveal IntersectionObservers fire (and finish) and lazy content loads,
 * then settle back at top. Used for normal documents where `fullPage` captures
 * everything once it has rendered. */
async function autoScroll(page: Page, stepWaitMs = 450): Promise<void> {
  await page.evaluate(async (waitMs) => {
    const step = Math.max(300, Math.round(window.innerHeight * 0.85));
    const maxSteps = 80;
    for (let i = 0; i < maxSteps; i++) {
      window.scrollBy(0, step);
      await new Promise((r) => setTimeout(r, waitMs));
      const h = document.documentElement.scrollHeight;
      if (window.scrollY + window.innerHeight >= h - 2) break;
    }
    window.scrollTo(0, 0);
  }, stepWaitMs);
}

/** Detect whether the page keeps its content inside an inner-scroll container
 * (e.g. SharePoint's `div#s4-workspace`, akbank) rather than scrolling the document
 * itself — `fullPage` only captures the fold in that case. Returns the dominant inner
 * scroller's content height and its `top` offset in the viewport (the band above it —
 * a nav that stays put — which we crop out of every tile after the first). */
async function markDominantScroller(
  page: Page,
): Promise<{ innerScroll: boolean; scrollHeight: number; top: number; scrollerId: string }> {
  return page.evaluate(() => {
    let bestEl: HTMLElement | null = null;
    let bestOv = -1;
    let bestScrollHeight = 0;
    document.querySelectorAll('*').forEach((el) => {
      const e = el as HTMLElement;
      const cs = getComputedStyle(e);
      if (
        (cs.overflowY === 'auto' || cs.overflowY === 'scroll') &&
        e.scrollHeight > e.clientHeight + 50 &&
        e.clientHeight > 300
      ) {
        const ov = e.scrollHeight - e.clientHeight;
        if (ov > bestOv) { bestEl = e; bestOv = ov; bestScrollHeight = e.scrollHeight; }
      }
    });
    const docOv = document.documentElement.scrollHeight - window.innerHeight;
    if (bestEl && bestOv > 600 && bestOv > docOv) {
      const el = bestEl as HTMLElement;
      const top = Math.max(0, Math.round(el.getBoundingClientRect().top));
      // Pin a stable id so we can re-find the EXACT scroller each scroll step (SPA
      // re-renders + re-detecting by max-overflow can otherwise drift to a different,
      // non-scrollable element).
      if (!el.id) el.id = 'hawke-scroller';
      return { innerScroll: true, scrollHeight: bestScrollHeight, top, scrollerId: el.id };
    }
    return { innerScroll: false, scrollHeight: 0, top: 0, scrollerId: '' };
  });
}

/** Request a scroll position on the inner scroller (by pinned id). */
async function setInnerScroll(page: Page, scrollerId: string, y: number): Promise<void> {
  await page.evaluate(({ id, target }) => {
    const el = id ? (document.getElementById(id) as HTMLElement | null) : null;
    if (el) el.scrollTop = target;
    else window.scrollTo(0, target);
  }, { id: scrollerId, target: y });
}

/** Read the inner scroller's current scrollTop (by pinned id). */
async function readInnerScroll(page: Page, scrollerId: string): Promise<number> {
  return page.evaluate((id) => {
    const el = id ? (document.getElementById(id) as HTMLElement | null) : null;
    return el ? el.scrollTop : window.scrollY;
  }, scrollerId);
}

/** Scroll the inner scroller to `y` and wait for it to actually land there. Some SPAs
 * (akbank) intercept `scrollTop` and apply it asynchronously/with easing, so a set lags
 * one step behind — set, wait, read, and re-set until it converges (or clamps at the end).
 * The first wait doubles as the scroll-reveal + lazy-load settle for that band. */
async function settleInnerScroll(
  page: Page,
  scrollerId: string,
  y: number,
  maxScroll: number,
): Promise<number> {
  const want = Math.min(y, Math.max(0, maxScroll));
  let applied = -1;
  for (let attempt = 0; attempt < 3; attempt++) {
    await setInnerScroll(page, scrollerId, y);
    await page.waitForTimeout(attempt === 0 ? REVEAL_WAIT_MS : 400);
    applied = await readInnerScroll(page, scrollerId);
    if (Math.abs(applied - want) <= 30) break;
  }
  return applied;
}

/**
 * Capture an inner-scroll page by driving the real scroller viewport-by-viewport:
 * scroll a step, wait for that band's scroll-reveal animations + lazy content, shoot
 * the viewport, and stitch the freshly-revealed strips (cropping the repeated nav band
 * off every tile but the first) into one continuous full-page image.
 */
async function captureInnerScrollTiles(
  page: Page,
  scrollerId: string,
  totalScroll: number,
  topOffset: number,
): Promise<Buffer> {
  const vs = page.viewportSize();
  const vh = vs?.height ?? 900;
  const vw = vs?.width ?? 1440;
  const offset = Math.min(Math.max(topOffset, 0), Math.floor(vh * 0.45));
  // Slight overlap (×0.85) so a sticky in-scroller nav can't open a gap between tiles;
  // the stitch removes the overlap by the actual scroll delta.
  const step = Math.max(200, Math.round((vh - offset) * 0.85));

  const maxScroll = Math.max(0, totalScroll - vh);
  const parts: Buffer[] = [];
  let prevApplied = -1;
  for (let target = 0, guard = 0; guard < 50; target += step, guard++) {
    const applied = await settleInnerScroll(page, scrollerId, target, maxScroll);
    await hideFloatingWidgets(page); // SPAs re-inject chat/edge widgets on scroll
    const shot = await page.screenshot({ timeout: SCREENSHOT_TIMEOUT_MS });
    if (parts.length === 0) {
      parts.push(shot); // first tile: full viewport (nav band + content)
    } else {
      const delta = applied - prevApplied;
      if (delta <= 2) break; // scroller clamped at the bottom — nothing new
      const newH = Math.min(delta, vh - offset);
      const strip = await sharp(shot).extract({ left: 0, top: vh - newH, width: vw, height: newH }).png().toBuffer();
      parts.push(strip);
      if (applied >= maxScroll - 2) break; // reached the end
    }
    prevApplied = applied;
  }

  // Reset scroll so the post-capture DOM measurement reads from the top.
  await setInnerScroll(page, scrollerId, 0);

  if (parts.length === 1) return parts[0];
  const metas = await Promise.all(parts.map((b) => sharp(b).metadata()));
  const totalH = metas.reduce((a, m) => a + (m.height ?? 0), 0);
  const composites: sharp.OverlayOptions[] = [];
  let top = 0;
  for (let i = 0; i < parts.length; i++) {
    composites.push({ input: parts[i], left: 0, top });
    top += metas[i].height ?? 0;
  }
  return sharp({ create: { width: vw, height: totalH, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 1 } } })
    .composite(composites)
    .png()
    .toBuffer();
}

async function pwCapture(url: string, settleMs: number, signal?: AbortSignal): Promise<RawCapture> {
  return withPage(async (page) => {
    let status = 200;
    try {
      const resp = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: GOTO_TIMEOUT_MS });
      status = resp?.status() ?? 200;
    } catch (e) {
      const msg = String((e as { message?: string })?.message ?? e);
      if (msg.includes('ERR_NAME_NOT_RESOLVED') || msg.includes('ERR_CONNECTION') || msg.includes('ERR_ADDRESS_UNREACHABLE')) {
        throw new PipelineError(ErrorCode.UNREACHABLE_URL, USER_MESSAGES[ErrorCode.UNREACHABLE_URL], 'scrape', false, e);
      }
      if (msg.toLowerCase().includes('timeout')) {
        throw new PipelineError(ErrorCode.SCRAPE_TIMEOUT, USER_MESSAGES[ErrorCode.SCRAPE_TIMEOUT], 'scrape', true, e);
      }
      throw new PipelineError(ErrorCode.FIRECRAWL_API_ERROR, USER_MESSAGES[ErrorCode.FIRECRAWL_API_ERROR], 'scrape', true, e);
    }

    await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
    // Some SPAs (akbank) reset scrollTop during the first ~2s of init, so an inner
    // scroller won't hold a position set before then — wait it out before capturing.
    // This also lets delayed pop-ups/consent banners appear so we can dismiss them.
    await page.waitForTimeout(2200);
    if (signal?.aborted) {
      throw new PipelineError(ErrorCode.PIPELINE_TIMEOUT, USER_MESSAGES[ErrorCode.PIPELINE_TIMEOUT], 'scrape', true);
    }

    // Clear cookie/consent banners, delayed pop-ups, and persistent floating widgets
    // so they don't follow the page through every tile and muddy the design analysis.
    await dismissOverlays(page);
    await page.waitForTimeout(400); // let layout settle after removals

    const scroller = await markDominantScroller(page);

    const viewportW = page.viewportSize()?.width ?? 1440;
    let screenshotBuffer: Buffer;
    let vw: number;
    let contentPx: number;

    if (scroller.innerScroll) {
      // Inner-scroll SPA: drive the real scroller and stitch revealed strips.
      screenshotBuffer = await captureInnerScrollTiles(page, scroller.scrollerId, scroller.scrollHeight, scroller.top);
      vw = viewportW;
      contentPx = scroller.scrollHeight; // real content height, not the 1-viewport document
    } else {
      // Normal document: scroll through (triggers + finishes reveals, loads lazy
      // content) then capture the whole page in one shot.
      await autoScroll(page);
      await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
      if (settleMs > 0) await page.waitForTimeout(settleMs);
      await hideFloatingWidgets(page); // catch widgets re-injected during the scroll-through
      const measureRaw = await page.evaluate(SECTION_MEASURE_SCRIPT);
      const measure = readMeasureResult({ javascriptReturns: [{ value: measureRaw }] });
      screenshotBuffer = await page.screenshot({ fullPage: true, timeout: SCREENSHOT_TIMEOUT_MS });
      vw = measure.vw;
      contentPx = measure.contentPx;
    }

    if (signal?.aborted) {
      throw new PipelineError(ErrorCode.PIPELINE_TIMEOUT, USER_MESSAGES[ErrorCode.PIPELINE_TIMEOUT], 'scrape', true);
    }

    const html = await page.content();
    const metadata = await page.evaluate(() => ({
      title: document.title || '',
      description: (document.querySelector('meta[name="description"]') as HTMLMetaElement | null)?.content ?? null,
      ogDescription: (document.querySelector('meta[property="og:description"]') as HTMLMetaElement | null)?.content ?? null,
    }));

    return {
      html,
      metadata: { ...metadata, statusCode: status },
      statusCode: status,
      domBlocks: [],
      vw,
      contentPx,
      screenshotBuffer,
    };
  });
}

/** Playwright scrape engine — same `ScrapedPage` contract as the Firecrawl `scrape`. */
export async function scrapePlaywright(url: string, signal?: AbortSignal): Promise<ScrapedPage> {
  const initial = await pwCapture(url, 600, signal);
  return finishScrape(url, initial, /* allowRetry */ true, (w) => pwCapture(url, w, signal));
}
