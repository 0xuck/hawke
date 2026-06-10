import type { Browser, Page } from 'playwright-core';

// Lazy singleton browser, reused across requests. A fresh context per scrape gives
// clean isolated state without paying the launch cost every time.
let browserPromise: Promise<Browser> | null = null;

// On Vercel there's no system Chromium, so launch the brotli-packed @sparticuz/chromium
// binary through playwright-core (Fluid Compute keeps the instance warm across requests,
// so the one-time extract/launch cost is amortized). Locally we use the full `playwright`
// package, which resolves the Chromium that `playwright install` placed in its cache.
// Both are driven over CDP by the same Playwright API.
async function launch(): Promise<Browser> {
  if (process.env.VERCEL) {
    const { chromium } = await import('playwright-core');
    const pack = (await import('@sparticuz/chromium')).default;
    // Headless serverless Chromium has no GPU; leaving graphics on makes it crash on the
    // first page ("Target closed"). @sparticuz already passes --no-sandbox/--disable-dev-shm-usage.
    pack.setGraphicsMode = false;
    // Two serverless-Chromium fixes:
    // - drop --single-process: under it the browser dies instantly over Playwright's CDP
    //   pipe ("Target closed").
    // - force --disable-gpu: the swiftshader GPU path crashes during page.screenshot()
    //   ("SharedImageManager::ProduceMemory: non-existent mailbox"); software rasterization
    //   captures fine.
    const args = pack.args.filter((a) => a !== '--single-process');
    args.push('--disable-gpu', '--disable-gpu-compositing');
    return chromium.launch({
      executablePath: await pack.executablePath(),
      args,
      headless: true,
    });
  }
  const { chromium } = await import('playwright');
  return chromium.launch({ headless: true });
}

function getBrowser(): Promise<Browser> {
  if (!browserPromise) browserPromise = launch();
  return browserPromise;
}

const DESKTOP_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

/** Runs `fn` against a fresh page in an isolated context (fixed viewport + DPR), always closing it. */
export async function withPage<T>(fn: (page: Page) => Promise<T>): Promise<T> {
  const browser = await getBrowser();
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    userAgent: DESKTOP_UA,
    locale: 'tr-TR',
  });
  const page = await context.newPage();
  try {
    return await fn(page);
  } finally {
    await context.close().catch(() => {});
  }
}

export async function closeBrowser(): Promise<void> {
  if (!browserPromise) return;
  const b = await browserPromise.catch(() => null);
  browserPromise = null;
  if (b) await b.close().catch(() => {});
}
