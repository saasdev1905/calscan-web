#!/usr/bin/env bash
# Sourced by setup-server.sh and deploy.sh. Makes Node 22+ available for CalScan
# WITHOUT replacing the server's system Node, which other sites may depend on.
# Sets BLOCKDECK_NODE (path to the node binary) and puts it first on PATH.

BD_NODE_DIR=/opt/calscan-node
# Blockdeck on the same server may already have a private Node 22: reuse it.
if [ -x /opt/blockdeck-node/bin/node ] && [ "$(/opt/blockdeck-node/bin/node -p 'process.versions.node.split(".")[0]')" -ge 22 ]; then BD_NODE_DIR=/opt/blockdeck-node; fi

_major() { "$1" -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0; }

if command -v node >/dev/null && [ "$(_major "$(command -v node)")" -ge 22 ]; then
  BLOCKDECK_NODE="$(command -v node)"
else
  if [ ! -x "$BD_NODE_DIR/bin/node" ]; then
    case "$(uname -m)" in x86_64) _arch=x64 ;; aarch64|arm64) _arch=arm64 ;; *) echo "Unsupported CPU $(uname -m)"; exit 1 ;; esac
    _file="$(curl -fsSL https://nodejs.org/dist/latest-v22.x/SHASUMS256.txt | grep -o "node-v22[^ ]*-linux-${_arch}.tar.xz" | head -1)"
    [ -n "$_file" ] || { echo "Could not find a Node 22 download"; exit 1; }
    echo "Installing private Node ($_file) into $BD_NODE_DIR. System Node is left alone."
    _tmp="$(mktemp -d)"
    curl -fsSL "https://nodejs.org/dist/latest-v22.x/$_file" -o "$_tmp/node.tar.xz"
    mkdir -p "$BD_NODE_DIR"
    tar -xJf "$_tmp/node.tar.xz" -C "$BD_NODE_DIR" --strip-components=1
    rm -rf "$_tmp"
  fi
  BLOCKDECK_NODE="$BD_NODE_DIR/bin/node"
  export PATH="$BD_NODE_DIR/bin:$PATH"
fi
export BLOCKDECK_NODE

# Wait until the API answers and has at least one food (or give up after ~2 minutes).
wait_for_api() {
  for _ in $(seq 1 60); do
    _out="$(curl -sf 'http://127.0.0.1:8788/v1/foods?limit=1' 2>/dev/null || true)"
    if [[ "$_out" == *'"slug"'* ]]; then return 0; fi
    sleep 2
  done
  echo "API is up but has no foods yet (USDA key missing or slow); the site fills in as foods arrive."
  curl -sf http://127.0.0.1:8788/v1/health >/dev/null
}

# Which web server fronts CalScan: cPanel's Apache, or nginx on a plain server.
is_cpanel() { [ -d /usr/local/cpanel ]; }

install_proxy_conf() {
  if is_cpanel; then install_apache_conf; else install_nginx_conf; fi
}

# cPanel: add our proxy rules as a userdata include for the calscanai.app vhost.
# Nothing is written into httpd.conf directly, and a failed config test rolls back,
# so the other sites on this server keep running whatever happens here.
install_apache_conf() {
  local domain=calscanai.app owner changed=0
  owner="$(/usr/local/cpanel/scripts/whoowns "$domain" 2>/dev/null || true)"
  if [ -z "$owner" ]; then
    echo "Apache: $domain is not on this server yet. Create it in WHM (Create a New Account, domain $domain), then run this again. Other sites untouched."
    return 0
  fi
  local src tmp; tmp="$(mktemp)"
  src="$(cat deploy/apache-calscan.conf)"
  local ips=""; for ip in $(curl -fsSL https://www.cloudflare.com/ips-v4 2>/dev/null) $(curl -fsSL https://www.cloudflare.com/ips-v6 2>/dev/null); do ips+="RemoteIPTrustedProxy $ip"$'\n    '; done
  # Without Cloudflare's list we would trust the header from anyone, so leave it off instead.
  [ -n "$ips" ] || { src="${src/RemoteIPHeader CF-Connecting-IP/# RemoteIPHeader off: Cloudflare IP list unavailable}"; ips="#"; }
  printf '%s\n' "${src/\#CLOUDFLARE_IPS\#/$ips}" > "$tmp"
  for kind in std ssl; do
    local dir="/etc/apache2/conf.d/userdata/$kind/2_4/$owner/$domain" f
    f="$dir/calscan-proxy.conf"
    mkdir -p "$dir"
    if ! cmp -s "$tmp" "$f"; then
      [ -f "$f" ] && cp "$f" "$f.bak"
      cp "$tmp" "$f"; changed=1
    fi
  done
  rm -f "$tmp"
  [ "$changed" = 1 ] || { echo "Apache: $domain proxy already up to date"; return 0; }
  /usr/local/cpanel/scripts/rebuildhttpdconf >/dev/null
  if apachectl -t >/dev/null 2>&1; then
    /usr/local/cpanel/scripts/restartsrv_httpd >/dev/null
    echo "Apache: $domain now proxies to CalScan (account: $owner)"
  else
    echo "Apache: new config failed the test, rolling back:"; apachectl -t 2>&1 | tail -3
    for kind in std ssl; do
      local f="/etc/apache2/conf.d/userdata/$kind/2_4/$owner/$domain/calscan-proxy.conf"
      if [ -f "$f.bak" ]; then mv "$f.bak" "$f"; else rm -f "$f"; fi
    done
    /usr/local/cpanel/scripts/rebuildhttpdconf >/dev/null
    apachectl -t >/dev/null 2>&1 && echo "Apache: previous state restored, other sites unaffected"
    return 1
  fi
}

# Install our nginx file safely: if the test fails, put the previous file back,
# so a mistake here can never take down the other sites on this server.
install_nginx_conf() {
  local SUDO=""; [ "$(id -u)" -ne 0 ] && SUDO="sudo"
  local dst=/etc/nginx/sites-available/calscan
  if [ ! -s /etc/ssl/calscan/origin.pem ] || [ ! -s /etc/ssl/calscan/origin.key ]; then
    $SUDO rm -f /etc/nginx/sites-enabled/calscan
    echo "nginx: Cloudflare origin certificate missing in /etc/ssl/calscan. CalScan is not enabled in nginx yet (other sites untouched)."
    return 0
  fi
  [ -f "$dst" ] && $SUDO cp "$dst" "$dst.bak"
  $SUDO cp deploy/nginx-calscan.conf "$dst"
  $SUDO ln -sf "$dst" /etc/nginx/sites-enabled/calscan
  if $SUDO nginx -t >/dev/null 2>&1; then
    $SUDO systemctl reload nginx
    echo "nginx: calscanai.app enabled"
  else
    echo "nginx: new config failed the test, restoring the previous one:"
    $SUDO nginx -t 2>&1 | tail -3
    if [ -f "$dst.bak" ]; then $SUDO cp "$dst.bak" "$dst"; else $SUDO rm -f /etc/nginx/sites-enabled/calscan; fi
    $SUDO nginx -t >/dev/null 2>&1 && echo "nginx: previous state restored, other sites unaffected"
    return 1
  fi
}
