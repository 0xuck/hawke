#!/usr/bin/env bash
# Pulls the latest pushed commit on this VPS, rebuilds the app image, and
# restarts the docker-compose stack. Logs every step (timestamped) to
# /var/hawke/data/deploy.log so the same trace is visible via the admin
# panel's /api/admin/deploy-log endpoint and via `tail -f` over SSH.
#
# Usage (on the VPS):
#   hawke-deploy                     # foreground, attached to log
#   nohup hawke-deploy > /dev/null & # background, log keeps writing
#
# Idempotent: rerun any time.

set -e

LOG=/var/hawke/data/deploy.log
REPO=/opt/hawke

mkdir -p "$(dirname "$LOG")"

# Mirror stdout+stderr to the log file from here on. The host bind mount
# (/var/hawke/data → /app/data inside the container) makes the same file
# readable from the Next.js admin endpoint.
exec > >(tee -a "$LOG") 2>&1

ts() { date -u +%Y-%m-%dT%H:%M:%SZ; }

echo ""
echo "════════════════════════════════════════════════════════════════"
echo "[$(ts)] DEPLOY START — host=$(hostname)"
echo "════════════════════════════════════════════════════════════════"

cd "$REPO"

echo "[$(ts)] step=git-pull"
git pull --ff-only
echo "[$(ts)]   → at $(git rev-parse --short HEAD): $(git log -1 --format='%s')"
echo ""

echo "[$(ts)] step=docker-build (this is the slow one — ~30s incremental, ~5m cold)"
docker compose build app
echo ""

echo "[$(ts)] step=docker-up"
docker compose up -d
echo ""

# Caddyfile is bind-mounted as a single file; when `git pull` replaces the file
# (new inode) the container keeps reading the original inode, so `caddy reload`
# sees "config unchanged" and the new sites never load. Restarting the caddy
# container re-resolves the bind mount against the current file. ~1-2s downtime,
# trivially correct. Cheap; do it unconditionally.
echo "[$(ts)] step=caddy-restart"
docker compose restart caddy
echo ""

echo "[$(ts)] step=verify"
sleep 2
docker compose ps
echo ""
echo "[$(ts)]   HTTP probe:"
curl -sI https://hawke-app.xyz 2>/dev/null | head -3 || echo "  (probe failed — DNS / TLS not ready yet)"

echo ""
echo "════════════════════════════════════════════════════════════════"
echo "[$(ts)] DEPLOY DONE"
echo "════════════════════════════════════════════════════════════════"
echo ""
