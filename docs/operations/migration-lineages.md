# Preserved migration lineages

Social Product Card and Seller Billing were verified in isolated databases before
integration, and both had already used V020–V025. A single version-to-script mapping
cannot validate both applied histories. Do not rename applied files, run Flyway repair,
disable validation, change checksums, baseline an existing database or reset data to
resolve this collision.

## Resource mapping

| Existing history | Selected resources | Integration additions |
| --- | --- | --- |
| Fresh or common V001–V019 | `db/migration` | Billing020–034, Social035–040 |
| Billing V020–V034 | `db/migration` | Social035–040 |
| Social V020–V025 | `db/migration-social` and `db/migration/future` | Billing026–040 |

Both chains end with the same application schema at V040. The copied SQL bytes and
existing scripts remain unchanged, including the nontransactional concurrent-index
companion. Common V001–V019 are retained byte-for-byte in both trees.

`MigrationLineageConfiguration` reads the configured datasource's history table in
the configured default schema (otherwise the first configured schema/current schema).
It selects Social only for the exact successful `V020__catalog_social_caption.sql`;
the canonical marker is `V020__seller_billing_foundation.sql`. Failed, unknown or
incomplete histories and read errors stop startup. This read does not replace Flyway's
normal checksum/description validation before applying pending migrations.

## Future migrations and tools

Every new migration starts at V041 and belongs under `db/migration/future`, shared
by both lineages. Canonical `db/migration` is recursive. Do not place future SQL in
only the legacy tree or at the canonical root. A standalone Flyway tool targeting a
Social database must use the two Social locations and retain validation; programmatic
application tools should invoke the same customizer before loading Flyway. A version
number alone cannot identify a database's features or a compatible rollback binary.

## Operator precautions

Before an authorized upgrade, identify the actual host/database/schema, create and
verify a backup, inspect the full history and use the exact candidate artifact on a
restored disposable copy first. Validate business data, both feature areas and the
second startup. Preserve original history rows; the integration does not write them.
Unknown/mixed/checksum-drift histories require investigation, not automatic repair.

The source merge is not permission to connect to the recovered local database or any
shared environment. No existing database is upgraded by the handoff work. Social,
video, money/release/reconciliation and enforcement activation remain separate gates.

V046 in the shared future directory adds shopping observations on buyer_product_favorites, a catalog-pair index on order_items and the shopping_offers view. It seeds the initial state of existing favorites without sending historical alerts. The populated V013 upgrade now executes 33 migrations through V046.

### V047 — Service appointments

Shared future migration V047__service_appointments.sql adds service_booking_rules per location and service_appointments keyed by order ID. No backfill or change to existing order state. Unconfigured branches remain compatible with unscheduled service checkout. Check both tables on upgrades. Do not delete appointments to cancel a service. Use the order cancellation command.

### V048 — Merchant showcase

V048__merchant_showcase.sql adds merchant_showcases keyed by merchant_profiles.id. No backfill. Missing designs default to jade and empty shelves. Existing logo and cover IDs stay on the merchant profile. Storefront edits use the profile version and a single transaction. An unavailable listing is excluded from the public selection without discarding the merchant's saved placement.

### V049 — Web Push

Shared future migration V049__web_push.sql adds push_devices (one endpoint per authenticated browser session), push_muted (account-wide disabled topics), and push_jobs (one per notification and device). No prior notifications are replayed and no devices are subscribed by migration. Notification and job inserts share a transaction. Deleting a device removes pending jobs. Keep endpoint URLs and signing material out of diagnostics and exports.

### V050 · Merchant promotions

Both migration lineages load future/V050__merchant_deals.sql after V049. The additive merchant_deals and order_deals tables separate launched copies from V042 drafts and store savings per order. Applying V050 does not activate promotions. See the opt-in instructions in local-development.md. Disable the sandbox without removing order history or changing migration checksums.

### V051 - Private need requests

Both lineages load shared future/V051__need_composer.sql. Existing posts retain null
optional budgets, listing preference and desired date. No backfill or public URLs.
New reference images are bounded, metadata-stripped and readable only by their buyer
or currently matching authorized sellers. Enhanced writes must be explicitly enabled.
See [V051 upgrade and rollback gates](need-composer-v051.md) before any release.
