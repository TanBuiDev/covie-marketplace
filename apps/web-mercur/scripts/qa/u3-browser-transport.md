# Browser gate for opt-in U3 catalog uploads

From the repository root, run `node apps/web-mercur/scripts/qa/u3-browser-transport.mjs`. Requires the repository's locked web dependencies, Chromium/Chrome, Docker Desktop, and the pinned MinIO image already cached. This script never pulls an image; it refuses server URLs or real credentials as inputs. The optional `CHROME_EXECUTABLE_PATH` points to a local browser.

## What is exercised

The fixture renders the actual Mercur Seller `CatalogMediaUploader` and its real `clientApi` in Chromium; only visual dependencies are substituted. A synthetic CSRF/init/complete API issues a genuine AWS SDK path-style, region-`auto` presigned PUT for a fresh private MinIO bucket. Completion performs authenticated HEAD and byte-for-byte GET. The storage proxy applies precisely the CORS policy under test, then forwards the request to MinIO. All data and short-lived fixture credentials are generated locally. Both origins use distinct ephemeral loopback ports. The fixture only stops its own uniquely named container; object data lives in tmpfs.

| Case | Browser-visible behavior | Server proof |
| --- | --- | --- |
| Valid PNG | One new image in the seller form | One preflight, one signed PUT (200), one completion; same MIME, length and bytes; anonymous GET denied |
| Object already present | Upload error | Conditional PUT returns 412; original content unaltered; no completion |
| Origin not allowed | Upload error | One preflight, no PUT, no completion |
| Required header absent from CORS | Upload error | One preflight, no PUT, no completion |
| Storage origin absent from CSP | Upload error | No preflight, no PUT, no completion |

The actual preflight asks for PUT, Content-Type and If-None-Match. The signed request carries the image MIME and `If-None-Match: *`. Neither the browser session cookie nor an Authorization header crosses origins. The script does not create real listings or contact Altare.

## Production acceptance, separate from this fixture

* The actual bucket's Connect panel specifies the global endpoint `https://u3.altare.global` and signing region `auto`. Use path-style addressing. The [regional reference](https://docs.altare.gg/u3/locations) does not supersede this bucket setting; do not authorize an additional hostname.
* [U3 CORS](https://docs.altare.gg/u3/cors): configure the **private catalog bucket** for the exact seller origin `https://covie.tanbui.io.vn` (no path or trailing slash); allow PUT and the explicit request headers `Content-Type` and `If-None-Match`. There is no need for CORS credentials or exposed ETag in this flow. Existing published galleries should be served from the same-origin CoVie read route with normal per-object authorization. Do not make objects anonymously readable.
* The web page's CSP and the bucket's CORS are independent. If an existing CSP actually blocks U3, amend only that policy's connect-src after approval. With no effective CSP, do not add one to Altare: configure the bucket CORS only. Do not replace other applicable CSP directives or use a wildcard. The production base configuration stays self-only. See [edge opt-in instructions](../../../../infra/docker/u3-csp/README.md) and confirm the actual HTML response in the deployment too.
* A local fixture proves neither U3's production implementation of conditional PUT/range requests nor live HTTPS/CORS/CSP. Before enabling writes, test with one disposable fixture after operator approval: inspect browser preflight + first PUT, repeat the conditional PUT and confirm 412 **and unchanged bytes**, verify authenticated HEAD/Range/GET, and confirm unauthenticated object access is denied. Verify regular published gallery URLs still work for the nine existing images. No new bucket or real credential is used by this test.
* If any provider check is inconclusive, leave new writes on the prior store. Do not strip request preconditions, skip verification, expose the bucket, or route reads away from the store that owns a persisted asset.
