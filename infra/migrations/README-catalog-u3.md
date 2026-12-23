# CoVie: private U3 catalog pilot

One-time operator tool for **three approved public product listings (4 + 2 + 3 JPEGs,
479,493 bytes total)**. This is not a general importer. Listing IDs, media IDs,
order, gallery associations and business records do not change. Only nine existing
`media_assets.storage_key` values may change. Originals and verified copies remain.

## Before the window

- Keep the already verified DB backup, the original media backup, and the original **private
  manifest file with its exact bytes** in the approved local backup location. The CLI pins
  both its raw and semantic hashes internally. Do not publish the manifest, JPEGs, secrets,
  signed URLs or a database dump with the repository. A backup/clone is not the active demo.
- Deploy both legacy and U3 readers **first**. Confirm the authenticated private bucket,
  exact bucket gateway and signing region, dedicated post-migration read access and the unchanged website origin.
  Check the live runtime on every replica has new U3 writes disabled. Export explicitly
  `COVIE_U3_NEW_CATALOG_UPLOADS=false` to the runner. Setting this in the runner alone does
  **not** change or prove the application's live configuration. No concurrent out-of-band
  bucket writes, token/provisioning changes, or storage migration; normal serving stays on.
- The runner uses the current approved CoVie demo role (the deployment's `DB_USERNAME`
  mapped to explicit `PGUSER`), not a hard-coded username. Confirm the selected role and
  connection before starting. Do not use an administrative fallback, change grants, or
  reuse another project's credentials. CLI requires a numeric loopback `PGHOST`, explicit
  `PGPORT`, and `PGDATABASE=covie_demo`; it verifies the PostgreSQL session's active
  DB/current role and rejects a replica. A restored clone for rehearsal is intentionally
  exercised using injected clients, not the live CLI.
- PG needs SELECT on the queried columns in `catalog_items`, `catalog_item_media`,
  `media_assets`, UPDATE on `media_assets.storage_key`, and ability to take advisory and
  row locks. PostgreSQL also requires UPDATE privilege on at least one column of a table
  for `SELECT ... FOR UPDATE`; the utility only **changes** storage_key in media_assets.
  If the existing approved role cannot lock all three relations, stop rather than granting
  permissions. The utility creates no roles/tables/DBs and issues no DELETEs.
- Source: limited MinIO key for authenticated HEAD/GET/range on the nine known legacy objects.
  Inject `COVIE_STORAGE_INTERNAL_ENDPOINT` (numeric loopback HTTP), `COVIE_STORAGE_BUCKET`
  (demo media bucket), `COVIE_STORAGE_REGION`, `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY`.
  Destination: `COVIE_U3_BUCKET`, `COVIE_U3_ACCESS_KEY_ID`, `COVIE_U3_SECRET_ACCESS_KEY`
  for the private, dedicated US bucket. It needs bucket-scoped ListObjectsV2 and private
  HEAD/GET/range + conditional PutObject for the approved target keys only. Do not grant
  delete, bucket creation, ACL changes or public access; if scoped List/conditional
  creation is unavailable, stop. The CLI uses the target bucket’s advertised HTTPS S3 endpoint
  `https://u3.altare.global`, signing region `auto`, signature v4 and path-style addressing.
  This gateway does not change the US placement or the tier. Before production, separately
  verify gateway support for non-overwriting conditional PUT and authenticated read/range on an
  approved disposable fixture in the private bucket. A public 403 proves neither authentication
  nor conditional semantics. Do not use another URL or silently retry without the condition. Protect env/password-file injection
  outside this tool; never paste keys in arguments, logs or chat.
- Rehearse in a fresh, isolated DB and two disposable buckets with the original approved
  manifest and JPEGs. Set up the pinned Python dependencies in a separate runner/venv
  from `requirements-catalog-u3.txt`. The CLI installs nothing. The runner must reach
  the real same-origin public image URLs to finish the final read checks.

## Commands

Use the exact private manifest path instead of the placeholder. Do not edit its formatting.

```sh
python catalog_u3_pilot.py --manifest /private/pilot.json                 # default: read-only
python catalog_u3_pilot.py --manifest /private/pilot.json --apply         # authorized cutover
python catalog_u3_pilot.py --manifest /private/pilot.json --verify-public # public reads only
python catalog_u3_pilot.py --manifest /private/pilot.json --rollback      # authorized reverse cutover
```

1. **Dry-run:** Verify the original nine exact JPEGs (metadata, complete SHA-256,
   a true HTTP 206 middle range, JPEG signature); verify any pre-existing U3 copy
   the same way. Missing target objects are expected only while all DB pointers still
   reference MinIO. Check there are precisely three active visible items, nine READY
   catalog-image rows, exact membership with no extra links, and no key collisions.
   Dry-run does not create/complete media, make a reservation, or upload anything.
2. **Apply:** Hold the same PostgreSQL transaction-level advisory guard as the
   uploader. Check total physical bytes (including unreferenced copies) via ListObjectsV2
   and outstanding DB reservations against the conservative 8,000,000,000-byte ceiling;
   refuse on incomplete usage or insufficient headroom. This is **not** a bandwidth,
   pricing or account-wide quota estimate. Existing PENDING uploads are reserved, not
   deemed READY or migrated. Copy only absent targets using the SDK's short-lived, path-bound
   SigV4 **presigned HTTPS PUT**. The operator sends `User-Agent: CoVie-CatalogMigration/1`,
   signed `Content-Length`, `Content-Type` and `If-None-Match: *`, and follows no redirects.
   Each HTTP 200 must immediately pass authenticated HEAD, full and Range GET verification.
   On 403, a race, timeout or unknown status, stop and reconcile read-only; no browser
   impersonation, raw SDK PUT, unconditional upload or alternate gateway fallback. Re-read
   and compare both complete copies and ranges, recheck budget, then recheck associations
   under row locks. Switch exactly nine pointers in one conditional transaction.
3. **Complete:** The CLI then fetches every original same-origin item/image URL anonymously,
   follows no redirects and checks MIME, length and complete SHA. Keep the verified
   JSON receipt. Successful DB commit alone is **not** proof of a public cutover.
   If that final step fails, the status explicitly says public verification is pending:
   recheck with `--verify-public` before claiming success. No automatic reversal.
4. **Resume or rollback:** Interrupted copying may leave verified private clones with
   all pointers still on MinIO. These are not new catalog records. A new dry-run
   reconciles them; apply resumes without creating duplicates. Mixed pointers,
   missing sources, changed bytes, or a conflicting target stop without overwrites.
   Rollback rechecks original and target bytes when pointers are on U3, then changes
   all nine pointers back in one transaction. It adds no storage, so over-cap usage
   never blocks rollback. Missing targets while still all-source produce a no-op.
   Both physical copies are retained and continue to occupy storage; deleting either,
   migrating other objects, enabling future uploads or retiring old readers is separate work.
