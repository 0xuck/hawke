import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Standalone output for the self-hosted Docker runner — emits .next/standalone/server.js.
  output: 'standalone',
  // Browser + native deps are Node-only; keep them external (not webpack-bundled).
  serverExternalPackages: ['playwright', 'playwright-core', '@sparticuz/chromium', 'sharp'],
  // Next's tracer can miss @sparticuz/chromium's brotli-packed Chromium binary (it isn't
  // `require`d — it's extracted at runtime), so force it into the analyze function, which
  // launches it on Vercel.
  outputFileTracingIncludes: {
    // @sparticuz/chromium's binary and playwright-core's runtime data files (e.g.
    // browsers.json) aren't `require`d, so the tracer misses them — force the whole
    // packages into the analyze function, which launches the browser on Vercel.
    '/api/analyze': [
      'node_modules/@sparticuz/chromium/**',
      'node_modules/.pnpm/playwright-core@*/node_modules/playwright-core/**',
    ],
  },
  // Routes that read local debug artifacts at runtime (e.g. /redesign/report, /api/job-image
  // use `process.cwd()/data/...`) make the tracer pull the ENTIRE 600MB+ `data/` tree into
  // those functions, blowing past the 300MB limit. The data store is now on disk, so never
  // trace local job artifacts into any function.
  outputFileTracingExcludes: {
    '/*': ['data/**'],
  },
};

export default nextConfig;
