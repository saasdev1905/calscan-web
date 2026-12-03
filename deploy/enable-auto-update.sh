#!/usr/bin/env bash
# Turns on automatic updates: checks GitHub every 2 minutes, log in /var/log/calscan-deploy.log
set -euo pipefail
APP_DIR="${BLOCKDECK_DIR:-/var/www/calscan}"
cat > /etc/cron.d/calscan-deploy <<CRON
# CalScan: deploy new commits from GitHub (see $APP_DIR/deploy/auto-update.sh)
*/2 * * * * root BLOCKDECK_DIR=$APP_DIR bash $APP_DIR/deploy/auto-update.sh >> /var/log/calscan-deploy.log 2>&1
CRON
chmod 644 /etc/cron.d/calscan-deploy
echo "Auto-update on. Log: tail -f /var/log/calscan-deploy.log"
