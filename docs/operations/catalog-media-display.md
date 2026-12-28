# Catalog media display (web-mercur)

## Policy

- Image geometry belongs to its surface: card and PDP keep their existing 4:3 frame, thumbnails keep existing square/rectangular size, galleries and user-requested zoom keep their original controls. The shared catalog image component renders merchant PRODUCT, RESALE, and SERVICE images with `object-fit: contain` and centered positioning. Untrusted/source-dependent ratios are not used to guess a foreground or focal point. No automatic image magnification on hover; the promo card itself can retain its hover lift.
- Curated category/menu/hero/banner art is separate editorial content and intentionally stays `cover`. The verified 4:3 first-party cleaning-service illustration can fill preview cards; file was authored for that aspect. The portrait first-party service illustration and arbitrary merchant SERVICE uploads remain contained. Gallery, zoom, seller preview and thumbnails never use the editorial cover exception.
- `--covie-catalog-media-canvas` is the same neutral white on light/dark pages, distinct from the page surface. White-background and transparent assets composite naturally; dark/colored/real-world photos can keep visible side/vertical space rather than be faded or recolored. A modest 4px card inset and separate promo-wave strip keep frame chrome from cropping the image. Existing small favorite/discount badges and the PDP zoom trigger still occupy corners, so a rare tightly framed product can have a small portion obscured by overlay; opening the full gallery/zoom reveals the original without these card badges, and no source pixels are lost through fitting.
- No blend mode, filter, background removal or per-image pixel scan. A sampled white corner cannot establish a white backdrop, distinguish white merchandise, or guarantee correct color/material; browser canvas would add CPU/memory and CORS/security complications. Merchants do not need to remove backgrounds. The original encoded source and browser orientation/color handling are retained. Gallery selection is signaled by the existing border and accessible pressed state, not by dimming other thumbnails.
- The existing `homeCardImageProps` allowlist only provides already-built responsive WebP derivatives of first-party studio files. Merchant original/signed/media proxy URLs are not rewritten. Gallery/zoom/seller previews load the original, product image errors show a neutral unavailable icon (not an unrelated product photo); previously identified illustrative fallback artwork remains because listing lacks an actual uploaded image. Already-failed eager SSR photos are detected using native complete/naturalWidth at element attachment; no extra request for successfully decoded images.
- Browser-native lazy loading/async decoding for below-fold cards/rail/thumbs, eager main detail/zoom and first meaningful rail/list image. Fixed frame geometry reduces layout shift. CSS fit does not shrink the bytes of a fetched original; no upload transformation, DB schema, CDN, storage, private URL/cache behavior or new runtime dependency changes.

## Evidence and follow-up

The read-only offline ratio review across 163 cached primary merchant photos found aspect ratios 0.46–4.64, 128/163 (78.5%) losing >10% of source area under 4:3 cover and 105/163 losing >25%; only 3/163 showed ≥95% near-white sampled perimeter. Example switch 640×138 would lose ~71.3% width; SSD 640×177 ~63.1%; portrait dish 739×1600 ~65.4% height. These are ratios/perimeter samples, not a segmentation classifier.

If later needed, separately measure upload-time derivative generation (size-preserving thumbnails, orientation-aware decode, opt-in verified background metadata, visibility-aware retrieval). Keep originals for detail/zoom and do not automatically make product edits. Consider this only after measuring bandwidth/latency versus CPU/storage and reviewing access/no-store policy.

## Regression commands

From apps/web-mercur:

- node --test scripts/qa/catalog-media-policy.test.mjs
- Start node scripts/qa/catalog-media-fixture.mjs (loopback 34996, read-only; SVG geometric sentinels).
- Set COVIE_API_INTERNAL_URL=http://127.0.0.1:34996; start Next locally on 34998.
- Set COVIE_MEDIA_CANDIDATE=http://127.0.0.1:34998 and optionally COVIE_MEDIA_BASELINE=http://127.0.0.1:34997 (same fixture from pre-change revision). Set COVIE_PLAYWRIGHT_CHROME if Playwright needs a local executable. Run node scripts/qa/catalog-media-browser.mjs. With the synthetic fixture, set COVIE_MEDIA_SELLER_FIXTURE=1 to include the authenticated-mock seller upload preview; no real user/session or write is used.

The browser regression asserts original URL, frame/painted geometry, full source aspect and containment, 1490/390/320 widths, gallery selection, zoom/Escape/focus, unavailable placeholder, dark mode, thumbnail opacity, Deal and merchant-shop cards; optional synthetic authenticated seller upload-preview checks also passed against the final production build. Before/after actual-photo and pixel-sentinel verification was also performed in an isolated read-only fixture using cached original catalog JPEG/WebP/PNG files; no production requests or changes are required for these tests.

## Controlled before/after production-build lab

Independent QA used two production builds on the same local loopback fixture with 24 mixed real cached source/catalog images and QA edge/color sentinels. These are lab medians, not production field metrics. 24 loads: 3 trials per grid/PDP × viewport × version. Mobile 390×844, DPR 2, 4× CPU slowdown, 150 ms latency, 204,800 B/s down and 96,000 B/s up; desktop 1490×950, DPR 1, unthrottled CPU, 25 ms latency, 1,280,000 B/s down and 512,000 B/s up. MB values are rounded decimal MB.

| Surface | Median metric | Before | After |
|---|---|---:|---:|
| Mobile grid | Initial total transfer | 4.128 MB | 1.392 MB |
| Mobile grid | Raw image requests before scroll | 21 | 5 |
| Mobile grid | Load event | 20.690 s | 7.277 s |
| Mobile grid | LCP | 7.452 s (IMG) | 1.628 s (H2) |
| Desktop grid | Initial total transfer | 4.145 MB | 1.782 MB |
| Desktop grid | Raw image requests before scroll | 21 | 13 |
| Desktop grid | Load event | 3.497 s | 1.587 s |
| Desktop grid | LCP | 1.196 s | 1.384 s |
| Mobile PDP | Transfer | 783,057 B | 492,927 B |
| Mobile PDP | Load event | 4.261 s | 3.165 s |
| Mobile PDP | LCP | 1.720 s | 1.388 s |
| Desktop PDP | Transfer | 795,755 B | 580,556 B |
| Desktop PDP | Load event | 0.750 s | 0.619 s |
| Desktop PDP | LCP | 0.292 s | 0.292 s |

Mobile grid CLS remained zero; overall CLS stayed near unchanged. Grid JavaScript encoded bytes rose only 1,461 B and CSS 96 B. Long-task overage (lab heuristic, not INP or standard TBT) was 748→722 ms mobile grid, 78→47 ms desktop grid, but 393→494 ms mobile PDP; scheduling can vary. Desktop grid LCP increased 188 ms, so this is not a universal LCP win. Mobile grid LCP changed element (IMG to H2); do not interpret the difference as the same image decoding 4.6x faster.

After full scroll both versions loaded and decoded 24/24 cards; raw merchant-image requests and bytes remained identical (21 requests, 2,479,749 bytes). Total raw + local image bytes fell from 3,779,015 B to 2,732,178 B mobile / 2,582,052 B desktop due to existing local artwork derivatives. The initial savings reflect native deferral/responsive artwork, not compression or mutation of merchant uploads. Independent pixel checks retained all sentinel edge swatches and exact center RGB, unlike baseline cover cropping. No external or non-GET requests in the read-only lab, no horizontal overflow, and no page errors. Production host data, real bandwidth/CDN behavior, and field CWV were not measured by this lab.