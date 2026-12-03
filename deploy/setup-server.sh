#!/usr/bin/env bash
# One-time setup of CalScan on a Contabo server: cPanel (AlmaLinux + Apache) or a
# plain Ubuntu/Debian server with nginx. Safe to re-run. Does not change other sites,
# the system Node.js, or their web server files.
#
# Usage (as root, from the cloned repo):
#   bash /var/www/calscan/deploy/setup-server.sh
set -euo pipefail

APP_DIR="${BLOCKDECK_DIR:-/var/www/calscan}"
cd "$APP_DIR"
say() { printf "\n\033[1;33m==> %s\033[0m\n" "$*"; }

say "Checking ports 3001 and 8788 are free (Blockdeck keeps 3000/8787)"
listening() { local t; t="$( (ss -ltn 2>/dev/null || netstat -ltn 2>/dev/null) | awk '{print $4}' || true)"; grep -E "[:.]$1\$" <<<"$t" >/dev/null; }
ours=""; command -v pm2 >/dev/null && ours="$(pm2 jlist 2>/dev/null || true)"
for p in 3001 8788; do
  if listening "$p" && ! grep -q "calscan-" <<<"$ours"; then
    echo "Port $p is used by another program. Nothing was changed. Tell Claude which ports are free."; exit 1
  fi
done

pkg() { if command -v dnf >/dev/null; then dnf install -y "$@"; else apt-get install -y "$@"; fi; }

say "Node.js 22 for CalScan (system Node stays as it is)"
command -v curl >/dev/null || pkg curl
command -v xz >/dev/null || pkg xz
# shellcheck source=deploy/node.sh
source deploy/node.sh
"$BLOCKDECK_NODE" -v

say "git and PM2 (installed only if missing)"
command -v git >/dev/null || pkg git
# cPanel servers already run Apache on 80/443: never install nginx there.
if ! is_cpanel; then command -v nginx >/dev/null || pkg nginx; fi
command -v pm2 >/dev/null || npm install -g pm2
# Make `pm2` usable from any shell without putting our Node on everyone's PATH.
if [ ! -e /usr/local/bin/pm2 ] && [ -x "$(dirname "$BLOCKDECK_NODE")/pm2" ]; then
  printf '#!/bin/sh\nexec "%s" "%s" "$@"\n' "$BLOCKDECK_NODE" "$(dirname "$BLOCKDECK_NODE")/pm2" > /usr/local/bin/pm2
  chmod +x /usr/local/bin/pm2
fi

say "Server settings (.env)"
if [ ! -f server/.env ]; then
  cp server/.env.example server/.env
  sed -i "s/^ADMIN_TOKEN=.*/ADMIN_TOKEN=$(openssl rand -hex 24)/" server/.env
  sed -i "s/^SESSION_SECRET=.*/SESSION_SECRET=$(openssl rand -hex 32)/" server/.env
  sed -i "s/^INDEXNOW_KEY=.*/INDEXNOW_KEY=$(openssl rand -hex 16)/" server/.env
  echo "Created server/.env. Keys to add later (USDA, Anthropic, Stripe, Resend): see docs/KURULUM.md"
fi
mkdir -p server/data

say "Installing packages and building the API"
npm ci --no-audit --no-fund
npm run build -w server
pm2 startOrReload deploy/ecosystem.config.cjs --only calscan-api --update-env

say "Waiting for the API to load the first foods"
wait_for_api

say "Building and starting the website"
npm run build -w site
pm2 startOrReload deploy/ecosystem.config.cjs --only calscan-site --update-env
pm2 save
pm2 startup systemd -u "$(whoami)" --hp "$HOME" >/dev/null 2>&1 || true

if is_cpanel; then
  say "Apache (cPanel): only calscanai.app is changed"
  install_apache_conf || true
else
  say "nginx (only calscanai.app is added)"
  mkdir -p /etc/ssl/calscan /etc/nginx/snippets
  if [ ! -s /etc/nginx/snippets/cloudflare-ips.conf ]; then
    { for ip in $(curl -fsSL https://www.cloudflare.com/ips-v4) $(curl -fsSL https://www.cloudflare.com/ips-v6); do echo "set_real_ip_from $ip;"; done; } > /etc/nginx/snippets/cloudflare-ips.conf
  fi
  install_nginx_conf || true
  if command -v ufw >/dev/null && ufw status | grep -q "Status: active"; then ufw allow 'Nginx Full' >/dev/null; fi
fi

say "Done"
pm2 status
echo "Check: curl -s http://127.0.0.1:8788/v1/health | head -c 400"
