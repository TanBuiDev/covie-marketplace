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
- Set COVIE_MEDIA_CANDIDATE=http://127.0.0.1:34998 and optionally COVIE_MEDIA_BASELINE=http://127.0.0.1:34997 (same fixture from pre-change revision). Set COVIE_PLAYWRIGHT_CHROME if Playwright needs a local executable. Run node scripts/qa/catalog-media-browser.mjs.

The browser regression asserts original URL, frame/painted geometry, full source aspect and containment, 1490/390/320 widths, gallery selection, zoom/Escape/focus, unavailable placeholder, dark mode, thumbnail opacity, Deal and merchant-shop cards. Before/after actual-photo and pixel-sentinel verification was also performed in an isolated read-only fixture using cached original catalog JPEG/WebP/PNG files; no production requests or changes are required for these tests.
