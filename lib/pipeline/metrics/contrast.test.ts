import { describe, expect, it } from 'vitest';
import { extractContrast } from './contrast';
import * as cheerio from 'cheerio';

function $(html: string) { return cheerio.load(html); }

describe('extractContrast', () => {
  it('extracts a sample from inline color + background-color', () => {
    const out = extractContrast($('<p style="color: #000; background-color: #fff">Hi</p>'));
    expect(out.samples.length).toBe(1);
    expect(out.samples[0].ratio).toBeCloseTo(21, 0);
    expect(out.samples[0].passes_aa).toBe(true);
  });

  it('flags low contrast', () => {
    const out = extractContrast($('<p style="color: #888; background-color: #999">Hi</p>'));
    expect(out.samples[0].passes_aa).toBe(false);
    expect(out.fail_count).toBe(1);
  });

  it('returns empty samples when nothing has explicit color', () => {
    const out = extractContrast($('<p>Hello</p>'));
    expect(out.samples).toEqual([]);
    expect(out.avg_ratio).toBe(0);
    expect(out.fail_count).toBe(0);
  });

  it('caps samples at 30', () => {
    const items = '<p style="color:#000;background-color:#fff">x</p>'.repeat(50);
    const out = extractContrast($(`<html><body>${items}</body></html>`));
    expect(out.samples.length).toBe(30);
  });

  it('ignores elements with only foreground or only background', () => {
    const out = extractContrast($('<p style="color: #000">no bg</p>'));
    expect(out.samples.length).toBe(0);
  });
});
