import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Browser + native deps are Node-only; keep them external (not webpack-bundled).
  serverExternalPackages: ['playwright', 'playwright-core', '@sparticuz/chromium', 'sharp'],
  // Next's tracer can miss @sparticuz/chromium's brotli-packed Chromium binary (it isn't
  // `require`d — it's extracted at runtime), so force it into the analyze function, which
  // launches it on Vercel.
  outputFileTracingIncludes: {
    '/api/analyze': ['node_modules/@sparticuz/chromium/**'],
  },
};

export default nextConfig;
