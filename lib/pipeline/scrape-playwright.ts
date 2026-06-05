import type { Page } from 'playwright';
import sharp from 'sharp';
import { withPage } from './browser';
import { finishScrape, type RawCapture, type ScrapedPage } from './scrape';
import { SECTION_MEASURE_SCRIPT, readMeasureResult } from './dom-measure';
import { ErrorCode, PipelineError, USER_MESSAGES } from '@/lib/errors';

const GOTO_TIMEOUT_MS = 70_000;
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
 * itself — `fullPage` only captures the fold in that case. Marks the dominant inner
 * scroller with `data-hawke-scroller` so we can drive it during capture. */
async function markDominantScroller(
  page: Page,
): Promise<{ innerScroll: boolean; scrollHeight: number }> {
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
      (bestEl as HTMLElement).setAttribute('data-hawke-scroller', '1');
      return { innerScroll: true, scrollHeight: bestScrollHeight };
    }
    return { innerScroll: false, scrollHeight: 0 };
  });
}

/** Height of the sticky/fixed top header that overlays the scroller (so we can crop
 * its repeat out of every tile after the first). */
async function measureHeaderHeight(page: Page): Promise<number> {
  return page.evaluate(() => {
    let maxBottom = 0;
    document.querySelectorAll('*').forEach((el) => {
      const e = el as HTMLElement;
      const cs = getComputedStyle(e);
      if (cs.position === 'fixed' || cs.position === 'sticky') {
        const r = e.getBoundingClientRect();
        if (r.top <= 2 && r.width >= window.innerWidth * 0.6 && r.height > 4 && r.height < window.innerHeight * 0.5) {
          maxBottom = Math.max(maxBottom, r.bottom);
        }
      }
    });
    return Math.round(maxBottom);
  });
}

/**
 * Capture an inner-scroll page by driving the real scroller viewport-by-viewport:
 * scroll a step, wait for that band's scroll-reveal animations + lazy content, shoot
 * the viewport, and stitch the freshly-revealed strips (cropping the repeated sticky
 * header off every tile but the first) into one continuous full-page image.
 */
async function captureInnerScrollTiles(page: Page, totalScroll: number): Promise<Buffer> {
  const vs = page.viewportSize();
  const vh = vs?.height ?? 900;
  const vw = vs?.width ?? 1440;
  const headerH = Math.min(Math.max(await measureHeaderHeight(page), 0), Math.floor(vh * 0.45));
  const step = Math.max(200, vh - headerH);

  const parts: Buffer[] = [];
  let prevApplied = -1;
  for (let target = 0, guard = 0; guard < 50; target += step, guard++) {
    const applied: number = await page.evaluate((y) => {
      const el = document.querySelector('[data-hawke-scroller]') as HTMLElement | null;
      if (el) { el.scrollTop = y; return el.scrollTop; }
      window.scrollTo(0, y);
      return window.scrollY;
    }, target);
    await page.waitForTimeout(REVEAL_WAIT_MS);
    const shot = await page.screenshot();
    if (parts.length === 0) {
      parts.push(shot); // first tile: full viewport (sticky header + content)
    } else {
      const delta = applied - prevApplied;
      if (delta <= 2) break; // scroller clamped at the bottom — nothing new
      const newH = Math.min(delta, vh - headerH);
      const strip = await sharp(shot).extract({ left: 0, top: vh - newH, width: vw, height: newH }).png().toBuffer();
      parts.push(strip);
      if (applied + (vh - headerH) >= totalScroll - 2) break; // reached the end
    }
    prevApplied = applied;
  }

  // Reset scroll so the post-capture DOM measurement reads from the top.
  await page.evaluate(() => {
    const el = document.querySelector('[data-hawke-scroller]') as HTMLElement | null;
    if (el) el.scrollTop = 0;
    window.scrollTo(0, 0);
  });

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
    await page.waitForTimeout(1000);
    if (signal?.aborted) {
      throw new PipelineError(ErrorCode.PIPELINE_TIMEOUT, USER_MESSAGES[ErrorCode.PIPELINE_TIMEOUT], 'scrape', true);
    }

    const scroller = await markDominantScroller(page);

    const viewportW = page.viewportSize()?.width ?? 1440;
    let screenshotBuffer: Buffer;
    let vw: number;
    let contentPx: number;

    if (scroller.innerScroll) {
      // Inner-scroll SPA: drive the real scroller and stitch revealed strips.
      screenshotBuffer = await captureInnerScrollTiles(page, scroller.scrollHeight);
      vw = viewportW;
      contentPx = scroller.scrollHeight; // real content height, not the 1-viewport document
    } else {
      // Normal document: scroll through (triggers + finishes reveals, loads lazy
      // content) then capture the whole page in one shot.
      await autoScroll(page);
      await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
      if (settleMs > 0) await page.waitForTimeout(settleMs);
      const measureRaw = await page.evaluate(SECTION_MEASURE_SCRIPT);
      const measure = readMeasureResult({ javascriptReturns: [{ value: measureRaw }] });
      screenshotBuffer = await page.screenshot({ fullPage: true });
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
