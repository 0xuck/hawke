import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Standalone output for the self-hosted Docker runner — emits .next/standalone/server.js.
  output: 'standalone',
  // Browser + native deps are Node-only; keep them external (not webpack-bundled).
  serverExternalPackages: ['playwright', 'playwright-core', 'sharp'],
  // Routes that read local debug artifacts at runtime make the tracer pull the
  // entire data/ tree into those functions. The data store is on disk, so never
  // trace local job artifacts.
  outputFileTracingExcludes: {
    '/*': ['data/**'],
  },
};

export default nextConfig;
