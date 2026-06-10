# syntax=docker/dockerfile:1.7

# Playwright official image: Ubuntu Jammy + Node 20 + Chromium and all browser
# system dependencies pre-installed. Pin to the exact Playwright version we use
# in package.json so the bundled browsers match playwright-core.
ARG PLAYWRIGHT_VERSION=v1.60.0-jammy
FROM mcr.microsoft.com/playwright:${PLAYWRIGHT_VERSION} AS base
WORKDIR /app
RUN corepack enable

# --- deps -----------------------------------------------------------------
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# pnpm v10+ blocks post-install scripts by default and the workspace-level
# allowlist isn't being honored in this non-interactive context (frozen mode
# + corepack-installed pnpm). Nuclear bypass via the config flag.
RUN pnpm install --frozen-lockfile --config.dangerouslyAllowAllBuilds=true

# --- builder --------------------------------------------------------------
FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Build args required by Next.js's env validation at build time. These are
# placeholders — the real values come from .env at runtime.
ARG NEXT_TELEMETRY_DISABLED=1
ENV NEXT_TELEMETRY_DISABLED=$NEXT_TELEMETRY_DISABLED
RUN ANTHROPIC_API_KEY=build-placeholder \
    ADMIN_PASSWORD=build-placeholder \
    ADMIN_SESSION_SECRET=build-placeholder-build-placeholder-build \
    pnpm build

# --- runner ---------------------------------------------------------------
FROM base AS runner
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

# Next standalone output: the self-contained server + its node_modules subset.
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public

# The one-shot migration script + its runtime deps (tsx, @vercel/blob). These
# aren't in the standalone bundle because they're only used by `docker compose
# run`, never by the server. Keeping them here means we don't need a second
# image just for migration.
COPY --from=builder /app/scripts ./scripts
COPY --from=deps /app/node_modules/tsx ./node_modules/tsx
COPY --from=deps /app/node_modules/@vercel/blob ./node_modules/@vercel/blob
COPY --from=deps /app/node_modules/.pnpm ./node_modules/.pnpm
COPY --from=deps /app/package.json ./package.json

# Run as the non-root pwuser provided by the Playwright base image.
USER pwuser
EXPOSE 3000
CMD ["node", "server.js"]
