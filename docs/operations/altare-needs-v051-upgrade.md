# Altare: V051 buyer-needs migration decision and release contract

**Design for review. Not an installer, live authorization, or evidence of a successful upgrade.**
Scope: the existing Supervisor/JAR and standalone Next web runtime on Altare, exactly V050 -> V051.
Do not use this document as a manual recipe to replace the running jar. Until a distinct
operator-only command **and its recovery tests** have been reviewed, stop at rehearsal.

## Why an ordinary deploy is unsafe

- `infra/scripts/altare-release.sh` (also used by `scripts/deploy-altare.ps1` and
  `infra/scripts/altare-update.py`) requires identical canonical migration filenames
  and SQL contents in both jars. On failure after switching it automatically reinstalls
  the previous jar/web, without a schema or NEED reader compatibility decision.
- The updater holds `.update.lock` for its lifetime and the installer holds
  `.release.lock`. A prior staging directory makes the updater report
  `review previous attempt`. Do not remove the directory, locks or marker to force it.
  Never push a schema-changing release into the live release lane ahead of this gate.
- `infra/deploy/deploy.sh` uses Docker/GHCR digest manifests on a different host layout;
  it is NOT an alternate Altare installer. Its [forward-compatible rollback policy](deploy-rollback.md)
  is useful as a design pattern. No down migration, repair, reset, reseed or imposed baseline.
- SQL reviewed at backend commit `fe9e14186bd78bdab6a1bc9f91417664dde6067e`:
  `apps/api/src/main/resources/db/migration/future/V051__need_composer.sql`.
  Git blob contents (LF, 1087 bytes), SHA-256
  `127f1a8378e8b4e45a672e95fda2bafbbf6a430de463ddb5a77c53277b2301e6`.
  This is **not** the identity of the future integrated CI release or its jar.

## Required explicit upgrade gate (proposed; not implemented by this document)

Add a separately invoked, non-networked-by-default **manual-only schema-upgrade
command**. Keep `altare-release.sh`, the ordinary polling path and schema guard intact.
No generic `allow-mismatch`, SQL runner, permissive env switch or marker.
Support a single reviewed recipe with these states:
`preflight -> backup-verified -> quiesced -> live-v050-verified -> migrating ->
verified-v051-writes-off -> serving-writes-off`. Treat later activation as a
separate `approved -> activated` transaction, never implicit in a release.
Journal durable phase boundaries without credentials or private record contents.
On interruption reconcile live Flyway history, active binary hashes, actual gate and
acceptance traffic; resume or fail closed. A journal alone is not truth. Do not
reuse a grant past expiry, on another host, on changed input or a different release.

**Fail-closed inputs, validated inside the locks immediately before the live transition:**

1. Positive identification of the one operator-approved host, DB identity, DB/schema,
   expected active full Git SHA and actual jar/web fingerprints. Verify internal files
   and owner permissions, reject symlinks/duplicate archive paths, distinguish a
   legitimate prior deployment staging directory from a partially switched deployment.
   No arbitrary artifact or user-supplied shell command. Never print env or DB row data.
2. Verified main push CI, security checks, matching full-SHA Altare package workflow
   and three immutable assets. Verify repository/workflow/ref, release tag, publisher,
   provider-reported artifact digest provenance, size/checksums of jar and web and exact expected
   transition. Independently review helper at its pinned revision. Use the established
   upload, expansion and disk checks for app artifacts plus extra headroom measured for
   DB backup/restore, heap, WAL and a retained compatible fallback. Host `df` alone
   does not prove tenant quota. Unproven space or unsafe maintenance duration: abort.
3. Enforce byte equality of **all** historical migration resources in both jars, including
   canonical/Social lineage, .sql.conf and any callbacks/companion resources; normalize
   nothing silently. The only new resource allowed is the one reviewed future/V051 SQL
   at its exact approved digest. Verify historical full version/script/checksum/success
   rows in the named schema and actual lineage marker; independently Flyway validate the
   selected lineage using the app configuration. See [migration lineages](migration-lineages.md).
   No mixed/failed/drifted/missing/extra states, lock conflicts or second process can proceed.
4. Approval binds exact source/target artifacts, recipe/SQL digest, evidence hash,
   backup/retention policy, maintenance window and rollback pair named below. Authorize
   photo/budget writes separately; no general control-script update, real customer
   transaction, unrelated business mutation, money change or network policy change.
5. Valid rollback evidence includes a V051-aware consumer for *all* need surfaces,
   not just one green health check. A prior V050 build is not a general fallback.
   Test failures before and after every phase, killed process/restart, stale approval,
   upgraded DB with old active marker, duplicate invocation, incompatible fallback,
   busy locks, extra/edited SQL, insufficient backup space and repeated startup.
   Ordinary install must still reject the synthetic V051 diff unchanged.

## Restore rehearsal before the window

Use the actual running V050 app/schema lineage, target PostGIS/PG major, extensions,
collation, and exact candidate CI artifact. No real user-visible action.

- Identify the target by an independent connection identity check. Make a consistent custom
  `pg_dump`, mode 0600, checksum, verify directory listing and restore into a **separate,
  positively identified empty DB**, never the source. Run `postgres-backup.sh`,
  `verify-dump.sh`, `postgres-restore.sh` and `verify-backup.sh` where host paths and
  tools match the [backup runbook](backup-restore.md). Do not turn on a production-restore
  override. Inventory extension/role privileges separately; the dump uses no-owner/no-acl.
  Use only approved private encrypted retention/off-host destination. If no destination
  or isolated capacity is approved, stop and request it; do not transfer a real DB to a laptop.
- Isolate disposable app/DB, Redis, media, worker queues and outbound network. Never reuse
  production credentials/endpoints for push, email, object store or payment. Do not bring a
  live outbox online in the clone. Keep dumps, restorations and reference images operator-only;
  export aggregate validation records, never names, contact info, images, tokens or dump data.
- Compare baseline at a common consistent snapshot (a changing inventory count at two wall-clock
  times is not a restore error). Compare V050 full history and business invariants *before*
  applying V051. `infra/scripts/verify-restored-invariants.sh` includes the Flyway version;
  do not expect its V050 output to equal V051. Add comparisons for prices/variants, stock
  available/reserved, active campaign and order-deal links, orders/items/events, need requests/
  responses, relevant notifications and private associations. Check stable value digests as well
  as counts where data preservation matters.
- Run exact candidate with enhanced writes OFF against the copy. Verify only V051 applied,
  original history/business fields unchanged, four new nullable columns empty on old rows,
  zero reference rows, all constraints valid, second startup zero pending and unchanged history.
  Measure ALTER lock wait, PG resources, execution/downtime and post-migration validation.
  CHECK validation can scan the needs table; bound lock and statement waits for the migration
  session and refuse a long-running transaction or insufficient headroom. Avoid server-global settings.
- Verify exact V051-aware API + intended web and retained old *web* pair in the clone. Exercise
  old and new clients with gate OFF, gate ON with disposable buyer/seller/OTHER roles, product/
  service/resale matching, quote -> chat -> eligible NEED checkout, expiration/moderation and
  private image access. Verify unauthorized paths return no content, including after turning
  writes OFF with an existing enhanced resale post. No real order, payment, broadcast or upload
  to shared media. Test *actual* V050 binary against the populated copy with exposure blocked;
  a healthy process cannot establish business compatibility.

## Approved maintenance: time-box the live outage

Rehearse off the live path before booking downtime. Take a **fresh** consistent recoverable
snapshot/backup for the actual change. If the verified rehearsal backup is not the cutover
snapshot, bind both identities and rehearse fresh final restore as required by the approved RPO.
Rehearsal duration and capacity determine downtime, not an invented estimate.

1. Match reviewed SHA and exact approved window. As in the [pause protocol](altare-space-guard.md),
   record active SHA, initial Supervisor state, health, existing pause marker and its identity.
   Create an exclusive owned marker only if absent; wait for a *new* paused heartbeat (300 s
   poll), no pending manual release or retention request, stable active SHA and healthy services.
   Register recovery before stopping only `demo-update` if previously running. Acquire
   nonblocking update then release locks. Never delete a lock or commandeer an existing pause.
2. Quiesce writes and in-flight requests/jobs using a tested bounded maintenance boundary on
   the affected API/web. This must include independent writers and scheduled consumers, not
   just an upload switch; do not stop PG/Redis/media/edge. Verify no mutating transactions or
   outbox workers are still connected. If a candidate would become publicly reachable on
   Supervisor startup, or can process live queued work during verification, a rehearsed
   maintenance routing/worker gate is a prerequisite; never guess a launcher's flags or edit
   shared routing without scope. While quiesced record fresh consistent backup + aggregate
   invariants; verify backup in isolated target, and check baseline unchanged before promotion.
3. Run reviewed manual procedure against exactly that DB using the candidate app's own lineage
   selection and Flyway. No manual replay of the SQL. Keep `COVIE_NEED_COMPOSER_WRITES_ENABLED=false`
   (Spring `covie.needs.enhanced-writes-enabled`) on the live candidate. Once verified, activate
   candidate jar and web in order with the rehearsed compatible reader/worker pairing.
   Before opening traffic verify buyer/merchant access boundaries, aggregate reads and live authenticated
   `GET /api/v1/me/need-requests/composer-capabilities` says false. No live order/image or post
   required. Test real mutations on the clone. Check version/digests, 8 expected services after
   restoring updater, read-only catalog/deals/checkout screens, need detail and appropriate
   visibility. Release marker updated only after verified promotion, never to coerce an installer.
4. Restore originally running updater with pause retained; release owned locks appropriately before
   restarting the daemon (it takes the lifetime update lock). Verify *new* paused heartbeat and
   health. Remove only an owned identity-matched marker, verify *new* unpaused/current-SHA
   heartbeat if originally unpaused; if initially paused, leave paused. Prevent the next main
   release from substituting an incompatible reader. No retention request consumption during
   maintenance. Restore public access only after gate/state and health agree; on uncertainty
   retain isolation and report, do not announce success.
5. **Later, independent activation:** only for the authorized exact V051-aware app + web +
   V051-aware fallback with separate checkout/notification/read isolation proof. Set the
   actual backend write flag true via a rehearsed scoped configuration/restart, verify the
   capability endpoint and web both report support, then read-only smoke/observe. Existing
   checks do not authorize changing rates, unrelated flags, orders, photos, campaigns or prices.

## Rollback decision

| Observed state | Allowed containment / recovery |
|---|---|
| No schema change; unchanged V050 history/rows and app | Abort, restore previously healthy services/intent; keep evidence. |
| V051 committed; no enhanced rows or related events and writes remained fenced | Leave V051 in place. Prefer V051-aware API gate OFF + rehearsed prior web. Use V050 only if exact binary, full workflows and complete absence of unsafe writes/in-flight events have been proven on the same upgraded lineage; otherwise forward-fix with impacted paths isolated. |
| Any enhanced data exists, gate was exposed, or any uncertainty | Immediately stop enhanced writes (gate OFF alone does not suppress all readers or queued notifications). Keep last rehearsed V051-aware reader with appropriate web; otherwise isolate all affected creation/discovery/quote/image/notification/checkout paths and roll forward. Do not start V050 or its workers; never erase posts/images to recover compatibility. |
| Failure/unknown during DDL, restore, health check or journal recovery | Stop; inspect Flyway, locks, binary/config and DB without inventing success. Avoid automatic data restoration. Keep public/worker isolation when incompatible, and protect backup/evidence until recovery is verified. |
| Actual DB loss/corruption | Separate owner-authorized recovery incident: preserve source, restore private PITR/backup into a new DB, validate and reconcile intervening business writes; only then consider a controlled connection cutover. Never restore over active data because an app deploy failed. |

No write to production, control installation, restore, downtime, enabling of enhanced writes
or claim of live verification is implied by approval of this document.


## Implemented offline tools (local; no live release attempted)

This branch includes two deliberately narrow tools, rather than a host-control
replacement or an automatic artifact promoter:

- `infra/scripts/altare-v051-preflight.py` verifies the independently obtained
  CI artifact digests, active revision, prior JAR, candidate checksum manifest,
  exact V051 SQL, full historical migration resources in both lineages (including
  companions), and presence of the migration-only entrypoint. It rejects partial
  staging, ambiguous archive paths, edited/additional SQL, wrong artifact identity
  and missing migration entrypoint. Exit success means **artifact preflight only**,
  not CI provenance verification, backup proof, owner approval or promotion.
- `vn.covie.database.NeedV051OfflineMigration` is a candidate fat-JAR entrypoint
  that does not instantiate the application context. It uses the real
  `MigrationLineageConfiguration`, validates applied checksums, accepts only the
  one pending migration, requires a quiesced target and exact snapshot fingerprint,
  and verifies historical rows, 20 critical business tables, the new constraints,
  and absence of enhanced posts/photos. Row data remains in PostgreSQL; only
  aggregate hashes are output. It bounds individual PostgreSQL operations and
  refuses unknown history or any other client session. This does not hold a DB
  admission gate; the maintenance controller must independently fence writers
  across the **entire** operation. Inspect is intended only for unexposed V050/V051,
  not a monitoring command after traffic/enhanced writes.
- `python3 -B infra/scripts/tests/test_altare_v051_preflight.py` exercises synthetic
  archives and the fail-closed recovery classifier. `NeedV051OfflineMigrationTest`
  rehearses the migrator via pg_dump/pg_restore on isolated PostgreSQL18/PostGIS
  fixtures, not on actual customer data. The normal installation guard and its
  tests are unchanged. A production-approved promotion/rollback controller is
  still required, as described above.

Example **read-only** preflight (values must come from independently verified
CI evidence; never derive the expected values from the same untrusted bundle):

```sh
python3 -B infra/scripts/altare-v051-preflight.py \
  --active-jar /opt/covie/covie-api-0.1.0-SNAPSHOT.jar \
  --bundle "$VERIFIED_CANDIDATE_DIR" --active-revision-file /opt/covie/active-demo \
  --prior-revision "$APPROVED_PRIOR_SHA" --candidate-revision "$APPROVED_CANDIDATE_SHA" \
  --prior-jar-sha256 "$INDEPENDENT_PRIOR_JAR_HASH" \
  --candidate-jar-sha256 "$INDEPENDENT_CANDIDATE_JAR_HASH" \
  --candidate-web-sha256 "$INDEPENDENT_CANDIDATE_WEB_HASH"
```

Candidate archive invocation (not the normal jar main class; credentials supplied
only via the operator-controlled process environment):

```sh
java -Duser.timezone=UTC -Dloader.main=vn.covie.database.NeedV051OfflineMigration \
  -cp "$VERIFIED_CANDIDATE_DIR/api.jar" \
  org.springframework.boot.loader.launch.PropertiesLauncher inspect "$EXPECTED_DB"
```

The CLI accepts the exact live loopback target `localhost:5433/covie_demo` or
`127.0.0.1:5433/covie_demo`, and separate rehearsal names
`covie_v051_rehearsal_<short-lowercase-id>` at a fixed loopback port 55351. It
requires `DB_URL`, `DB_USERNAME` and `DB_PASSWORD` and refuses URL overrides/
embedded credentials. In a controller, capture only those three keys privately
from the verified existing API PID's environment **before** stopping that PID;
never source the real API script (it starts servers), print environment values,
copy credentials to a laptop, expose them as arguments, or persist them in the
release journal. Separate clone credentials must be independent. Keep operator
tool output root-only; never run with shell tracing.

**Evidence from 29 December 2026, read-only Altare observation; recheck before any
approval/window.** The then-active release was catalog SHA dd56cec... with all eight
services RUNNING. The actual API java process used the expected DB_URL, with
username/password present, no Spring datasource/Flyway overrides and no composer
flag. The launcher had no scheduler-disable/main-selector support, and the edge
proxied the API without a known maintenance switch. The database was PostgreSQL18
and approximately 26.4 MB (25.2 MiB), with eight client connections before stopping
the API. The app role was neither superuser nor CREATEDB. Host filesystem reported
ample **physical** space, but app quota was unmeasured. Local PostgreSQL18 initdb,
pg_ctl, PostGIS tools and postgres OS account existed. Standard backup directory
did not exist. These are not guarantees for the next active revision, free tenant
quota, or permission to initialize a clone.

**Specific clone/backup route to rehearse and approve:**

1. Reserve private, root-owned `/opt/covie/maintenance-v051/<candidate-sha>/backup/`
   mode 0700, dump/hash/meta 0600. No host data export. Off-host encrypted retention
   only through an already authorized private destination. Establish tenant quota
   headroom (not `df`), including dump, scratch and isolated PostgreSQL cluster.
2. While updater held per pause protocol and API/web stopped, verify no other
   sessions. Run the inspect command above for source; create a custom-format
   dump with the documented `postgres-backup.sh` using remapped **private**
   environment keys (`PGHOST=127.0.0.1`, `PGPORT=5433`,
   `PGDATABASE=covie_demo`, existing DB user/password), then `verify-dump.sh`.
   Retain the exact backup hash and snapshot hash; re-inspect source after the
   dump. Archive/digest and data baseline must match the cutover snapshot.
3. Do not increase privileges for the real app role. The host role cannot create a
   separate DB. Proposed alternative is a disposable PG18 cluster under a private
   checked path owned by the postgres OS user, started on previously verified free
   loopback port 55351 with private authentication (`initdb` + `pg_ctl`),
   matching extension/version/locale. A separate generated clone password belongs
   only to the clone. Restore the dump to the empty rehearsal DB with the normal
   script and no production override; do not expose it publicly. Cluster
   ownership/path, authentication, quota, cleanup and actual runtime isolation
   have **not** been rehearsed on Altare: use a separately reviewed and approved
   procedure or stop. Do not start the full Spring app with production service
   credentials on a restored copy. Compare clone inspect output to quiesced source.
4. With exact clone snapshot equal to source and private backup verified, test
   the one-off command on the clone (all named variables are reviewed evidence,
   never placeholders fabricated to satisfy a check):

```sh
COVIE_V051_OPERATOR_CONFIRM=V051-OFFLINE-MAINTENANCE \
  java -Duser.timezone=UTC -Dloader.main=vn.covie.database.NeedV051OfflineMigration \
  -cp "$VERIFIED_CANDIDATE_DIR/api.jar" \
  org.springframework.boot.loader.launch.PropertiesLauncher apply-v051 "$EXPECTED_DB" \
  "$QUIESCED_SOURCE_SNAPSHOT_SHA" "$RESTORED_SNAPSHOT_SHA" "$VERIFIED_BACKUP_SHA"
```

   Compare resulting prior history and business hashes; inspect again. For the
   later live application this exact command requires separate user maintenance
   consent, exact pinned artifact pair, source recheck, both held release locks,
   tested recovery, and validated no other writers. The arguments and environment
   string are deliberately narrow operator attestations, **not** owner consent
   or cryptographic proof of restore by themselves.
5. Since current Altare has no verified routing/worker fence, application startup
   is normal traffic/worker exposure. Only after offline migration/validation and
   compatible artifact stage are verified can the approved live procedure start
   API/web with gate false; record exposure *before* any start. From this point
   there is no database rollback to the cutover snapshot. First-read smoke happens
   after exposure, not a false promise of a pre-exposure HTTP smoke. Keep deliberate
   pause and compatible forward recovery ready if health fails. No automatic
   generic migration exception or unchecked manual JAR replacement.
6. Prefer one exact CI candidate with V051-aware backend and new capability-aware web.
   Basic posting must work with the gate OFF without inventing a default location.
   After offline upgrade and smoke, retain that exact API/web pair as the V051-aware
   fallback. Explicit enhanced opt-in comes later; disabling the same write flag
   rolls back the enhancement, not its stored data or privacy-aware readers. Future
   releases with identical migration resources can use the ordinary release guard,
   but fallback pairs must prove compatibility with any enhanced posts. Only consider
   a separate compatibility release if there is a demonstrated need. Before any
   exposure a verified, exact offline snapshot may support a separately approved
   recovery if all writes were fenced and the snapshot remains current. After any
   mutation/traffic since the snapshot no full restore or unrestricted V050; shut
   affected paths as necessary and forward-fix.
