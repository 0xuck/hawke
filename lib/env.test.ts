import { describe, expect, it } from 'vitest';
import { parseEnv } from './env';

describe('parseEnv', () => {
  it('throws when ANTHROPIC_API_KEY is missing', () => {
    expect(() => parseEnv({ FIRECRAWL_API_KEY: 'fc-test' } as unknown as NodeJS.ProcessEnv))
      .toThrow(/ANTHROPIC_API_KEY/);
  });

  it('throws when FIRECRAWL_API_KEY is missing', () => {
    expect(() => parseEnv({ ANTHROPIC_API_KEY: 'sk-ant-test' } as unknown as NodeJS.ProcessEnv))
      .toThrow(/FIRECRAWL_API_KEY/);
  });

  it('returns env when all keys present', () => {
    const out = parseEnv({
      ANTHROPIC_API_KEY: 'sk-ant-test',
      FIRECRAWL_API_KEY: 'fc-test',
    } as unknown as NodeJS.ProcessEnv);
    expect(out.ANTHROPIC_API_KEY).toBe('sk-ant-test');
    expect(out.FIRECRAWL_API_KEY).toBe('fc-test');
  });
});
