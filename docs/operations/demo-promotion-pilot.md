# Limited public-demo SALE pilot (opt-in, not a production release)

POL-04 remains merchant-funded drafts only in production and staging. The
existing public demo can exercise persistent checkout discounts for an explicitly
approved set of **existing, buyable catalog items**, without changing product
prices, stock, photos, seller identities, or payment settings.

## Preconditions and scope

1. Confirm the exact host, service, database ownership and Spring profile with
   the operator. A public hostname is not proof of a disposable database. This
   workflow only supports the **single** active profile `demo`; never switch a
   public service to local/test, seed it, or connect it to a recovered/test DB.
2. Keep the feature disabled while reading the public item details and checking
   the operator-approved existing merchant/item/variant/location IDs, positive
   VND price, active variant/location and current available stock. Prefer
   existing primary media; if missing, use the site's explicitly identified
   illustrative fallback. Do not create photos, stock, sellers or fake price rows
   to make promotions appear. Confirm the seller/owner authorizes the discount.
3. Through an authorized read-only connection, inspect the target merchant's
   existing draft and campaign records **before** enabling anything. Verify DB
   identity and use a read-only transaction (replace the parameter with the exact
   approved merchant ID):

   ```sql
   BEGIN TRANSACTION READ ONLY;
   SELECT current_database(), current_user;
   SELECT id, code, status, version, discount_type, discount_value, min_order_vnd,
          starts_at, ends_at
   FROM merchant_promotion_drafts WHERE merchant_profile_id = :merchant_id;
   SELECT id, code, title, kind, discount_type, discount_value, minimum,
          min_quantity, item_ids, starts_at, ends_at, stopped_at
   FROM merchant_deals WHERE merchant_id = :merchant_id
   ORDER BY created_at DESC;
   ROLLBACK;
   ```

   A still-valid legacy DEAL with a matching scope and DEMO marker could become
   visible again. The demo seller dashboard intentionally hides out-of-scope legacy campaigns;
   stop cannot mutate them. Do not enable the pilot if any such unapproved active/scheduled
   campaign overlaps the selected items; obtain approval for resolving it or
   omit those items until the campaign has ended. Do not edit tables directly.
4. Record the explicit merchant, one item per campaign, selected percentage,
   time window, expected base and computed sale prices, seller authorization,
   scope and operator approval. The pilot accepts only merchant-funded SALE
   (no generic voucher, shipping, bulk, returning or combo), percentage from
   1–30, minimum order 0, quantity 1, maximum 14-day window, `DEMO-` code and
   clearly DEMO-prefixed title. Overlapping eligible campaigns for the same item
   are rejected transactionally. The allowlists accept at most 24 unique UUIDs
   per list and fail closed on malformed or empty values.

## If the owner explicitly authorizes enriching self-created demo inventory

This is a separate, bounded dataset operation, never part of release startup.
Record the owner's precise variant/location-offer IDs and target quantities.
Use an authenticated merchant account with MANAGE_LOCATION_OFFER, normal
browser CSRF and the existing inventory ledger (no SQL updates).

- Read GET /api/v1/merchants/{merchantId}/inventory and match the exact
  locationVariantId, catalog item, variant, location, TRACKED mode, stock on hand,
  reserved quantity, available quantity and stock version. Read seller GET
  /api/v1/merchants/{merchantId}/catalog-items/{itemId}, match the raw
  locationOffers entry (price, available, inventory mode, its offer version).
  Public availability false can mean merely no stock; it is not proof that the
  merchant's raw available flag is false. Verify primary media ID. Stop on any
  discrepancy between the approved before-state and current data.
- For a verified zero on hand / zero reserved item only, POST
  /api/v1/merchants/{merchantId}/inventory/{locationVariantId}/set-stock with a
  unique stable Idempotency-Key for the approved operation, the explicit target
  stockOnHand, expectedVersion from the immediately preceding inventory read,
  reasonCode MANUAL_ADJUSTMENT and a note identifying the
  owner-authorized self-created DEMO data enrichment. This sets an absolute
  stock level, locks the balance, rejects stale expectedVersion with 409 and
  quantities below reservations, and records inventory movements and actor;
  a completed identical idempotency key replays the original response even if
  stock changed later. Always re-read current stock after a replay. The old
  API permits omitted expectedVersion for compatibility, but this pilot must
  supply it for every absolute adjustment; it does not create a fake supplier,
  order or sale. Read the returned stock/reserved/available/version and verify
  movement history.
- If the raw offer.available was false, PATCH
  /api/v1/merchants/{merchantId}/catalog-items/{itemId}/location-offers/{locationVariantId}
  with If-Match carrying the exact offer ETag ("v" followed by its version)
  and payload {"available":true} only. This retains price, inventory mode and
  other fields and still checks merchant/location capability and billing
  entitlement. If raw available already true, no PATCH is needed.
- Re-read both seller inventory and public exact-location item detail. Make
  sure the precise approved variant is buyable, correct target quantity and
  unchanged price and media. Leave every other variant untouched. At this
  stage create/launch the authorized campaign through the seller workflow.
- For rollback, stop the exact campaigns first. Compare current inventories,
  reservations, movement histories and offer versions; only restore the
  recorded original stock and raw availability if this does not overwrite
  later legitimate movements or customer reservations. Use fresh idempotency
  keys, latest expectedVersion and the same audited API, never lower stock below reservations. If
  legitimate orders or inventory movement have occurred, stop and ask the
  owner; preserve order/savings records.

## Controlled enable and seller workflow

Deploy reviewed code with the flags still off. Only after explicit approval of
the listed merchant, selected items, and terms, set these **nonsecret** values
in that verified demo API runtime:

```text
COVIE_GROWTH_SANDBOX=true
COVIE_GROWTH_DEMO_RELEASE_APPROVED=true
COVIE_GROWTH_DEMO_MERCHANT_IDS=<approved-merchant-uuid>
COVIE_GROWTH_DEMO_ITEM_IDS=<approved-item-uuid-1>,<approved-item-uuid-2>
```

The running JVM reads these at startup; restart only the governed demo API
using the reviewed release workflow. No database migrations beyond already
reviewed V050 are needed. Never set these in prod/staging; the production
runtime validator rejects them. All real payment, billing release, marketing
and other feature gates remain unchanged/off. Preview checkout starts no
payment; buyer orders use existing direct settlement methods.

Use the **existing seller account authorized for the approved merchant**. In
`/seller/promotions`, create one draft per item with the approved terms and
DEMO marker, then launch its exact current draft version. The API uses
`POST /api/v1/merchants/{merchantId}/promotion-drafts` followed by
`POST /api/v1/merchants/{merchantId}/deals` (selected draft ID/version, SALE,
UTC start/end, minQuantity=1, itemIds containing the approved item's ID).
Do not bypass seller authentication with direct SQL or use an admin account
without merchant membership. Campaign launch and stop are logged with actor,
request, merchant, draft version, item, terms and timing; no programmatic
message or marketing broadcast is sent. Seller draft deletion does not stop
a launched copy. The public feed ignores out-of-scope and unlabelled campaigns.

## Acceptance and rollback

- Verify guest feed and listing, exact location/variant on product detail,
  ordinary price unchanged and expected one-unit price/expiry. Verify SKU is
  still purchasable. Test all negative/expiry/revalidation cases only in a
  disposable isolated test database; do not submit test customer orders or
  perform real payment on the public site.
- Use seller `POST /api/v1/merchants/{merchantId}/deals/{dealId}/stop` to stop
  each approved campaign, confirm no sale price remains and retain audit and
  order receipts. Then remove/reset the demo release flag, sandbox flag and
  both allowlists and restart the demo API. For an urgent shutdown, reset the
  release flag first; this immediately disables the pilot after restart even
  if rows still exist. **Do not reopen** until active/scheduled rows have been
  reviewed and stopped or expired, because existing rows may survive.
- A previously accepted checkout must revalidate; if price or campaign has
  changed it requires a fresh preview. Committed orders retain historical
  savings and are not rewritten. Rollback is config + authorized stop, not
  deleting campaign rows or reversing schema checksums.
- A real production rollout beyond this opt-in demo scope requires a separate
  POL-04 change, approved seller promotion terms, review/authorization,
  redemptions/budget/accounting/refund policy and release/security evidence.
