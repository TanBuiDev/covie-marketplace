#!/usr/bin/env bash
# Expects an initialized, encrypted, remote restic repository. No prune or delete.
set -euo pipefail
umask 077
: "${RESTIC_PASSWORD_FILE:?Use a protected password file}"
: "${RESTIC_REPOSITORY:?Remote restic repository required}"
: "${COVIE_NODE_EXPORTER_TEXTFILE_DIR:?Textfile directory required}"
case "$RESTIC_REPOSITORY" in
  s3:https://*|sftp:*|rest:https://*|b2:*|azure:*|gs:*) ;;
  *) echo "Require remote storage" >&2; exit 2 ;;
esac
dump="$(realpath -e "${1:?Pass the exact completed dump}")"
[[ "$dump" == *.dump && -s "$dump.meta" ]] || exit 2
stamp="$(stat -c %Y "$dump")"
age=$(( $(date +%s) - stamp ))
(( age >= 0 && age <= 93600 )) || { echo "Refusing stale dump" >&2; exit 1; }
bash "$(dirname "$0")/verify-dump.sh" "$dump"
scratch="$(mktemp -d)"
trap 'rm -f "$scratch/result" "$scratch/verify.dump"; rmdir "$scratch"' EXIT
restic backup --json --tag covie-postgres "$dump" "$dump.sha256" "$dump.meta" > "$scratch/result"
id="$(jq -er 'select(.message_type=="summary") | .snapshot_id' "$scratch/result")"
[[ "$id" =~ ^[a-f0-9]{8,64}$ ]] || exit 1
restic dump "$id" "$dump" > "$scratch/verify.dump"
cmp -s "$dump" "$scratch/verify.dump" || { echo "Restored bytes differ" >&2; exit 1; }
pg_restore --list "$scratch/verify.dump" >/dev/null
sha256sum "$dump" | cut -d' ' -f1 > "$dump.offsite.tmp"
mv "$dump.offsite.tmp" "$dump.offsite"
metric="$(mktemp "$COVIE_NODE_EXPORTER_TEXTFILE_DIR/.offsite.XXXXXX")"
printf 'covie_offsite_verified_timestamp_seconds %s\n' "$stamp" > "$metric"
chmod 644 "$metric"
mv "$metric" "$COVIE_NODE_EXPORTER_TEXTFILE_DIR/covie_offsite.prom"
echo "Offsite copy retrieved and verified"
