import { describe, expect, it } from 'vitest';
import { validateAndNormalizeUrl } from './url';
import { ErrorCode, PipelineError } from '@/lib/errors';

describe('validateAndNormalizeUrl', () => {
  it('normalizes a hostname without scheme to https://', () => {
    expect(validateAndNormalizeUrl('stripe.com')).toBe('https://stripe.com/');
  });

  it('accepts https://', () => {
    expect(validateAndNormalizeUrl('https://stripe.com')).toBe('https://stripe.com/');
  });

  it('accepts http://', () => {
    expect(validateAndNormalizeUrl('http://example.com')).toBe('http://example.com/');
  });

  it('rejects ftp://', () => {
    expect(() => validateAndNormalizeUrl('ftp://example.com')).toThrow(PipelineError);
    try { validateAndNormalizeUrl('ftp://example.com'); } catch (e) {
      expect((e as { code: ErrorCode }).code).toBe(ErrorCode.INVALID_URL);
    }
  });

  it('rejects garbage input', () => {
    expect(() => validateAndNormalizeUrl('not a url')).toThrow(PipelineError);
  });

  it('rejects empty', () => {
    expect(() => validateAndNormalizeUrl('   ')).toThrow(PipelineError);
  });

  it('rejects localhost', () => {
    expect(() => validateAndNormalizeUrl('http://localhost:3000')).toThrow(PipelineError);
  });

  it('rejects 127.0.0.1', () => {
    expect(() => validateAndNormalizeUrl('http://127.0.0.1')).toThrow(PipelineError);
  });

  it('rejects 10.x private range', () => {
    expect(() => validateAndNormalizeUrl('http://10.0.0.5')).toThrow(PipelineError);
  });

  it('rejects 192.168.x', () => {
    expect(() => validateAndNormalizeUrl('http://192.168.1.1')).toThrow(PipelineError);
  });

  it('rejects 172.16-31.x', () => {
    expect(() => validateAndNormalizeUrl('http://172.20.0.1')).toThrow(PipelineError);
  });

  it('accepts 172.32.x (outside private range)', () => {
    expect(validateAndNormalizeUrl('http://172.32.0.1')).toBe('http://172.32.0.1/');
  });
});
