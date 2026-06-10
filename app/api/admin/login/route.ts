import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { env } from '@/lib/env';
import { ADMIN_COOKIE_NAME, signSession } from '@/lib/admin/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Resolves the externally-visible origin behind a reverse proxy (Caddy/Cloudflare/etc.)
 * by honoring the X-Forwarded-Host / X-Forwarded-Proto headers. Falls back to the
 * request URL when no proxy headers are present (e.g. local dev).
 */
function externalOrigin(req: Request): string {
  const url = new URL(req.url);
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? url.host;
  const proto = req.headers.get('x-forwarded-proto') ?? url.protocol.replace(':', '');
  return `${proto}://${host}`;
}

function constantTimeMatch(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) {
    // Still spend the comparison time to avoid leaking length-based timing differences.
    timingSafeEqual(ab, ab);
    return false;
  }
  return timingSafeEqual(ab, bb);
}

export async function POST(req: Request) {
  let password = '';
  try {
    const form = await req.formData();
    const raw = form.get('password');
    password = typeof raw === 'string' ? raw : '';
  } catch {
    // Fall through with empty password.
  }

  const origin = externalOrigin(req);
  if (!password || !constantTimeMatch(password, env.ADMIN_PASSWORD)) {
    return NextResponse.redirect(new URL('/admin/login?error=invalid', origin), { status: 303 });
  }

  const res = NextResponse.redirect(new URL('/admin', origin), { status: 303 });
  res.cookies.set(ADMIN_COOKIE_NAME, signSession(), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 7 * 24 * 60 * 60,
  });
  return res;
}
