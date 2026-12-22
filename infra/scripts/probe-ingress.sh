#!/usr/bin/env bash
set -euo pipefail
: "${COVIE_PUBLIC_URL:?HTTPS origin required}"
: "${COVIE_NODE_EXPORTER_TEXTFILE_DIR:?Textfile directory required}"
[[ "$COVIE_PUBLIC_URL" =~ ^https://[a-z0-9.-]+$ ]] || exit 2
host="${COVIE_PUBLIC_URL#https://}"
node "$(dirname "$0")/../../scripts/ops-check.mjs" "$COVIE_PUBLIC_URL"
expiry="$(timeout 15 openssl s_client -connect "$host:443" -servername "$host" -verify_return_error -verify_hostname "$host" </dev/null 2>/dev/null | openssl x509 -noout -enddate)"
end="$(date -d "${expiry#notAfter=}" +%s)"
tmp="$(mktemp "$COVIE_NODE_EXPORTER_TEXTFILE_DIR/.ingress.XXXXXX")"
printf 'covie_tls_expiry_timestamp_seconds %s\ncovie_ingress_success_timestamp_seconds %s\n' "$end" "$(date +%s)" > "$tmp"
chmod 644 "$tmp"
mv "$tmp" "$COVIE_NODE_EXPORTER_TEXTFILE_DIR/covie_ingress.prom"
