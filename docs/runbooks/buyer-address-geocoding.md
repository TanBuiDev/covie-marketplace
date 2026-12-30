# Buyer addresses: geocoding activation (disabled until approved)

The shared buyer address editor works with typed addresses, map pinning and device GPS without an address lookup provider. A GPS position is a point, not a verified delivery address; the buyer must review both point and text. Lookup failure must never fabricate an address or replace the saved pin.

## Optional Geoapify Free setup

The operator must create and own a **dedicated** Free project at [Geoapify My projects](https://myprojects.geoapify.com/), accept applicable terms/DPA and privacy obligations, and ensure paid overage or a paid upgrade cannot occur without separate authorization. Do not share its key with unrelated workloads. See official [pricing/credit limits and attribution](https://www.geoapify.com/pricing/), [terms](https://www.geoapify.com/terms-and-conditions/) and [privacy policy](https://www.geoapify.com/privacy-policy/). Free-tier terms may change; confirm them before opening the gate.

Store the key only in the server's existing restricted environment/secret storage (not a source file, browser, user-facing query link, GitHub issue, chat transcript or NEXT_PUBLIC configuration). The deployment operator should verify file access (owner-only) and restrict the key to the approved server IP(s) where stable. Use these environment names; this example is intentionally blank and disabled:

```text
COVIE_GEOCODING_PRIVACY_APPROVED=false
COVIE_GEOCODING_GEOAPIFY_API_KEY=
COVIE_GEOCODING_REVERSE_URL=
COVIE_GEOCODING_SEARCH_URL=
```

Do not enable a lookup provider until the owner approves activation and the privacy disclosure, confirms the dedicated Free credentials, and authorizes the server configuration change. Activation requires the key on the backend, explicit approval set true, and a controlled API restart using the normal service procedure. The app is not allowed to create a paid plan. The API calls fixed EU Geoapify endpoints over TLS; no user-supplied endpoint or browser key. A configured but invalid key never switches to another provider. The optional private compatible endpoints require separate explicit privacy approval and operator-managed HTTPS; never configure public Nominatim or a proxy to that public service.

## Limits and data minimization

- No geocoding on each keystroke or automatic provider requests while opening an existing address. The customer deliberately requests a place search/reverse lookup. Preserve manual entry and pin adjustment.
- Send only the lookup query or coordinates, not account identifiers, recipient, telephone or supplemental notes. Explain which service receives lookup input. The provider describes storage of API request information for operational purposes; successful-request data is ordinarily retained no longer than 24 hours. Do not promise zero retention or same-country processing.
- The API's Redis admission gate allows at most 1000 attempts over each app-wide 24-hour bucket, 20 over each user's 24-hour bucket, and one new attempt per second across clients. It debits attempts before network I/O (including failures), shares counters between search and reverse, uses hashed user keys, and fails closed on queue/quota/storage outages. No lookup query, coordinates, provider response or key is independently retained in CoVie lookup logs/cache; a buyer explicitly saving their confirmed address still uses the existing address record and owner-scoped storage. The conservative 1000 cap leaves room for provider-day boundaries, but Redis state loss/flush and other traffic with the same project can invalidate the cap: verify durable Redis configuration/recovery and use a dedicated provider project with its own Free hard limit/no paid overage before activation. Never reset counters to bypass limits.
- Use required Geoapify attribution and verified underlying data-source attribution when a lookup result is rendered. The prepared adapter accepts Geoapify results only when the response identifies the expected OpenStreetMap ODbL source; missing or unsupported sources must not fabricate attribution or coordinates. The map uses the existing interactive OpenStreetMap tile service only for user-facing viewing, visible attribution and normal browser caching, not bulk downloading/preloading. See [tile policy](https://operations.osmfoundation.org/policies/tiles/). Do not place a person's name, detailed address or coordinates into a tile URL outside its native viewport index.

## Acceptance and rollback

1. With the gate off and no key, verify capability endpoint reports both lookups unavailable, manual address/GPS/map pin confirmation and saving remain functional, and buyer checkout selection/version and server shipping validation are intact.
2. Local tests must use loopback synthetic public landmark candidates only (including no results, quota/429, malformed/oversize responses, blocked endpoint, timeout and stale responses). Do not send a real customer address to an external service in QA.
3. If authorized live activation is later performed, use a designated synthetic public landmark to verify search/reverse, exact attribution, result limits, both capabilities and quota behavior. Never create an actual delivery order or use an existing buyer's address for the check. Confirm that no personal address or API key appears in access logs or diagnostics; do not print upstream URLs containing credentials.
4. On any unauthorized charge risk, provider privacy issue, rate failure or outage, switch approval off and restart API using existing operational controls. No migration or address data rewrite is required. Users can continue with manual entry. Rotate/revoke exposed keys in the owning Geoapify console.
