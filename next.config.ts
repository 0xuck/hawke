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
  // Routes that read local debug artifacts at runtime (e.g. /redesign/report, /api/job-image
  // use `process.cwd()/data/...`) make the tracer pull the ENTIRE 600MB+ `data/` tree into
  // those functions, blowing past the 300MB limit. The data store is now Blob, so never trace
  // local job artifacts into any function.
  outputFileTracingExcludes: {
    '/*': ['data/**'],
  },
};

export default nextConfig;
