import { createHmac, timingSafeEqual } from 'node:crypto';
import { env } from '@/lib/env';

export const ADMIN_COOKIE_NAME = 'hawke_admin';
const SESSION_TTL_MS = 7 * 24 * 60 * 60_000;

interface SessionPayload {
  exp: number;
}

function b64url(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64urlDecode(s: string): Buffer {
  const pad = s.length % 4 === 0 ? '' : '='.repeat(4 - (s.length % 4));
  return Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/') + pad, 'base64');
}

function hmac(payload: string): string {
  return b64url(createHmac('sha256', env.ADMIN_SESSION_SECRET).update(payload).digest());
}

export function signSession(): string {
  const payload: SessionPayload = { exp: Date.now() + SESSION_TTL_MS };
  const body = b64url(Buffer.from(JSON.stringify(payload), 'utf-8'));
  return `${body}.${hmac(body)}`;
}

/** Returns true when the cookie value is a fresh, validly-signed admin session. */
export function verifySession(cookie: string | undefined): boolean {
  if (!cookie) return false;
  const dot = cookie.indexOf('.');
  if (dot < 1) return false;
  const body = cookie.slice(0, dot);
  const sig = cookie.slice(dot + 1);
  const expected = hmac(body);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
  try {
    const payload = JSON.parse(b64urlDecode(body).toString('utf-8')) as SessionPayload;
    return typeof payload.exp === 'number' && payload.exp > Date.now();
  } catch {
    return false;
  }
}
