import { describe, expect, it } from 'vitest';
import * as cheerio from 'cheerio';
import { extractFonts } from './fonts';
import { extractPalette } from './palette';
import { extractButtons } from './buttons';

const $ = (html: string) => cheerio.load(html);

describe('extractFonts', () => {
  it('collects families from inline styles', () => {
    const out = extractFonts($('<p style="font-family: Inter, sans-serif">x</p>'));
    expect(out.families).toContain('Inter');
    expect(out.families).toContain('sans-serif');
  });

  it('collects sizes', () => {
    const out = extractFonts($('<p style="font-size: 14px">x</p><h1 style="font-size: 32px">y</h1>'));
    expect(out.sizes).toEqual([14, 32]);
  });

  it('collects from <style> blocks', () => {
    const out = extractFonts($('<style>.a{font-family:Roboto;font-size:18px}</style><div>x</div>'));
    expect(out.families).toContain('Roboto');
    expect(out.sizes).toContain(18);
  });
});

describe('extractPalette', () => {
  it('clusters near-duplicate colors', () => {
    const out = extractPalette($('<style>.a{color:#ff0000}.b{color:#fe0101}</style><p>x</p>'));
    expect(out.count).toBe(1);
  });

  it('keeps distinct colors separate', () => {
    const out = extractPalette($('<style>.a{color:#ff0000}.b{color:#00ff00}.c{color:#0000ff}</style><p>x</p>'));
    expect(out.count).toBeGreaterThanOrEqual(3);
  });
});

describe('extractButtons', () => {
  it('counts distinct class signatures', () => {
    const out = extractButtons($('<button class="primary">A</button><button class="primary">B</button><button class="secondary">C</button>'));
    expect(out.variants).toBe(2);
  });

  it('treats <a class="btn"> as a button', () => {
    const out = extractButtons($('<a class="btn primary">Go</a>'));
    expect(out.variants).toBe(1);
  });

  it('ignores buttons with no class or style', () => {
    const out = extractButtons($('<button>nope</button>'));
    expect(out.variants).toBe(0);
  });
});
