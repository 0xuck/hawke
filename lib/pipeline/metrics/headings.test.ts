import { describe, expect, it } from 'vitest';
import { extractHeadings } from './headings';
import * as cheerio from 'cheerio';

function $(html: string) { return cheerio.load(html); }

describe('extractHeadings', () => {
  it('reports presence and count of h1', () => {
    const out = extractHeadings($('<html><body><h1>Title</h1><h2>Sub</h2></body></html>'));
    expect(out.has_h1).toBe(true);
    expect(out.h1_count).toBe(1);
    expect(out.outline).toEqual([
      { level: 1, text: 'Title' },
      { level: 2, text: 'Sub' },
    ]);
  });

  it('reports has_h1 false when no h1 is present', () => {
    const out = extractHeadings($('<html><body><h2>Sub</h2></body></html>'));
    expect(out.has_h1).toBe(false);
    expect(out.h1_count).toBe(0);
  });

  it('flags non-logical order (h1 → h3)', () => {
    const out = extractHeadings($('<html><body><h1>A</h1><h3>B</h3></body></html>'));
    expect(out.is_logical).toBe(false);
  });

  it('allows monotonic descent (h1 → h2 → h3)', () => {
    const out = extractHeadings($('<html><body><h1>A</h1><h2>B</h2><h3>C</h3></body></html>'));
    expect(out.is_logical).toBe(true);
  });

  it('allows ascending steps (h3 → h2)', () => {
    const out = extractHeadings($('<html><body><h1>A</h1><h3>B</h3><h2>C</h2></body></html>'));
    // The h1 → h3 jump is still a violation; h3 → h2 is fine.
    expect(out.is_logical).toBe(false);
  });

  it('truncates very long heading text to 100 chars', () => {
    const long = 'x'.repeat(200);
    const out = extractHeadings($(`<html><body><h1>${long}</h1></body></html>`));
    expect(out.outline[0].text.length).toBe(100);
  });
});
