import { describe, expect, it } from 'vitest';
import { parseBlobKey } from './blob-key-parse';

describe('parseBlobKey', () => {
  it('extracts host + stamp from a canonical key', () => {
    expect(parseBlobKey('hawke/stripe.com/20260609-194210/report.json'))
      .toEqual({ host: 'stripe.com', stamp: '20260609-194210' });
  });

  it('returns null for non-hawke prefixes', () => {
    expect(parseBlobKey('other/stripe.com/20260609-194210/report.json')).toBeNull();
  });

  it('returns null when the stamp does not match YYYYMMDD-HHMMSS', () => {
    expect(parseBlobKey('hawke/stripe.com/2026-06-09/report.json')).toBeNull();
  });

  it('returns null when the final segment is not report.json', () => {
    expect(parseBlobKey('hawke/stripe.com/20260609-194210/screenshot.png')).toBeNull();
  });

  it('returns null when the key has the wrong number of segments', () => {
    expect(parseBlobKey('hawke/stripe.com/report.json')).toBeNull();
    expect(parseBlobKey('hawke/extra/stripe.com/20260609-194210/report.json')).toBeNull();
  });
});
