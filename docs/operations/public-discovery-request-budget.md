# Storefront public discovery request budget

Public discovery uses a Redis token bucket keyed by the client IP resolved by
the existing trusted ingress configuration. The production policy currently
allows 120 requests/minute per IP across catalog metadata, category and location
reads (`PUBLIC_DISCOVERY`). Exact public catalog image GET/HEAD requests at
`/api/v1/catalog/items/<uuid>/images/<uuid>` use a separate bounded
`PUBLIC_CATALOG_MEDIA_READ` budget of 240 requests/minute per IP. They retain
the existing visibility, storage, trusted ingress and Redis failure rules.
Malformed paths and other catalog GETs remain in the metadata group; private
media and write routes do not acquire this public-media policy. Do not disable,
inflate or bypass either policy to make navigation work.

The storefront shell used to request category roots, each root's children,
location roots and each location root's children on every page (including
/deals). Numbered category pages then requested a full review page separately
for each of up to 24 cards. SSR requests without a verified client address can
share one internal loopback rate-limit bucket. Thus legitimate browsing could
temporarily exhaust that bucket even while the catalog API remained healthy.

## Bounded public reads

- GET /api/v1/categories/tree: one query, active public roots with their
  immediate active children; same type filter and ordering as the individual
  root/child endpoint. Children of inactive roots are not exposed.
- GET /api/v1/location-areas/browse: one query, active roots followed by their
  active immediate children, in the same order used by the storefront shell.
- GET /api/v1/catalog/items/ratings?itemIds=<uuid>,<uuid>: one query, 1–50
  distinct item IDs. The UUID-keyed map includes only public visible items
  with an active merchant, variant and available branch offer; billing
  entitlement is checked using the existing discovery rule. It returns
  rating projection counts and averages, never review text, avatar, user ID
  or private item data. A visible item without reviews has a real zero
  summary; hidden/nonexistent/unavailable IDs are omitted. Do not replace a
  failed batch with per-card review requests or invented zero ratings.
- Existing item detail, reviews, root/child and cursor/numbered endpoints
  remain compatible and separately rate limited by the current group.

These reduce an ordinary cold category navigation to one catalog list,
one ratings batch, one taxonomy tree and one location list, apart from
legitimate card image requests. Shared public metadata can be briefly cached
and deduplicated (never cache user-specific checkout, auth or private media
responses for this purpose). Honor 429 Retry-After. Public image elements cannot
read HTTP response headers directly; retry only the same canonical public
image URL, while visible and online, using at most two automatic retries
(2-4 seconds, then 12-18 seconds) plus one recovery after a visible online/tab
return following a 30-second cooldown. A tab-local pacer spaces retry starts
by at least 200 ms. Hide failed images behind an honest placeholder, never
cache-bust or retry private/unknown media.

## Ingress identity

The API resolver does not independently choose an arbitrary forwarded
header. The existing trusted reverse proxy and framework forwarding boundary
must be verified for each deployment. The public ingress must overwrite
untrusted forwarding headers with its verified actual client address, with
private Next and API listeners inaccessible directly from the Internet.
SSR forwarding must remain off by default; only an explicitly configured
server-only trusted-edge setup may pass a validated **single literal IP**
to the internal API. Reject malformed/comma-chained input, do not trust
caller-controlled X-Real-IP or custom SSR bypass headers, and never forward
authentication/cookies for public metadata. Re-audit the complete edge and
internal proxy route before changing runtime configuration. Both API rate
caps remain bounded and independently keyed by the same trusted client IP.

Test in a disposable PostGIS/Redis database. The regression simulates several
SSR page loads through the shared loopback IP, then checks that over-budget
requests still receive HTTP 429 with Retry-After, an independent direct
client retains its own bucket, and no new custom header bypass exists.
