# Hetzner Deploy + Domain — Design

**Date:** 2026-06-10
**Status:** Approved — ready for implementation plan
**Topic:** Move Hawke from Vercel to self-hosted Hetzner; bind `hawke-app.xyz`.

## Context

Hawke (landing page quality analyzer) is currently parked on Vercel — Playwright/Chromium fails there (GPU crash, OOM, timeouts on tall pages). The user has a Hetzner VPS and the domain `hawke-app.xyz`. The goal is a fully self-hosted deployment with no Vercel dependency, including report storage that today lives in Vercel Blob.

This spec defines the end-to-end deploy: code changes to remove Vercel Blob, deploy artifacts (Docker + Caddy), DNS/SSL flow, and operational sequence.

## Decisions

These were settled during brainstorming and are load-bearing:

- **VPS state:** an existing app on the VPS will be wiped; we start clean.
- **Storage:** filesystem only. Vercel Blob is removed; existing Blob reports are migrated once via a one-shot script. `BLOB_READ_WRITE_TOKEN` is temporary (only during migration) and gone afterward.
- **Reverse proxy + SSL:** Caddy with automatic Let's Encrypt; Cloudflare DNS-only (gray cloud, no CF proxy). DDoS protection is out of scope for v1.
- **Packaging:** Docker Compose with two services (app + caddy). Playwright official Docker image as the app base so Chromium + system deps come pre-installed.
- **Domain:** apex only (`hawke-app.xyz`). No `www` subdomain.

## Architecture

```
Hetzner host (Ubuntu 22.04/24.04, Docker + Compose)
/opt/hawke/                          ← repo clone
├── docker-compose.yml               ← caddy + app services
├── Caddyfile
├── Dockerfile
├── .env                             ← ANTHROPIC_API_KEY, ADMIN_*, NODE_ENV=production
└── ...repo files

/var/hawke/                          ← persistent host data (Docker bind mounts)
├── data/
│   ├── jobs/                        ← analysis artifacts (existing JobStore layout)
│   ├── reports/<host>/<stamp>/
│   │   └── report.json              ← NEW: filesystem report storage
│   └── stats.json                   ← admin panel counters
└── caddy/
    ├── data/                        ← Let's Encrypt certs + ACME account
    └── config/
```

**Containers:**
- `caddy` (image `caddy:2-alpine`): exposes 80, 443/tcp, 443/udp; mounts `Caddyfile` read-only and `/var/hawke/caddy` for ACME state.
- `app` (built from `Dockerfile`): internal port 3000; uses `mcr.microsoft.com/playwright:v1.x-jammy` as base; mounts `/var/hawke/data` to `/app/data`.

**Network:** docker-compose default bridge; Caddy reverse-proxies to `app:3000`.

## Code changes — Blob removal

### New filesystem report storage (`lib/storage/report-store.ts`)

- `saveReport(report)` writes `data/reports/<host>/<stamp>/report.json` via `mkdir -p` + atomic `write-then-rename`. Returns `{ permalink, key }` with `key` being the relative path (kept for log parity).
- `loadReport(host, stamp)` reads the same path; runs the existing `Report` zod schema; returns `null` on missing or schema mismatch (so callers `notFound()` cleanly).
- `blobConfigured()` helper is deleted — it has no remaining callers after this change.
- Function signatures stay identical so `orchestrator.ts` and `app/report/[host]/[ts]/page.tsx` work unchanged.

### Admin report listing (`lib/admin/reports.ts`)

- Source list collapses from `data/jobs/` + Vercel Blob → `data/jobs/` + `data/reports/`.
- Blob branch (currently the `readBlob()` function and its plumbing) is deleted.
- Dedup key stays `${host}/${stamp}`.
- `ReportListItem.source` becomes `'fs'` always — the per-row badge in `app/admin/page.tsx` is removed (the distinction stops being useful).

### Dependency + env cleanup

- `@vercel/blob` removed from `package.json` + `pnpm-lock.yaml` via `pnpm remove`.
- `BLOB_READ_WRITE_TOKEN` is not added to `lib/env.ts`'s schema (it was never there as required); any documentation references are removed.
- `.env.example` (new file if absent) lists only `ANTHROPIC_API_KEY`, `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET`, `NODE_ENV`.

### One-shot Blob migration (`scripts/migrate-blob-to-fs.ts`)

- Run once on Hetzner with a temporary `BLOB_READ_WRITE_TOKEN`.
- Calls `list({ prefix: 'hawke/' })` (paginated), for each `report.json` blob: parses the pathname into `<host>/<stamp>`, fetches the JSON, writes `data/reports/<host>/<stamp>/report.json`.
- Idempotent: skips when the target file already exists.
- Logs counts: total / written / skipped / failed.
- Exits non-zero on any failure so an operator can re-run safely.

### Unchanged paths

- `JobStore` (`lib/storage/job-store.ts`): artifact layout under `data/jobs/` stays as-is.
- Admin auth, session, stats: untouched.
- Pipeline orchestrator: `saveReport(report)` call site doesn't change.

## Deploy artifacts (repo)

### `Dockerfile` (multi-stage)

- `base`: `mcr.microsoft.com/playwright:v1.56.1-jammy` — Chromium + apt deps pre-installed.
- `deps`: `pnpm install --frozen-lockfile`.
- `builder`: `pnpm build` with `next.config.ts` set to `output: 'standalone'` so the runner image is small.
- `runner`: copies `.next/standalone`, `.next/static`, `public/`, and any required `node_modules` subset for Playwright. Also copies `scripts/` + the `tsx` runtime so the one-shot Blob migration can run via `docker compose run`. Sets `USER pwuser` (provided by the Playwright image), `EXPOSE 3000`, `CMD ["node", "server.js"]`.

### `docker-compose.yml`

```yaml
services:
  caddy:
    image: caddy:2-alpine
    restart: unless-stopped
    ports: ["80:80", "443:443", "443:443/udp"]
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro
      - /var/hawke/caddy/data:/data
      - /var/hawke/caddy/config:/config
  app:
    build: .
    restart: unless-stopped
    env_file: .env
    volumes:
      - /var/hawke/data:/app/data
    expose: ["3000"]
```

### `Caddyfile`

```
hawke-app.xyz {
    reverse_proxy app:3000
}
```

### `.dockerignore`

Excludes `node_modules`, `.next`, `data`, `.env*`, `docs`, `.git`, test outputs.

### `next.config.ts` adjustment

Add `output: 'standalone'` (if not already present) for a minimal runner stage.

## DNS + SSL flow

**Cloudflare (DNS-only, gray cloud):**
1. Add `hawke-app.xyz` zone in Cloudflare; update registrar nameservers.
2. Once the zone is active, add one A record: `hawke-app.xyz → <HETZNER_IP>` with proxy **disabled** (gray cloud). No `www`.
3. Verify with `dig hawke-app.xyz +short` → Hetzner IP.

**Caddy ACME flow:**
- On first start, Caddy reads `Caddyfile`, contacts Let's Encrypt, completes an HTTP-01 challenge on port 80.
- The cert + ACME account state persist in `/var/hawke/caddy/data` so container restarts and rebuilds keep working.
- Auto-renew runs well before expiry (Caddy default: when ~1/3 of validity remains, i.e. ~30 days before a 90-day cert expires); HTTPS redirect + HTTP/2 + HTTP/3 are on by default.

**Failure-mode rules:**
- VPS firewall (UFW or Hetzner Cloud Firewall) must allow 22, 80, 443.
- Do **not** start the containers before DNS resolves correctly. Let's Encrypt rate-limits failed validations (5 failures per week per account+hostname); burning that limit costs a week.
- Cert issues: `docker compose logs caddy` is the source of truth.

## Deploy sequence

Sequence matters — DNS before containers, migration before final start.

### Repo side (local, before deploy)
1. Refactor code per *Code changes — Blob removal*.
2. Add deploy artifacts per *Deploy artifacts (repo)*.
3. Local sanity: `pnpm build` + `docker compose build` succeed.
4. Commit + push.

### Hetzner prep
5. SSH in; wipe the prior tenant; `docker system prune -a`.
6. Install Docker + Compose plugin if not present.
7. Open ports: `ufw allow 22,80,443` (or Hetzner Cloud Firewall equivalent).
8. `mkdir -p /var/hawke/{data,caddy/data,caddy/config}`.
9. `git clone <repo> /opt/hawke && cd /opt/hawke`.
10. Create `.env` with `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET` (32+ chars), `ANTHROPIC_API_KEY`, `NODE_ENV=production`, and a **temporary** `BLOB_READ_WRITE_TOKEN` for the migration step.

### DNS first
11. Add the Cloudflare A record (`hawke-app.xyz → <HETZNER_IP>`, gray cloud).
12. `dig hawke-app.xyz +short` → Hetzner IP. Do not proceed until this is true.

### Blob → filesystem migration
13. `docker compose run --rm app pnpm tsx scripts/migrate-blob-to-fs.ts` (the runner image must include `scripts/` and `tsx` — finalized in the implementation plan).
14. Verify: `ls /var/hawke/data/reports/` lists hosts; spot-check a report.json.
15. Remove `BLOB_READ_WRITE_TOKEN` from `.env`.

### First boot
16. `docker compose up -d --build`.
17. `docker compose logs -f caddy` — wait for Let's Encrypt success (~30s).
18. `curl -I https://hawke-app.xyz` → 200 + valid cert.
19. Browser smoke test: landing → analysis → report; `/admin` login.

### Future updates
20. `cd /opt/hawke && git pull && docker compose up -d --build`.
21. `/var/hawke/data` persists; only the app image rebuilds.

### Rollback
- Bad release: `git checkout <prev-sha> && docker compose up -d --build`.
- Cert failure: temporarily flip Cloudflare proxy on with Flexible SSL while debugging — accepting that this is a stopgap, not a fix.
- Disaster: `/var/hawke/data` is rsynced off-box manually (v1 — no automated backups yet).

## Out of scope (v1)

- CI/CD automation (GitHub Actions → GHCR → VPS pull) — manual `git pull && up -d --build` for now.
- Automated backups of `/var/hawke/data` — manual rsync only.
- DDoS protection / Cloudflare proxy mode — gray cloud only.
- `www.hawke-app.xyz` subdomain.
- Log shipping, metrics, alerting.
- Multi-host / HA.

## Verification

- DNS: `dig hawke-app.xyz +short` returns Hetzner IP.
- TLS: `curl -I https://hawke-app.xyz` → 200; `openssl s_client -connect hawke-app.xyz:443 -servername hawke-app.xyz </dev/null | openssl x509 -noout -issuer -dates` shows Let's Encrypt issuer and ~90-day validity.
- App: landing page loads; analysis pipeline produces a report; `/report/<host>/<stamp>` opens.
- Admin: `/admin` redirects to `/admin/login` without cookie; correct password unlocks; stats and migrated reports visible with pagination.
- Storage: a freshly run analysis writes `/var/hawke/data/reports/<host>/<stamp>/report.json`; restart of the app container preserves it.
- No Blob: `pnpm ls @vercel/blob` returns nothing; `.env` has no Blob token; analyses still succeed.
