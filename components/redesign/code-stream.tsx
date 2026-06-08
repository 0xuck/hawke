/**
 * Decorative animated background for the welcome hero — replaces the Figma's binary
 * "01110" texture with the real code that runs while Hawke fetches and analyzes a page.
 * Lines stream upward in DM Mono and fade into the panel via a radial vignette, so the
 * input + button stay legible at the centre. Purely decorative (aria-hidden).
 */

// Authentic snippets from the scrape → analyze → report pipeline, in flow order.
const LINES = [
  "const initial = await firecrawlScrape(url, 2000, signal);",
  "formats: ['html', { type: 'screenshot', fullPage: true }],",
  "await page.goto(url, { waitUntil: 'domcontentloaded' });",
  "const scroller = await markDominantScroller(page);",
  "await neutralizeInnerScroll(page);",
  "const applied = await settleInnerScroll(page, id, y, max);",
  "const shot = await page.screenshot({ fullPage: true });",
  "const measure = readMeasureResult(doc.actions);",
  "const { vw, contentPx, blocks } = measure;",
  "if (isTruncatedCapture(h, w, vw, contentPx)) recapture();",
  "const parsed = parsePage(scraped.rawHtml);",
  "const sections = buildSections(scraped.domBlocks);",
  "const tiles = await sliceImage(scraped.screenshotFull);",
  "const images = tiles.map((buf, i) => labelTile(buf, i));",
  "const calibration = await runIdentity(scraped, metrics);",
  "site_type, audience, conversion_goal, expected_sections;",
  "const analysis = await runSliceVision(scraped, store);",
  "const { object } = await generateObject({ model, schema });",
  "system: SLICE_SYSTEM, messages: [{ role: 'user', content }],",
  "for (const part of tiles) content.push({ type: 'image', part });",
  "segment(page) -> sections[] -> score(content, uiux);",
  "funnel_logic, message_hierarchy, visual_hierarchy, cta_clarity;",
  "report = buildReportFromSlices({ jobId, url, analysis });",
  "const general = Math.round((content_score + uiux_score) / 2);",
  "top_findings.sort((a, b) => rank[a.priority] - rank[b.priority]);",
  "await store.writeReport(report); await store.finalize('success');",
  "yield { event: 'complete', data: { report } };",
];

export function CodeStream() {
  const doubled = [...LINES, ...LINES];
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 select-none overflow-hidden">
      <div className="absolute inset-x-0 top-0 flex justify-center">
        <div className="flex animate-[hawke-stream_42s_linear_infinite] flex-col gap-[7px] whitespace-nowrap font-code text-[10px] leading-4 tracking-tight text-text-disabled-300 motion-reduce:animate-none">
          {doubled.map((line, i) => (
            <span key={i}>{line}</span>
          ))}
        </div>
      </div>
      {/* Vignette: clear at the centre (code peeks around the input), panel-colour at the edges. */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(130% 100% at 50% 50%, transparent 0%, transparent 32%, var(--color-bg-panel) 78%)',
        }}
      />
    </div>
  );
}
