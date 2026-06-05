// A real landing page is almost always taller than one desktop viewport. When the
// rendered content height is below this, the page very likely didn't finish loading
// (dynamic/lazy content) and the capture is incomplete.
export const MIN_CONTENT_PX = 1300;

/** True when the measured content height suggests an incomplete (too-short) render. */
export function isLikelyIncomplete(contentPx: number): boolean {
  return contentPx > 0 && contentPx < MIN_CONTENT_PX;
}

/**
 * True when the captured screenshot is much shorter than the DOM's real content —
 * i.e. Firecrawl's fullPage capture was truncated (e.g. grabbed one viewport while
 * the page is several viewports tall). `contentPx`/`vw` are CSS px from the page;
 * the screenshot is `screenshotW × screenshotH` device px, so the expected capture
 * height is `contentPx × (screenshotW / vw)`.
 */
export function isTruncatedCapture(
  screenshotH: number,
  screenshotW: number,
  vw: number,
  contentPx: number,
): boolean {
  if (!(vw > 0) || !(contentPx > 0) || !(screenshotW > 0) || !(screenshotH > 0)) return false;
  const expectedH = contentPx * (screenshotW / vw);
  return screenshotH < expectedH * 0.8;
}
