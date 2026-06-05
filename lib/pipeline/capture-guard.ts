// A real landing page is almost always taller than one desktop viewport. When the
// rendered content height is below this, the page very likely didn't finish loading
// (dynamic/lazy content) and the capture is incomplete.
export const MIN_CONTENT_PX = 1300;

/** True when the measured content height suggests an incomplete (too-short) render. */
export function isLikelyIncomplete(contentPx: number): boolean {
  return contentPx > 0 && contentPx < MIN_CONTENT_PX;
}
