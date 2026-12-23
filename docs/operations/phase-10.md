# CoVie Phase 10 · Release operator guide

Production is NOT APPROVED / NOT DEPLOYED. Use separate hosts, credentials, buckets, Redis, OIDC clients and databases for staging and production. Keep Social Commerce, promotion sandbox, payment, reconciliation, billing release and maintenance rebuild off. Never use the recovered database.

## Local

### Public Altare demonstration

The demo at https://covie.tanbui.io.vn uses a separate Ubuntu sandbox and synthetic users. Use only test data. The host runs Nginx, standalone Mercur web, Java 25 with the demo profile, PostgreSQL 18/PostGIS V050, Redis and MinIO under Supervisor. This is independent of staging and production. Account credentials were generated separately and stay in ignored local storage. Do not reuse local or production credentials.

Cloudflare proxies the covie CNAME to us-dal03.altare.global. Host-specific origin routing selects port 26893 and strict TLS. Renew the dedicated Origin CA certificate before 2027-12-21. Keep SSH on 26892. The Windows operator scripts require a project-local SSH host pin at `.local/dev/altare-known-hosts` (gitignored), independent of global SSH config. On a new workstation, verify the Dallas ED25519 public host key fingerprint against the trusted console (`SHA256:0/SBULE66dSJX4qEmbsO9K5fJqHaev1raeQ0qW4q2aQ` at transfer), then store the verified public entry for `[us-dal03.altare.global]:26892` there. Do not accept a fresh scan without checking the fingerprint; stop if it differs. The custom unsupported API rule excludes /api/v1/ and GET /api/session only for this host. No Tunnel is required. The origin accepts Cloudflare network ranges and loopback. Refresh the allowlist if Cloudflare changes its ranges.

The API loads the rate policies from /opt/covie/application-demo.yml. Nginx on loopback port 8089 caches successful anonymous category, location area and product review reads from server rendering for 20 seconds. Browser requests go through the main gateway. Real payments remain disabled.

The owner approved sharing the development Google client for this demo only. Both localhost callbacks remain registered alongside https://covie.tanbui.io.vn/api/v1/auth/google/callback/google. The API wrapper reads /opt/covie/secrets/google (0600). Rotate both environments together. To disable, remove the source line from the API wrapper, restart only the API and remove only the demo callback in Google Cloud. The owner confirmed successful Google sign-in on the live demo.

Cloudflare Email Sending reports ready for mail.covie.tanbui.io.vn with three bounce MX records, SPF, DKIM and DMARC. JobFailureEmail is installed but disabled. No message has been sent. Keep the root domain's mail routes unchanged.

Run `pnpm demo:status` on the operator workstation to check Supervisor, HTTPS, catalog, PWA and Google redirect. Use `pnpm demo:start` to recover a missing Supervisor. From the Altare console use `/opt/covie/start` and `/opt/covie/ctl status`. Services restart on process failure while Supervisor runs.

Altare launches a piped Bash login shell without systemd. The demo's /root/.profile sources /opt/covie/login.sh (from infra/scripts/altare-login.sh). The hook and manual starter share a lock. A real Altare restart brought all six services back without intervention. Allow about 70 seconds for Java readiness after Supervisor reports RUNNING. Check /opt/covie/logs/startup.log if startup fails. Remove only the login.sh line from /root/.profile to disable the hook.

There is no independent offsite copy. Before retaining real data, back up PostgreSQL and object storage to encrypted storage outside Altare, keep recovery keys separately and verify restoration in isolation.

The active demo uses Supervisor program webv2 on loopback 3002. The previous web build is stopped. For a demo-only rollback, restore web.v1.ini to services/web.ini under /opt/covie, run ./ctl reread and ./ctl update web, verify the old listener on 3001, validate edge.v1 with nginx -t -c /opt/covie/edge.v1 and copy it to edge.conf before ./ctl signal HUP edge. Keep webv2 running until the public check succeeds. Do not revert V050.

The active web build shares concurrent browser CSRF fetches until they resolve. HTTPS checks covered all three logins, the buyer product page, favorites status, and both operational dashboards. No live order or payment was submitted.

### Demo monitoring and releases

The Windows watch task was removed at the owner's request. Do not reinstall it. The independent demo-monitor program on Altare checks API, public HTTPS, web, Supervisor, Redis, PostgreSQL, MinIO liveness, origin certificate lifetime and available filesystem space every minute. Run `pnpm demo:status` to read the latest private report. Health transitions are logged locally, there is no external alert delivery. MinIO liveness alone does not verify uploads. The updater waits for 1 GiB free before downloading and 768 MiB after download. If the provider host is full, keep the last working build. Do not lower MinIO limits.

Install `infra/scripts/altare_space.py` as `/opt/covie/altare_space.py` **before updating the monitor, polling updater, release installer or SCP wrapper**. See the [disk headroom and private monitoring runbook](altare-space-guard.md) for source/units, rollback sizing and optional strict-quota requirements.

Install infra/scripts/altare-monitor.py as /opt/covie/monitor.py and altare-monitor.ini under services/demo-monitor.ini. For least-privilege media access, run infra/scripts/altare-media-user.py with minio-py 7.2.20 inside the demo. It creates a dedicated identity limited to GetObject, PutObject and DeleteObject on covie-media/* and checks a disposable object. The API wrapper must source secrets/media-api instead of exporting the MinIO administrator credentials. Never publish either file.

The API's optional nonsecret `COVIE_STORAGE_INTERNAL_ENDPOINT` selects its authenticated S3 client for HEAD, range reads, downloads and cleanup. On this same-host **demo** use `http://127.0.0.1:9000` only after confirming it is the private MinIO listener; keep `COVIE_STORAGE_ENDPOINT=https://covie.tanbui.io.vn` for browser presigned uploads. Leave the bucket private and use the same restricted media identity on both routes. No alternate route is tried on a denied request. Unset the override to restore the original single-endpoint behavior. The hardened `prod` profile requires non-loopback HTTPS endpoints.

### Seller subscription and notification email

Only the merchant owner can request a quote and see invoices. Subscription.paymentEnabled is the backend gate. Demo payment creation, release approval and reconciliation stay disabled. Never trust status or cancellation parameters returned by a browser. Read the matching authenticated invoice. No real payment is required for a quote.

#### Resend SMTP (disabled by default)

Use the [API environment example](../../infra/deploy/resend.env.example) and [Resend SMTP settings](https://resend.com/docs/send-with-smtp). The existing COVIE_OXMAIL_* variable names and metrics remain for compatibility. There is one notification queue and one dispatcher. This config does not enable operational alert emails.

1. Use smtp.resend.com with username resend. Set COVIE_OXMAIL_FROM to the bare address noreply@notify.covie.tanbui.io.vn. The application formats the sender as CoVie <noreply@notify.covie.tanbui.io.vn>. Port 465 uses implicit TLS. Port 587 requires STARTTLS. Both verify the server identity. Keep COVIE_PUBLIC_URL on the application's HTTPS origin.
2. Store a sending-only API key scoped to notify.covie.tanbui.io.vn in the runtime secret store. Map it to COVIE_OXMAIL_PASSWORD for the API process only. Never put it in the template, chat, command arguments, shell history, CI, or browser config. For a future private interactive Bash session with tracing disabled, use the following hidden prompt only when authorized. It applies to child processes of that shell, not an already running service.

```bash
set +x
IFS= read -r -s -p 'Resend API key: ' COVIE_OXMAIL_PASSWORD
printf '\n'
export COVIE_OXMAIL_PASSWORD
```

3. Leave COVIE_OXMAIL_ENABLED=false until delivery is separately approved. After approval, check pending EMAIL rows before enabling the API worker. Existing pending messages may be sent. Remove the temporary variable with `unset COVIE_OXMAIL_PASSWORD` after use. For legacy OxMail, restore its host, credentials and full @tanbui.io.vn login, leaving COVIE_OXMAIL_FROM unset to use that mailbox as sender.

Only eligible order, quote and billing events enqueue email while enabled. Unverified, disabled and expired recipients are skipped. An ambiguous SMTP result is marked for review without automatic retry. SMTP acceptance does not confirm inbox delivery. Local tests use synthetic credentials, a mock sender and isolated PostgreSQL. They do not verify external delivery.

The optional API alert summarizes scheduler failures every five minutes. It keeps counters in memory and retries unacknowledged totals while running. Keep COVIE_ALERT_EMAIL_ENABLED off until the owner approves delivery. Activation also requires COVIE_ALERT_EMAIL_ACCOUNT, COVIE_ALERT_EMAIL_TOKEN and COVIE_ALERT_EMAIL_RECIPIENT in protected runtime configuration. The sender is alerts@mail.covie.tanbui.io.vn. No public send endpoint exists. Provider acceptance does not verify inbox delivery.

### GitHub main to Altare

A push to main must pass backend, Mercur and contract, source security and history checks before CI calls the reusable Altare workflow. It builds a Java 25 JAR and Next standalone archive and publishes a public prerelease tagged `demo-<full SHA>`. Only source-controlled public material belongs in these artifacts. Manual bundle runs do not publish. No production tag, SSH identity or database dump is involved.

Supervisor runs demo-update on the sandbox. Every five minutes it reads public GitHub metadata without credentials, requires successful push CI on current main and a bot-owned prerelease for that SHA, verifies asset sizes, GitHub digests and SHA256SUMS, and rechecks main before activation. The operator PC can be offline. Check `/opt/covie/active-demo`, `./ctl status` and logs/demo-update.log on Altare. To pause new updates create /opt/covie/pause-updates. Remove just this marker to resume. A failed attempt is held for review under releases/<SHA>. Fix forward with a new commit.

The installer rejects SQL differences except CRLF vs LF, stages web files with safe extraction, and retains prior.jar and prior-web for rollback. It checks login configuration, web, HTTPS, PWA and catalog before accepting the SHA. Invalid SQL, simulated failed activation with rollback, and success passed in an isolated fixture. Monitor release disk usage. To refresh the bootstrap scripts over SSH, install infra/scripts/altare-release.sh as /opt/covie/release.sh, altare-update.py as update.py and altare-update.ini as services/demo-update.ini. Run ./ctl reread and ./ctl update demo-update. Restart only demo-update if the Python code changed while idle. Never roll back database migrations.

### Development setup

Use Node 24 and pnpm 11.27.1. Run `pnpm install --frozen-lockfile` at the root, then `pnpm web:install` for the independent Mercur lockfile. `pnpm dev` starts the primary web on 3001, API on 8081 and uses CoVie Redis on 6380. `pnpm dev:stop` stops managed processes. For web only, use `pnpm web:dev`. Legacy is available via `pnpm legacy:dev` on 3000. `pnpm web:test` runs the two portable inventory audits. The upstream audit needs the five licensed reference checkouts and runs separately via `pnpm --dir apps/web-mercur qa:source-map:audit`.

Register the exact Google callback `http://localhost:3001/api/v1/auth/google/callback/google` on the local client. Run `pnpm ops:check` and then sign in through /login with a consenting account to verify existing-account return, onboarding and logout. The probe stops at the authorization redirect. It never follows Google or stores OAuth parameters.

`pnpm ops:restore-local` streams a read-only dump from the standard CoVie development container to an isolated disposable PostGIS container. It checks V050 and nine table counts. Run during a quiet period. No external transfer.

## Staging preparation

1. On a dedicated Linux host install Docker Compose, Node 24, pnpm, Java 25, Chromium/Playwright, PostgreSQL 18 client tools, bash, jq, restic, OpenSSL and Python 3. Provision a reviewed checkout matching the candidate at /opt/covie/current, including executable scripts, API and web dependencies. Use a restricted deploy account and trusted SSH host keys. The workflow transfers the manifest only. Configure GitHub staging and production environments with separate SSH secrets, protected refs and mandatory reviewers.
2. Point the chosen staging or stg subdomain to staging. Only publish HTTP and HTTPS. Provision a trusted certificate and matching key under /etc/covie/tls as fullchain.pem and privkey.pem. Automate renewal and run nginx -t before reload. The deployment renders the canonical redirect and host from the API origin. Certificates must match and have over seven days left. Use a separate primary production hostname.
3. Create /etc/covie/staging.env from infra/deploy/prod.env.example outside Git. Use the hardened prod profile and staging-only services. Set COVIE_PUBLIC_URL to the exact HTTPS origin without trailing slash. Set GOOGLE_OAUTH_REDIRECT_URI to that origin plus /api/v1/auth/google/callback/google and register the same URI in Google Cloud. Use separately provisioned JWT keys, issuer, media, storage and rate-limit credentials. Create /etc/covie/staging-web.env containing only the same COVIE_PUBLIC_URL and REDIS_URL for SSR. Compose routes internal requests to api:8080 and web:3000. Run `bash infra/deploy/verify-runtime-env.sh /etc/covie/staging.env` on the host.
4. Provision an isolated migrated staging database and a current verified dump before the first deployment. Configure /etc/covie/staging-rehearsal.env as a root-only trusted shell file. Set COVIE_REHEARSAL_CONFIRM=STAGING_ONLY, COVIE_STAGING_BASE_URL, COVIE_QA_FIXTURE_PATH for disposable buyer/seller/admin accounts, PostgreSQL source and separate empty restore variables and the four mandatory drill commands described in infra/scripts/run-staging-rehearsal.sh. The cross-role scenario writes staging fixtures. Verify both backup restore and the B to A to B rollback drill. Keep evidence private.
5. Run Release with staging selected. Confirm the exact immutable images, V050 manifest, browser checks, mobile checkout, authenticated Google callback, service notifications, monitoring and rollback evidence. A successful local build does not qualify as staging evidence.

## Operations

- Daily run `bash infra/backup/postgres-backup.sh`, then `bash infra/backup/offsite.sh /absolute/path/to/completed.dump`. Set RESTIC_REPOSITORY to an initialized encrypted remote repository on a separate provider or host. Inject RESTIC_PASSWORD_FILE and provider credentials through host secrets. Protect the recovery key separately. Provide COVIE_NODE_EXPORTER_TEXTFILE_DIR. The job retrieves that exact snapshot, compares the dump and checks the archive before writing its receipt and metric. Never prune here. Define provider retention, immutable copies and a regular isolated restore drill. Media buckets need separate versioning and replication.
- Start the observability compose file on the same internal network. Provide the webhook file, Grafana secret and textfile directory. Grafana binds to loopback 3100. Schedule `bash infra/scripts/probe-ingress.sh` every five minutes with COVIE_PUBLIC_URL and the textfile directory. Check firing and resolved messages with a controlled staging outage. Alerts cover missing ingress checks, TLS expiry, stale local and offsite backups, API and scheduler health.
- `python3 infra/scripts/check-mail.py` sends to an ephemeral loopback capture. With --remote it authenticates over TLS using SMTP_HOST, SMTP_PORT, SMTP_USERNAME and SMTP_PASSWORD without sending. External delivery needs an approved test recipient, sender DNS configuration and inbox verification. This is an infrastructure probe, not a transactional email service.

## Release and rollback

Prepare the previously rehearsed immutable rollback API digest and evidence file in the reviewed checkout. Set release variables COVIE_VERIFIED_ROLLBACK_API_IMAGE and COVIE_ROLLBACK_EVIDENCE (path relative to checkout). Missing attestation blocks modern rollback. Keep the previous manifest and matching web image. A rollback changes the application images only. Never reverse Flyway migrations.

The production job requires a manual dispatch with both staging and production selected and a successful staging rehearsal in the same run. Require separate owner approval of that exact manifest after staging. A privileged operator records only the approved manifest SHA-256 in /etc/covie/approved-manifest.sha256 on the production host. Production reads /etc/covie/prod.env and /etc/covie/production-web.env and requires the latest dump's verified offsite receipt. Keep the production job blocked without these prerequisites. Remove the receipt for the approval after the approved release window.

Manual application rollback on the appropriate host uses `bash infra/deploy/rollback.sh staging` or, under the approved production incident procedure, `bash infra/deploy/rollback.sh production`. Confirm health, HTTPS, PWA, catalog, session and order access. If compatibility checks reject the target, keep the compatible API and roll forward with a reviewed fix.

## Evidence on the development machine

Mercur Docker build and non-root runtime assets passed. Launcher tests, web typecheck, inventory audits, local SMTP capture, synthetic TLS and staging gates, V050 artifact checks, Prometheus rules and Alertmanager validation passed. Chrome reached Google account selection. A local V050 restore matched nine tables. External delivery, remote storage, staging rehearsal and production remain unverified.
