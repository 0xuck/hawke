import { parseDomBlocks, type DomBlockT } from '@/lib/schemas/dom-blocks';

/**
 * Page-side measurement script run via a Firecrawl `executeJavascript` action.
 * Forces lazy-load (scroll through, settle at top), selects major block-level
 * section candidates, filters hidden/sliver/non-full-width nodes, and returns an
 * ordered array of { index, tag, id, className, role, snippet, top, bottom } where
 * top/bottom are fractions of the full page height. Capped at 40 blocks.
 */
export const SECTION_MEASURE_SCRIPT = `(() => {
  // Measure the page in its natural fully-rendered state (Firecrawl's fullPage
  // capture already triggers lazy-load). We deliberately do NOT scroll here:
  // an in-script scroll can trigger runaway lazy-loading.
  // NOTE: document.scrollHeight can be polluted by oversized/off-screen wrappers
  // (it may be many times the captured screenshot height). So we measure raw pixel
  // positions, drop full-page wrapper elements, and normalize by the real content
  // height = the largest bottom among the remaining blocks.
  const scrollH = document.documentElement.scrollHeight || 1;
  const set = new Set();
  const add = (el) => { if (el && el.nodeType === 1) set.add(el); };
  document.querySelectorAll('header, footer, section, [role="region"], main > *, body > *').forEach(add);
  const main = document.querySelector('main');
  if (main) Array.from(main.children).forEach(add);

  const vw = window.innerWidth || 1;
  const raw = [];
  for (const el of set) {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) continue;
    const r = el.getBoundingClientRect();
    const h = r.height, w = r.width;
    if (h < 24) continue;
    if (w < vw * 0.35) continue;
    const topPx = r.top + window.scrollY;
    const botPx = topPx + h;
    raw.push({
      tag: el.tagName.toLowerCase(),
      id: el.id || '',
      className: (typeof el.className === 'string' ? el.className : '').slice(0, 80),
      role: el.getAttribute('role') || '',
      snippet: (el.innerText || el.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 120),
      topPx: topPx,
      botPx: botPx,
    });
  }

  // The real content height is the largest measured bottom (includes any full-page
  // root wrapper such as div#__next). Normalize everything by it.
  const contentH = raw.length ? Math.max.apply(null, raw.map((b) => b.botPx)) || scrollH : scrollH;
  let out = raw.map((b) => ({
    tag: b.tag, id: b.id, className: b.className, role: b.role, snippet: b.snippet,
    top: Math.max(0, Math.min(1, b.topPx / contentH)),
    bottom: Math.max(0, Math.min(1, b.botPx / contentH)),
  }));

  // Drop full-content wrapper blocks (e.g. div#__next, form#aspnetForm) that span
  // ~the whole page: they would balloon a section's derived region to 0..1. Keep a
  // wrapper only if it is the ONLY block (a genuinely single-section page).
  const nonWrappers = out.filter((b) => (b.bottom - b.top) < 0.9);
  if (nonWrappers.length >= 1) out = nonWrappers;

  out.sort((a, b) => a.top - b.top || a.bottom - b.bottom);
  const deduped = [];
  for (const b of out) {
    const last = deduped[deduped.length - 1];
    if (last && Math.abs(last.top - b.top) < 0.005 && Math.abs(last.bottom - b.bottom) < 0.005) continue;
    deduped.push(b);
  }
  return deduped.slice(0, 40).map((b, i) => ({ index: i, ...b }));
})()`;

interface ActionsShape {
  javascriptReturns?: { type?: string; value?: unknown }[];
}

/**
 * Pulls the measurement script's return value out of a Firecrawl Document's
 * `actions` field and validates it. Returns [] on any miss so block geometry is
 * always an enhancement, never a hard dependency.
 */
export function readDomBlocksFromActions(actions: unknown): DomBlockT[] {
  const a = actions as ActionsShape | null | undefined;
  const value = a?.javascriptReturns?.[0]?.value;
  return parseDomBlocks(value);
}
