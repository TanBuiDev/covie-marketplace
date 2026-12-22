#!/usr/bin/env bash
# Sourced by deploy and rollback after the API configuration has passed validation.
case "$target" in staging|production) ;; *) echo "Specify staging or production" >&2; exit 2;; esac
export COVIE_API_ENV_FILE="$env_file"
export COVIE_WEB_ENV_FILE="${COVIE_WEB_ENV_FILE:-/etc/covie/$target-web.env}"
[[ -r "$COVIE_WEB_ENV_FILE" && "$COVIE_WEB_ENV_FILE" != "$env_file" ]] || { echo "Separate web configuration required" >&2; exit 1; }
public_url="$(sed -n 's/^COVIE_PUBLIC_URL=//p' "$env_file")"
[[ "$public_url" =~ ^https://([a-z0-9-]+\.)+[a-z0-9-]+$ ]] || { echo "Expected one HTTPS origin" >&2; exit 1; }
domain="${public_url#https://}"
if [[ "$target" == staging ]]; then
  [[ "$domain" == staging.* || "$domain" == stg.* ]] || { echo "Use a staging or stg subdomain" >&2; exit 1; }
else
  [[ "$domain" != staging.* && "$domain" != stg.* ]] || exit 1
fi
grep -Fxq "COVIE_PUBLIC_URL=$public_url" "$COVIE_WEB_ENV_FILE" || { echo "Web/API origin mismatch" >&2; exit 1; }
grep -Eq '^(REDIS_URL|COVIE_SSR_REFRESH_REDIS_URL)=rediss?://.+' "$COVIE_WEB_ENV_FILE" || { echo "SSR Redis missing" >&2; exit 1; }
if grep -Ev '^(#.*|[[:space:]]*|COVIE_PUBLIC_URL=.*|REDIS_URL=.*|COVIE_SSR_REFRESH_REDIS_URL=.*)$' "$COVIE_WEB_ENV_FILE" >/dev/null; then
  echo "Unexpected web environment key" >&2; exit 1
fi
openssl x509 -in "$tls_dir/fullchain.pem" -noout -checkend 604800 >/dev/null || { echo "TLS certificate expires within seven days" >&2; exit 1; }
openssl x509 -in "$tls_dir/fullchain.pem" -noout -checkhost "$domain" | grep -q 'does match certificate' || { echo "TLS hostname mismatch" >&2; exit 1; }
[[ -d "$state_dir" ]] || install -d -m 0750 "$state_dir"
export COVIE_NGINX_CONFIG="$state_dir/nginx-$target.conf"
sed -e "s/covie.vn www.covie.vn;/$domain;/g" -e "s|https://covie.vn|https://$domain|g" "$repo_root/infra/docker/nginx.prod.conf" > "$COVIE_NGINX_CONFIG.tmp"
mv "$COVIE_NGINX_CONFIG.tmp" "$COVIE_NGINX_CONFIG"
export COVIE_PUBLIC_URL="$public_url" COVIE_DEPLOY_TARGET="$target"
