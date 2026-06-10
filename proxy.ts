import { NextResponse, type NextRequest } from 'next/server';
import { randomUUID } from 'node:crypto';
import { ADMIN_COOKIE_NAME, verifySession } from '@/lib/admin/session';
import { recordVisit } from '@/lib/admin/stats';

const VISITOR_COOKIE_NAME = 'hawke_visitor';
const VISITOR_COOKIE_MAX_AGE = 365 * 24 * 60 * 60;

function applySecurityHeaders(res: NextResponse): NextResponse {
  res.headers.set('X-Content-Type-Options', 'nosniff');
  res.headers.set('X-Frame-Options', 'DENY');
  res.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.headers.set(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self';",
  );
  return res;
}

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Admin auth gate: anything under /admin except the login page itself.
  // The login POST handler lives at /api/admin/login and signs the session,
  // so guarding /admin/* (UI) is enough here.
  if (pathname.startsWith('/admin') && pathname !== '/admin/login') {
    const cookie = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
    if (!verifySession(cookie)) {
      return NextResponse.redirect(new URL('/admin/login', req.url));
    }
  }

  const res = applySecurityHeaders(NextResponse.next());

  // Landing page visit + unique-visitor tracking.
  // Skips prefetches (Next.js sends `Next-Router-Prefetch`) so a hover doesn't bump the count.
  if (pathname === '/' && req.method === 'GET' && !req.headers.get('next-router-prefetch')) {
    const hasVisitorCookie = !!req.cookies.get(VISITOR_COOKIE_NAME)?.value;
    if (!hasVisitorCookie) {
      res.cookies.set(VISITOR_COOKIE_NAME, randomUUID(), {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: VISITOR_COOKIE_MAX_AGE,
      });
    }
    // Fire-and-forget — don't block the response.
    void recordVisit(!hasVisitorCookie);
  }

  return res;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
