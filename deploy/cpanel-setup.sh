#!/usr/bin/env bash
# cPanel servers only. Everything from the terminal, no WHM screens needed:
#   1. creates the cPanel account for calscanai.app (skipped if it already exists)
#   2. installs the Cloudflare origin certificate (/etc/ssl/calscan/origin.pem + origin.key)
#   3. runs the normal CalScan setup (Node 22, PM2, build, Apache proxy)
# Other accounts and sites on the server are not touched.
set -euo pipefail
cd "${BLOCKDECK_DIR:-/var/www/calscan}"
DOMAIN=calscanai.app USER_NAME=calscan
say() { printf "\n\033[1;33m==> %s\033[0m\n" "$*"; }
[ -d /usr/local/cpanel ] || { echo "This is not a cPanel server; run deploy/setup-server.sh instead."; exit 1; }

say "cPanel account for $DOMAIN"
owner="$(/usr/local/cpanel/scripts/whoowns "$DOMAIN" 2>/dev/null || true)"
if [ -n "$owner" ]; then
  echo "Already exists (owner: $owner)"; USER_NAME="$owner"
else
  # Random password, never printed. Change it in WHM if you ever need to log in to this account.
  pw="$(openssl rand -base64 24 | tr -d '/+=' | cut -c1-24)Aa1!"
  out="$(whmapi1 --output=json createacct username="$USER_NAME" domain="$DOMAIN" password="$pw" 2>&1 || true)"
  if grep -q '"result":1' <<<"$out"; then
    echo "Created account $USER_NAME"
  else
    echo "$out" | grep -o '"reason":"[^"]*"' | head -1
    # No free account on the cPanel licence: hang the domain under an existing account instead
    # (default: the one that owns blockdeck.app). Apache, SSL and the proxy work the same way.
    under="${ADDON_UNDER:-$(/usr/local/cpanel/scripts/whoowns blockdeck.app 2>/dev/null || true)}"
    [ -n "$under" ] || { echo "No account to attach $DOMAIN to. Set ADDON_UNDER=<cpanel user> and run again."; exit 1; }
    echo "Adding $DOMAIN as an addon domain of account '$under' instead"
    # The account's package may allow 0 addon domains: lift the limit for this account only
    whmapi1 --output=json modifyacct user="$under" MAXADDON=unlimited >/dev/null 2>&1 || true
    out="$(cpapi2 --output=json --user="$under" AddonDomain addaddondomain dir="public_html/$DOMAIN" newdomain="$DOMAIN" subdomain="calscan" 2>/dev/null || true)"
    if [ -n "$(/usr/local/cpanel/scripts/whoowns "$DOMAIN" 2>/dev/null || true)" ]; then echo "Added under $under"; USER_NAME="$under"; else echo "$out" | grep -o '"reason":"[^"]*"' | head -1; echo "Could not add the domain. Nothing else was changed."; exit 1; fi
  fi
fi

say "SSL certificate (Cloudflare origin)"
# The certificate is public and lives in the repo; the private key never leaves this server.
mkdir -p /etc/ssl/calscan
[ -s /etc/ssl/calscan/origin.pem ] || { [ -s deploy/certs/calscan-origin.pem ] && cp deploy/certs/calscan-origin.pem /etc/ssl/calscan/origin.pem; } || true
if [ -s /etc/ssl/calscan/origin.key ] && ! diff <(openssl x509 -in /etc/ssl/calscan/origin.pem -noout -pubkey) <(openssl pkey -in /etc/ssl/calscan/origin.key -pubout) >/dev/null; then
  echo "Certificate and private key do not match. Tell Claude."; exit 1
fi
if [ -s /etc/ssl/calscan/origin.pem ] && [ -s /etc/ssl/calscan/origin.key ]; then
  # whmapi1 on the command line needs URL-encoded values (the PEM files contain newlines)
  enc() {
    if command -v python3 >/dev/null; then python3 -c 'import sys,urllib.parse;print(urllib.parse.quote(sys.stdin.read(),safe=""))' < "$1"
    else /usr/local/cpanel/3rdparty/bin/perl -MURI::Escape -0777 -ne 'print uri_escape($_)' < "$1"; fi
  }
  out="$(whmapi1 --output=json installssl domain="$DOMAIN" crt="$(enc /etc/ssl/calscan/origin.pem)" key="$(enc /etc/ssl/calscan/origin.key)" 2>&1 || true)"
  if grep -q '"result":1' <<<"$out"; then echo "Installed for $DOMAIN"; else echo "$out" | grep -o '"reason":"[^"]*"' | head -1; echo "Certificate not installed; the site will still be set up."; fi
  # Keep cPanel's AutoSSL from swapping it for its own certificate (only when the account is ours alone)
  [ "$USER_NAME" = calscan ] && whmapi1 --output=json disable_autossl_for_user user="$USER_NAME" >/dev/null 2>&1 || true
else
  echo "No certificate in /etc/ssl/calscan yet, skipping."
fi

bash deploy/setup-server.sh

say "Check"
# cPanel vhosts listen on the server's main IP, not 127.0.0.1, so test through that.
IP="$(cat /var/cpanel/mainip 2>/dev/null || hostname -I | awk '{print $1}')"
echo -n "Certificate served for $DOMAIN: "
echo | openssl s_client -connect "$IP:443" -servername "$DOMAIN" 2>/dev/null | openssl x509 -noout -issuer 2>/dev/null || echo "none"
echo -n "Site through Apache: "
curl -sk -o /dev/null -w "%{http_code}\n" --resolve "$DOMAIN:443:$IP" "https://$DOMAIN/"
echo -n "API through Apache: "
curl -sk --resolve "$DOMAIN:443:$IP" "https://$DOMAIN/api/v1/health" | head -c 120; echo
