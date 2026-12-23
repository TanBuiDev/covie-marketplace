# CoVie demo: release retention (operator opt-in)

This cleans **only verified older app rollback directories** in `/opt/covie/releases`. It never touches the running JAR/web, DB, media, secrets, or logs. No cron, automatic prune, or age-only delete. **No request = no deletion.** A live DB/media backup is not a backup of application binaries.

## What is retained

- Current app runs from `covie-api-0.1.0-SNAPSHOT.jar` and `web-v2`. Deploying X copies the _previous_ app into `releases/X/prior.jar` and `releases/X/prior-web`. Do not treat these files as X.
- Keep the three newest distinct deployments confirmed by adjacent `Demo release healthy` / timestamped `deployed <full sha>` in that order in the updater log. The latest must equal `active-demo`. The two newest directories contain the two previous rollback pairs; keeping the third as well is deliberate.
- Preserve unknown, failed, partial, temporary, symlinked, mounted and nonstandard directories. Missing/incomplete protected pairs, ambiguous/short history, transition marker, or paused updates block cleanup. History truncation requires manual reconciliation; never infer successful history from timestamps of directories.
- A preview counts allocated filesystem blocks, not provider-billed usage. Checks require regular rollback markers, safe tree boundaries, and healthy historical records. They **do not** prove byte-for-byte equivalence to every historical CI bundle or replace a rollback rehearsal.

## Integration and preview

Install `infra/scripts/altare-release-retention.py` as root-owned `/opt/covie/release-retention.py`, with `altare-update.py` at `/opt/covie/update.py` and other release prerequisites per [phase-10](phase-10.md). The normal app bundle contains only the JAR/web; pushing it does not install host helpers. Coordinate bootstrap under an approved idle maintenance process. Do not stop the web, API or DB to run retention.

1. Use the pinned SSH connection. On Dallas, `cd /opt/covie && python3 release-retention.py` is **read-only**. Verify the active full SHA, preserved directories, every eligible SHA and total bytes.
2. Stop if the rollback targets are not understood. Never feed an earlier plan digest to a new deployment. Fingerprints bind each eligible tree and all three protected rollback trees to each relative path and its filesystem metadata (device, inode, mode, size, timestamps), never file contents. Replacing or editing a nested file invalidates the approval even if allocated bytes are unchanged. A plan is rechecked under both the updater's lifetime `.update.lock` and per-deploy `.release.lock`.
3. Independently back up current DB and bucket to `E:\WebApp\CoVie-Backups` **only**. Verify hashes of both archives against their manifest and restore receipt; verify a fresh isolated PostgreSQL restore, Flyway checksums, every READY media ref and archived object bytes. The receipt must match this active SHA and be verified within 2 hours. No backup data, objects, keys, or credentials should be copied to the server.

## One explicit request

Only after operator approval, prepare this small local JSON using values from the freshly reviewed preview and verified restore receipt (all fields mandatory):

```json
{"plan":"<64-hex approval_digest>","backup":{"source_head":"<40-hex current SHA>","verified_utc":"<UTC timestamp with timezone>","dump_sha256":"<64-hex>","media_sha256":"<64-hex>"}}
```

Publish it atomically as `/opt/covie/retention-request.json`, owned by root, regular single-link file, mode **0600**. Use a newly created private temporary file in the same root-owned directory; close it, publish without replacing an existing request (e.g. link staged file to the final name, then unlink staging), and confirm the final file has one link. Do not put it into Git or logs. The server checks the attestation's shape, time, SHA and the plan; the independent local archive/restore checks are the operator's responsibility. Do not fabricate a new timestamp for an old receipt.

The daemon processes a request **only** on a stable `current <sha>` cycle. It passes its update-lock FD to the helper, which takes the release lock, probes all eight services and local API/web, recomputes the exact plan, and checks each candidate again immediately before deleting via a directory FD. After each directory it rechecks health; failure stops the batch. A request that passes file-ownership/permissions checks is consumed exactly once even if it is stale, blocked or fails. Unsafe files are not consumed: an administrator should inspect and withdraw them. A subsequent batch needs a new reviewed preview. Manual standalone runs while the live updater owns the lock fail closed: **do not kill or bypass the updater**.

After application, run another read-only preview and verify public health, registered services, active SHA, retained pairs and data/media invariants. Report allocated-space changes separately from the provider's quota dashboard. No ability to undo a deleted old directory: don't proceed if exact historical binaries must be archived. If the app itself needs rollback, stop further cleanup, preserve diagnostics, use the normal approved rollback procedure with the most recent known-good JAR **and matching web** and re-check service health; do **not** roll back databases or mix arbitrary JAR/web pairs. For an older release whose snapshot was removed, use an independently verified original CI bundle if retained, via the normal guarded deployment process.

Test on Linux with `python3 -B infra/scripts/tests/test_altare_release_retention.py -v` (for the private request cases, run as root **in an isolated test container**). Fixtures have no network, live data or live lock FDs.
