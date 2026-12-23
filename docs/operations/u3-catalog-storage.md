# Private U3 storage for catalog photos

Only server-issued **CATALOG_IMAGE** keys under `u3-catalog/` use U3. All existing unprefixed keys, user avatars, merchant logos/covers/contact QR, catalog videos and ads stay on MinIO. Payment gateway QR data is unrelated. A missing U3 object or denied request never falls back to a public URL or to MinIO.

Published photos use the app's item-scoped image route. Unattached READY images use their owner-only preview. Seller and Admin previews use their respective access-controlled routes. No public bucket is needed.

## API configuration

- Use `COVIE_U3_BUCKET` and API-only `COVIE_U3_ACCESS_KEY_ID` / `COVIE_U3_SECRET_ACCESS_KEY`. Keep the key in protected runtime storage, separate from default AWS credentials. No secret or full signed URL belongs in source, command arguments, frontend builds or logs.
- When all are absent, legacy behavior is unchanged. Partial configuration fails at startup. U3 uses private US-region bucket, path-style HTTPS endpoint `https://u3.altare.global`, signing region `auto` advertised by the target bucket’s Connect panel (not the compute-node city).
- `COVIE_U3_NEW_CATALOG_UPLOADS` defaults to `false`. Disabling this switch routes **new uploads only** back to MinIO. Keep the U3 credentials for previously created U3 assets.

## Gated cutover

1. Choose a dedicated **private** U3 bucket with read/write access limited to that bucket. Restrict CORS to the exact site origin `https://covie.tanbui.io.vn`, PUT, `Content-Type`, and `If-None-Match`. Browser uploads must omit application Authorization and cookies.
2. With new uploads off, upload **one synthetic object** to the intended provider via conditional PUT, attempt overwrite (must return precondition failure without changing bytes), then check authenticated HEAD, ranged GET and full byte equality. Ensure anonymous read is denied, correct-origin preflight succeeds, unrelated origin does not. A local MinIO pass does **not** prove Altare's live behavior. If any gate fails, stop; do not remove the integrity check or open public access.
3. If there is an enforced CSP, allow only `https://u3.altare.global` in the existing `connect-src` in addition to its approved sources. If the active edge has no existing policy, do **not** install a new site-wide policy as part of U3; keep its existing header behavior and use exact bucket CORS. See [CSP compatibility](../../infra/docker/u3-csp/README.md). Preserve other security headers/directives, and do not add a second policy that conflicts with the first. No extra `img-src` is needed: image display is same-origin. Test the actual effective browser policy.
4. Keep **new U3 uploads OFF** across every replica while checking the U3-aware release and during the nine-photo migration. Follow the [operator guide](../../infra/migrations/README-catalog-u3.md) and its immutable manifest. Verify the 9 source/destination SHA-256, MIME, lengths, associations and 4/2/3 gallery sizes before changing only the nine storage pointers in one conditional transaction. Keep the originals. Replays must match all bytes and identities. Re-open all nine original item/image URLs and verify bytes; copying objects alone is not a completed migration.
5. **Only after migration and public verification**, if enabling future U3 uploads is approved, stage `COVIE_U3_NEW_CATALOG_UPLOADS=true` using the [protected launcher](../../infra/migrations/README-launch.md), apply it at a separate normal guarded API start, and verify the actual authorized Seller flow. The 8,000,000,000-byte budget is serialized in PostgreSQL before signing and counts all U3 reservations including PENDING, FAILED and past retained rows; signed Content-Length binds the PUT to its reservation. This is not a guarantee on overall account cost or operation quotas. If new uploads are not approved, leave them on MinIO: existing U3 images remain readable.


## Rollback

Keep both backends readable. Disable new U3 writes if a problem arises; rerun public and authorized preview checks. To restore the nine original pointers first re-verify the preserved MinIO objects against the approved manifest, then perform the conditional rollback and verify the public routes again. Do not revert to an old U3-unaware binary or remove the U3 key while **any** other U3-only objects exist. Preserve copies until separately approved retention work.

Provider references: [locations](https://docs.altare.gg/u3/locations), [keys](https://docs.altare.gg/u3/keys), [CORS](https://docs.altare.gg/u3/cors), [public buckets](https://docs.altare.gg/u3/public-buckets).
