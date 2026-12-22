#!/usr/bin/env bash
set -euo pipefail
repo_root="$(cd "$(dirname "$0")/../../.." && pwd)"
fixture="$(mktemp -d)"
trap 'rm -f "$fixture"/{privkey.pem,fullchain.pem,web,api,nginx-staging.conf}; rmdir "$fixture"' EXIT
state_dir="$fixture"
tls_dir="$fixture"
env_file="$fixture/api"
export COVIE_WEB_ENV_FILE="$fixture/web"
printf 'COVIE_PUBLIC_URL=https://staging.example.invalid\n' > "$env_file"
cp "$env_file" "$COVIE_WEB_ENV_FILE"
printf 'REDIS_URL=redis://redis.invalid:6380\n' >> "$COVIE_WEB_ENV_FILE"
native="$fixture"
if command -v cygpath >/dev/null; then native="$(cygpath -m "$fixture")"; fi
MSYS_NO_PATHCONV=1 openssl req -x509 -newkey rsa:2048 -nodes -days 30 \
  -subj /CN=staging.example.invalid -addext subjectAltName=DNS:staging.example.invalid \
  -keyout "$native/privkey.pem" \
  -out "$native/fullchain.pem" 2>/dev/null
target=staging
source "$repo_root/infra/deploy/prepare-ingress.sh"
grep -Fq 'return 301 https://staging.example.invalid$request_uri;' "$COVIE_NGINX_CONFIG"
grep -Fq 'server_name staging.example.invalid;' "$COVIE_NGINX_CONFIG"
reject() {
  if (source "$repo_root/infra/deploy/prepare-ingress.sh") 2>/dev/null; then
    echo "Invalid ingress configuration accepted" >&2
    exit 1
  fi
}
target=production
reject
target=staging
printf 'DB_URL=invalid\n' >> "$COVIE_WEB_ENV_FILE"
reject
sed -i 's/staging.example.invalid/staging.other.invalid/g; /DB_URL/d' "$env_file" "$COVIE_WEB_ENV_FILE"
reject
echo "Staging host, TLS and environment isolation gates passed"
