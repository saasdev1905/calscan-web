#!/usr/bin/env bash
# Pull-based updates: cron runs this every 2 minutes. If GitHub has a new commit on
# main, it deploys it. No SSH keys or secrets are stored on GitHub this way.
# A failed build leaves the live site as it was (see deploy.sh).
set -euo pipefail
cd "${BLOCKDECK_DIR:-/var/www/calscan}"
exec 9>/tmp/calscan-deploy.lock
flock -n 9 || exit 0                       # a deploy is already running
git fetch --quiet origin main
[ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ] && exit 0
echo "[$(date -u +%FT%TZ)] new commit $(git rev-parse --short origin/main), deploying"
bash deploy/deploy.sh
