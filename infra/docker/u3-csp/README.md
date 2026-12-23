# Browser CSP for private U3 catalog uploads

This allows a browser to connect to one storage origin. It grants **no** S3 permission or bucket CORS, does not enable U3 uploads in the application, and does not change where any existing asset is read. It does not add U3 to img-src: the gallery can continue using CoVie's same-origin delivery route.

## Compose production

The base `infra/compose/compose.prod.yml` policy is unchanged on the wire: `connect-src 'self'`. Apply the optional `infra/compose/compose.prod.u3-csp.yml` alongside it **only** after normal staging checks and explicit release approval. The overlay mounts the static `global.map` read-only. Nginx adds only `https://u3.altare.global` to connect-src; there is no runtime URL input. To roll back the browser policy, first stop assigning new writes to U3 and drain in-flight uploads (keep existing reads on their owning backend); remove the overlay through the usual deployment. A custom Nginx configuration that uses `security-headers.conf` must also define the map in HTTP context as below.

## Altare standalone demo: no CSP change for U3

The deployed bucket's own **Connect** panel identifies the global endpoint `https://u3.altare.global` and signing region `auto`. The provider's generic regional documentation also describes a US hostname, but that is **not** the endpoint the active bucket supplies. Never allow both as a fallback. The fixed Compose map above permits only the global origin.

The running Nginx master uses `-c /opt/covie/edge.conf`, an operator-managed file outside the repository's JAR/web release. An ordinary signed-out Chromium GET of the public homepage and all three published product pages (yogurt, grapes and noodles) returned 200, the expected product titles, and **no** enforcing/report-only CSP headers or enforcing CSP meta tag. Both `/seller/catalog` and `/seller/catalog/new` redirected through SSR refresh to login (307, 303, 200); the redirects and login had no CSP. This does not establish the headers of a signed-in seller document; observe the authenticated page normally during the canary if needed. No login was performed.

**For this rollout: if there is no effective CSP on the seller document, leave Altare and Cloudflare CSP untouched.** Configure only the private bucket's exact CORS and run the authorized provider canary. Do not copy the generic Compose policy into Altare, install a new connect-src policy, reload live Nginx or add another CSP header. `altare-header.conf` is an isolated QA fixture, **not a live migration step**. If a preexisting policy blocks U3 on the authenticated page, identify its owner and obtain scoped approval to amend only its existing connect-src for the single confirmed origin. Preserve every other directive.

## Executable checks (local only)

`node apps/web-mercur/scripts/qa/u3-nginx-csp.mjs` validates real pinned Nginx with an ephemeral loopback TLS certificate and Chromium. It tests both production configs and a minimal Altare fixture, default and opt-in; verifies the full generic CSP, headers, same-origin fetch, exact U3 allow/block, and rejection of another origin. Its external canaries are fulfilled in memory **only if the browser permits them**. The Altare fixture is not a claim that live configuration was changed.

`node apps/web-mercur/scripts/qa/u3-browser-transport.mjs` exercises the actual uploader against isolated private MinIO; see [transport acceptance](../../../apps/web-mercur/scripts/qa/u3-browser-transport.md). Neither check reaches a real U3 account. Both require their pinned Docker image cached; the Nginx test also needs OpenSSL (Git for Windows is supported).
