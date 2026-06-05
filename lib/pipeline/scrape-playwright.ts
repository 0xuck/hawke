import type { Page } from 'playwright';
import { withPage } from './browser';
import { finishScrape, type RawCapture, type ScrapedPage } from './scrape';
import { SECTION_MEASURE_SCRIPT, readMeasureResult } from './dom-measure';
import { ErrorCode, PipelineError, USER_MESSAGES } from '@/lib/errors';

const GOTO_TIMEOUT_MS = 70_000;

/** Step-scroll to trigger lazy-load, then settle at top. Bounded so a polluted
 * (huge) scrollHeight can't make this run forever. Playwright's fullPage screenshot
 * still captures the whole page; this only nudges dynamic content to load. */
/** Make CSS animations/transitions effectively instant so scroll-reveal effects snap
 * to their final (visible) state the moment they're triggered, instead of being caught
 * mid-fade by the screenshot. */
async function disableAnimations(page: Page): Promise<void> {
  await page.addStyleTag({
    content: `*, *::before, *::after {
      animation-duration: 0.001s !important;
      animation-delay: 0s !important;
      transition-duration: 0.001s !important;
      transition-delay: 0s !important;
      scroll-behavior: auto !important;
    }`,
  }).catch(() => {});
}

/** Scroll through the whole page slowly, waiting at each step so scroll-reveal
 * IntersectionObservers fire and lazy content loads, then settle back at top. */
async function autoScroll(page: Page, stepWaitMs = 600): Promise<void> {
  await page.evaluate(async (waitMs) => {
    const step = Math.max(300, Math.round(window.innerHeight * 0.9));
    const maxSteps = 80;
    for (let i = 0; i < maxSteps; i++) {
      window.scrollBy(0, step);
      await new Promise((r) => setTimeout(r, waitMs));
      const h = document.documentElement.scrollHeight;
      if (window.scrollY + window.innerHeight >= h - 2) break;
    }
    window.scrollTo(0, 0);
  }, stepWaitMs);
  // After reveals fired, force any element still left hidden by a reveal animation visible.
  await page.evaluate(() => {
    document.querySelectorAll('body *').forEach((el) => {
      const e = el as HTMLElement;
      const cs = getComputedStyle(e);
      if (parseFloat(cs.opacity) < 0.99 && e.offsetWidth > 0 && e.offsetHeight > 0) {
        e.style.opacity = '1';
        e.style.transform = 'none';
        e.style.visibility = 'visible';
      }
    });
  });
}

/** Some sites (e.g. SharePoint's `div#s4-workspace`, akbank) keep all content inside
 * an inner-scroll container, so the document stays one viewport tall and `fullPage`
 * captures only the fold. Neutralize large inner scrollers (height:auto, overflow
 * visible) so the document grows to its real content height and fullPage captures it. */
async function neutralizeInnerScroll(page: Page): Promise<void> {
  await page.evaluate(() => {
    document.querySelectorAll('*').forEach((el) => {
      const e = el as HTMLElement;
      const cs = getComputedStyle(e);
      if (
        (cs.overflowY === 'auto' || cs.overflowY === 'scroll') &&
        e.scrollHeight > e.clientHeight + 50 &&
        e.clientHeight > 300
      ) {
        e.style.height = 'auto';
        e.style.maxHeight = 'none';
        e.style.overflowY = 'visible';
      }
    });
  });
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

    // Make scroll-reveal effects snap to their final state instead of being caught
    // mid-fade by the screenshot.
    await disableAnimations(page);
    // Let content load first (inner-scroll containers must be populated/sized before
    // we can neutralize them), then expand inner scrollers so the document grows.
    await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(1000);
    await neutralizeInnerScroll(page);
    await page.waitForTimeout(500);
    // Now scroll the (expanded) document to trigger any below-fold lazy-load.
    await autoScroll(page);
    await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
    if (settleMs > 0) await page.waitForTimeout(settleMs);
    if (signal?.aborted) {
      throw new PipelineError(ErrorCode.PIPELINE_TIMEOUT, USER_MESSAGES[ErrorCode.PIPELINE_TIMEOUT], 'scrape', true);
    }

    const html = await page.content();
    const measureRaw = await page.evaluate(SECTION_MEASURE_SCRIPT);
    const measure = readMeasureResult({ javascriptReturns: [{ value: measureRaw }] });
    const metadata = await page.evaluate(() => ({
      title: document.title || '',
      description: (document.querySelector('meta[name="description"]') as HTMLMetaElement | null)?.content ?? null,
      ogDescription: (document.querySelector('meta[property="og:description"]') as HTMLMetaElement | null)?.content ?? null,
    }));
    const screenshotBuffer = await page.screenshot({ fullPage: true });

    return {
      html,
      metadata: { ...metadata, statusCode: status },
      statusCode: status,
      domBlocks: measure.blocks,
      vw: measure.vw,
      contentPx: measure.contentPx,
      screenshotBuffer,
    };
  });
}

/** Playwright scrape engine — same `ScrapedPage` contract as the Firecrawl `scrape`. */
export async function scrapePlaywright(url: string, signal?: AbortSignal): Promise<ScrapedPage> {
  const initial = await pwCapture(url, 600, signal);
  return finishScrape(url, initial, /* allowRetry */ true, (w) => pwCapture(url, w, signal));
}
