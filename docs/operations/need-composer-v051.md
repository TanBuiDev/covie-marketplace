# V051: private buyer need posts

## Change and compatibility

New shared V051 adds four nullable columns: listing preference, VND budget range
and desired local date. Old rows remain unchanged. Existing expiry closes the quote
window. Each image is a server-redecoded JPEG derivative, max three at 256 KiB each
stored in the post transaction. No orphan uploads or public storage. No buyer
coordinates, unstripped originals or image bytes in list payloads. Images add up to
768 KiB per illustrated post; check retention, free space and backup throughput.

## Release gate (operator, not performed by this document)

1. Freeze concurrent releases. Record candidate/prior SHA and API/Web digests, actual
   database/schema/lineage, full Flyway history and checksums, available space, backup
   destination/access policy, expected recovery time, and approved maintenance window.
   V051 must be the only additional migration. Verify both lineages; never edit
   applied scripts. Obtain explicit operator/owner approval after the rehearsal.
2. Take a consistent private backup and verify a full restore to a disposable DB;
   compare history, business rows, references and counts. Rehearse V050 to V051 with
   exact candidate and repeat startup. Verify previous-shaped writes and stored needs.
3. Test the previous binary against the upgraded disposable DB. Additive columns are
   NOT sufficient for business rollback: older discovery/quote logic ignores resale
   constraints on new posts. Prefer a rehearsed V051-compatible fallback; otherwise
   disable NEED mutation/discovery/quotes/checkout and related notifications while
   recovering. Do not expose old business logic on newly posted needs.
4. The ordinary Altare updater/manual release rejects migration drift. Keep this guard
   intact. Use a separately reviewed schema-upgrade procedure; if unavailable, STOP.
   Do not swap JARs, fake hashes, repair, reset, baseline or change release markers to
   bypass the guard. Pause writes and confirm a restorable backup or PITR point.
5. After specific approval: deploy API/migrate + validate, then matching web and client.
   Verify scoped images, user-selected location, active/expired/moderation, real quotes,
   chat and NEED checkout with an approved fixture. No real payment or customer order.
   Resume traffic/updater only when gate, schema, binary and smoke checks agree.
6. On regression, suspend new writes and use compatible fallback or forward fix. Never
   drop columns, images or reset history. Restoring after traffic resumes can lose
   unrelated orders: require separate approval and reconcile intervening writes.

## Write gate

The V051-aware API defaults covie.needs.enhanced-writes-enabled to false. Use the
explicit Spring application property or COVIE_NEED_COMPOSER_WRITES_ENABLED.
Authenticated GET /api/v1/me/need-requests/composer-capabilities reports the actual
gate. While disabled, old-shaped requests remain accepted; requests containing
optional enhanced fields fail without side effects (503), not silently degraded.
Completed idempotency replays, reads, authorization, listing-kind filtering and
lifecycle protections remain active. Confirm gate=false with API and old web, then
deploy compatible web and explicitly enable the gate only after approved smoke.
Fallback: keep V051-aware API with gate=false and the capability-aware web in its
minimal mode. The V050 UI supplies hardcoded coordinates/quantity on publish; if
restoring that UI, disable its old composer until authentic user-selected location
can be guaranteed. Never expose unrestricted V050 API or silently drop newer data.

## Opt-in cross-role regression (disposable only)

The ordinary web test command must never log in or create real orders. To run
the real-browser acceptance after an API or UI change, use a private worktree
and an isolated PostGIS + Redis + API + Next build:

1. Generate a new UUID nonce. On a freshly created loopback-only
   `postgis/postgis:18-3.6` container (database/user `covie`), set the Docker
   label `covie.qa.needs-isolated=<nonce>`. Bind only to loopback and use generated
   credentials. Do not reuse any existing instance, fixture file or browser.
2. Run the candidate API against that DB and its own Redis. Start with
   `COVIE_NEED_COMPOSER_WRITES_ENABLED=false`; disable real payments, mail and
   external delivery. Build **and** run Mercur using `COVIE_API_INTERNAL_URL`
   pointing to this API. Seed only this container using a throwaway checkout
   of `scripts/seed-ui-fixture.ps1 -PostgresContainer <owned-id>`. That script
   creates credentials private to the disposable checkout; never log them.
3. Set `COVIE_NEEDS_QA_NONCE`, `COVIE_NEEDS_QA_PG_ID` (full container ID),
   `COVIE_NEEDS_QA_API_PORT`, `COVIE_NEEDS_QA_WEB_PORT` and
   `COVIE_NEEDS_QA_FIXTURE` (absolute private path to that new fixture).
   Optionally set `COVIE_PLAYWRIGHT_CHROME` and `COVIE_NEEDS_QA_SCREEN_DIR`
   (existing private output directory). With root and Mercur deps installed:

   ```sh
   node apps/web-mercur/scripts/qa/needs-real-browser.mjs --prepare
   node apps/web-mercur/scripts/qa/needs-real-browser.mjs off
   # Restart only the isolated API with the enhanced-write gate enabled.
   node apps/web-mercur/scripts/qa/needs-real-browser.mjs on
   # Restart the same candidate API with the gate disabled again.
   node apps/web-mercur/scripts/qa/needs-real-browser.mjs off-after
   ```

The preparation command checks the Docker label and fixture categories, then
gives those two categories unique QA slugs inside the owned container. Before
authentication, the test requires both loopback HTTP surfaces to expose the
correct unique category. It checks a buyer, matched seller, unrelated buyer
and guest; verified prices, quote replacement/withdrawal; private reference
images, two-way chat, NEED checkout, replay, order confirmation, mobile and
desktop in both themes. The smoke consumes a synthetic resale unit. Start a
fresh fixture for a repeat. Remove only the owned processes, containers, test
credentials and screenshots afterward. This regression does not exercise live
payments or authorize a schema migration on any shared environment.
