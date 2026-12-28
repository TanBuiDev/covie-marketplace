# Catalog public read reliability

## Root cause
The former SSR layout performed root and per-root category/location requests; every catalogue page fetched each card's full review list. Requests originated at the private Next process (the shared loopback rate bucket). Speculative dynamic link prefetch increased traffic. HTTP failures and malformed responses were converted to null/empty; category/detail routes could show a misleading 404. Users had to reload the entire page.

## Changes
- Public, aggregate GET endpoints: `/api/v1/categories/tree`, `/api/v1/location-areas/browse`, `/api/v1/catalog/items/ratings?itemIds=...` (maximum 50 unique IDs per batch). No legacy N+1 fallback. Homepage uses summaries and at most four real review detail reads for its four excerpts. Unknown review summaries are omitted, not represented by zero.
- Server-only fetchers in `covie-server-api.ts` use request-local React cache keyed by path, retry policy and validated edge IP. No durable cache of personalized data, stock, price or offers. Public scopes and exact page/filter/location/variant query parameters remain intact.
- One automatic retry maximum for network failures and 500/502/503/504, or 429 with a valid short Retry-After. Long or missing rate-limit delay is not shortened into repeated requests. Explicit retry button preserves the current URL, filters, page and keyboard focus. Malformed data, genuine empty results and genuine not-found are distinct. Deals polling is single-flight, visibility-aware, respects cooldown and removes stale prices on failure.
- Disable speculative prefetch from high-fanout category/product links.

## Safe deployment opt-in
`COVIE_TRUST_EDGE_FORWARDED_IP=true` is **off by default** and must only be set on the verified deployment where the sole public ingress:
1. restricts ingress to trusted proxy CIDRs;
2. overwrites, never appends/accepts attacker-provided X-Forwarded-For, and strips Forwarded;
3. obtains the client IP from its authenticated CDN/proxy connection;
4. exposes neither Next nor Spring nor internal cache proxy to direct traffic, and the internal proxy preserves the single sanitized XFF.

The server-only wrapper reads only request-bound X-Forwarded-For, accepts exactly one Node net.isIP IPv4/IPv6 literal, rejects invalid/ambiguous values, and forwards no cookies, Authorization, arbitrary addresses or other inbound headers. Missing request/flag/header or invalid value falls back to the existing shared rate limit. Backend limits are unchanged. Never enable on an unverified host; if topology changes remove the flag. Coordinate deployment of the backend aggregate routes and frontend in the same release. Do not enable real transactions when deploying the code.

## Local regression
`node --test scripts/qa/catalog-read-recovery.test.mjs`, plus the catalog/promotion/review regression suite. Start the GET-only fixture `node scripts/qa/catalog-read-fixture.mjs` (127.0.0.1:35041), start an isolated Next instance bound to 127.0.0.1:35042 with fixture API and test-only edge flag, and run `node scripts/qa/catalog-read-browser.mjs`. Fixture traffic, addresses and pricing are synthetic; there are no production requests or writes.
