import { describe, expect, it } from 'vitest';
import { SECTION_MEASURE_SCRIPT, readDomBlocksFromActions, readMeasureResult } from './dom-measure';

const validBlocks = [
  { index: 0, tag: 'header', id: '', className: 'nav', role: '', snippet: 'Logo', top: 0, bottom: 0.1 },
  { index: 1, tag: 'section', id: 'hero', className: '', role: '', snippet: 'Welcome', top: 0.1, bottom: 0.5 },
];

describe('readDomBlocksFromActions', () => {
  it('returns [] for undefined / empty / missing javascriptReturns', () => {
    expect(readDomBlocksFromActions(undefined)).toEqual([]);
    expect(readDomBlocksFromActions(null)).toEqual([]);
    expect(readDomBlocksFromActions({})).toEqual([]);
    expect(readDomBlocksFromActions({ javascriptReturns: [] })).toEqual([]);
  });

  it('parses blocks from javascriptReturns[0].value', () => {
    const out = readDomBlocksFromActions({ javascriptReturns: [{ type: 'object', value: validBlocks }] });
    expect(out.length).toBe(2);
    expect(out[1].snippet).toBe('Welcome');
  });

  it('returns [] when the returned value is malformed', () => {
    expect(readDomBlocksFromActions({ javascriptReturns: [{ type: 'string', value: 'oops' }] })).toEqual([]);
  });
});

describe('readMeasureResult', () => {
  it('reads the { vw, contentPx, blocks } shape', () => {
    const out = readMeasureResult({ javascriptReturns: [{ value: { vw: 1920, contentPx: 7000, blocks: validBlocks } }] });
    expect(out.vw).toBe(1920);
    expect(out.contentPx).toBe(7000);
    expect(out.blocks.length).toBe(2);
  });

  it('falls back to a bare blocks array with zeroed meta', () => {
    const out = readMeasureResult({ javascriptReturns: [{ value: validBlocks }] });
    expect(out.blocks.length).toBe(2);
    expect(out.vw).toBe(0);
    expect(out.contentPx).toBe(0);
  });

  it('returns safe defaults on miss', () => {
    expect(readMeasureResult(undefined)).toEqual({ blocks: [], vw: 0, contentPx: 0 });
  });
});

describe('SECTION_MEASURE_SCRIPT', () => {
  it('contains the key measurement invariants', () => {
    expect(SECTION_MEASURE_SCRIPT).toContain('scrollHeight');
    expect(SECTION_MEASURE_SCRIPT).toContain('getBoundingClientRect');
    expect(SECTION_MEASURE_SCRIPT).toContain('slice(0, 40)');
    // content-relative full-page wrapper drop
    expect(SECTION_MEASURE_SCRIPT).toContain('0.9');
  });
});
