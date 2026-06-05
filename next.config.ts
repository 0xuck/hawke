import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Playwright is a Node-only package with native deps; don't bundle it.
  serverExternalPackages: ['playwright', 'sharp'],
};

export default nextConfig;
