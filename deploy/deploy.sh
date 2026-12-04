#!/usr/bin/env bash
# Runs on the server for every update (GitHub Actions calls it after a push to main).
# The live site keeps serving the old build until the new one is complete.
set -euo pipefail
cd "${BLOCKDECK_DIR:-/var/www/calscan}"
source deploy/node.sh

git fetch --quiet origin main
git reset --hard origin/main      # server never has its own edits; .env and data/ are ignored by git
npm ci --no-audit --no-fund

npm run build -w server
pm2 startOrReload deploy/ecosystem.config.cjs --only calscan-api --update-env
wait_for_api

# Build into a separate folder, then swap it in. A failed build leaves the live site untouched.
rm -rf site/.next-build
NEXT_DIST_DIR=.next-build npm run build -w site
rm -rf site/.next-old
[ -d site/.next ] && mv site/.next site/.next-old
mv site/.next-build site/.next
pm2 startOrReload deploy/ecosystem.config.cjs --only calscan-site --update-env
rm -rf site/.next-old
pm2 save >/dev/null

install_proxy_conf || echo "Code deployed, but the web server change was rolled back. Check the message above."
# Tell Bing/Yandex which pages changed (sitemap diff); never blocks the deploy.
(sleep 90; cd server && DATA_DIR="${DATA_DIR:-/var/www/calscan/server/data}" npm run -s indexnow) >/tmp/indexnow.log 2>&1 &
echo "Deployed $(git rev-parse --short HEAD) at $(date -u +%FT%TZ)"
