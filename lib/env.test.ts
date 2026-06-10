import { describe, expect, it } from 'vitest';
import { parseEnv } from './env';

const VALID = {
  ANTHROPIC_API_KEY: 'sk-ant-test',
  ADMIN_PASSWORD: 'hunter2',
  ADMIN_SESSION_SECRET: 'a'.repeat(32),
} as unknown as NodeJS.ProcessEnv;

describe('parseEnv', () => {
  it('throws when ANTHROPIC_API_KEY is missing', () => {
    expect(() => parseEnv({} as unknown as NodeJS.ProcessEnv))
      .toThrow(/ANTHROPIC_API_KEY/);
  });

  it('throws when ADMIN_PASSWORD is missing', () => {
    const { ADMIN_PASSWORD: _, ...rest } = VALID as Record<string, string>;
    expect(() => parseEnv(rest as unknown as NodeJS.ProcessEnv))
      .toThrow(/ADMIN_PASSWORD/);
  });

  it('throws when ADMIN_SESSION_SECRET is too short', () => {
    expect(() => parseEnv({ ...VALID, ADMIN_SESSION_SECRET: 'short' } as unknown as NodeJS.ProcessEnv))
      .toThrow(/ADMIN_SESSION_SECRET/);
  });

  it('returns env when all keys present', () => {
    const out = parseEnv(VALID);
    expect(out.ANTHROPIC_API_KEY).toBe('sk-ant-test');
    expect(out.ADMIN_PASSWORD).toBe('hunter2');
    expect(out.ADMIN_SESSION_SECRET.length).toBe(32);
  });
});
