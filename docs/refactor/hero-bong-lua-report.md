# CoVie · Hero Warm Ivory & Golden Rice Panicles (Option A Exact Match) — Report

- **Target App:** `apps/web-mercur` (`http://localhost:3001`, API `http://localhost:8081`)
- **Reference:** User-provided `Option A – Warm Neutral` (`CoVie_Hero_Bong_Lua.md`)
- **Implementation Approach:** Replaced earlier procedural vector render with direct photographic extraction & multi-scale harmonic Laplace inpainting of the user's uploaded Option A image (removing mockup text, chip, buttons, 3 mockup cards, and `"Option A - Warm Neutral"` label while keeping 100% of the photographic golden rice panicles, sweeping botanical shadows, warm champagne sunlit backdrop, and 3D cream-sand S-curve waves dissolving cleanly into `#FAF8F4`).
- **Source Files Modified / Added:**
  - `apps/web-mercur/src/components/enterprise/EnterpriseHeader.tsx` (scroll- & popover-aware seamless bottom border: `border-transparent` at top of `/` with `0px` layout shift, smoothly restoring `border-[#DEDAD1]` on scroll `> 8px`, Mega Menu / search / area popover open, and all non-home routes)
  - `apps/web-mercur/src/app/page.tsx` (separate static `aria-hidden`, `pointer-events-none` `<picture>` background layer + selective `.covie-hero-top-blend` top mist dissolving the header-to-hero seam while preserving rice panicle crispness)
  - `apps/web-mercur/src/app/covie-colors.css` (`.covie-hero-ivory` `#F4EFE6` immediate fallback + `.covie-hero-bong-lua-layer` `opacity: 1` light / `opacity: 0.14; mix-blend-mode: luminosity` dark + `.covie-hero-top-blend` fading seamlessly from `#FAF8F4` light / `#0D1210` dark)
  - `apps/web-mercur/public/studio/hero-bong-lua-desktop.webp` (`1920×724` WebP, **23,766 bytes / 23.2 KB** — loaded exclusively at `>= 1024px`)
  - `apps/web-mercur/public/studio/hero-bong-lua-mobile.webp` (`840×520` WebP, **6,342 bytes / 6.2 KB** — loaded exclusively at `< 1024px`)

## Verification Summary (74/74 Real-Browser PASS)
- `pnpm typecheck`: **PASS (exit 0)**
- `pnpm lint`: **PASS (exit 0)**
- `pnpm build` (34/34 routes): **PASS (exit 0)**
- Hero Bông Lúa Suite (`verify-hero-bong-lua.mjs`): **13/13 PASS**
  - Single-asset viewport delivery proven (`1440px` loads only `desktop.webp` 23.2 KB; `768px` & `390px` load only `mobile.webp` 6.2 KB)
  - Slow-load (`450ms` delay): immediate `#F4EFE6` ivory fallback, `488px -> 488px` (`0px` layout shift)
  - Contrast on luminous left ivory: H1 `13.03:1`, Subtitle `6.02:1`, CTA `5.48:1`, Link `6.71:1`, Area chip `6.73:1`
  - Mobile `390px`: `heroHeight = 299px`, category heading at `y = 567px` above fold, long area `"Vinhomes Grand Park · TP. Thủ Đức"` clean with zero overflow
  - Mega menu over Hero + Escape close + Primary CTA navigation + Dark Mode (`opacity: 0.14`) all PASS with 0 console/page errors
- Warm Ivory Color System Suite: **20/20 PASS**
- Typography System V1 Suite: **20/20 PASS** (`CLS = 0.0008`, 6 same-origin `.woff2` / 136 KB, 0 `Inter`)
- Signature Flow Brand Suite: **10/10 PASS**
- Mercur Review Fixes & Sliding Underline Suite: **11/11 PASS**

## Evidence Directory (`docs/refactor/evidence/hero-bong-lua/`)
- `before-desktop-1440.png` / `after-desktop-1440.png`
- `before-desktop-1920.png` / `after-desktop-1920.png`
- `before-tablet-768.png` / `after-tablet-768.png`
- `before-mobile-390.png` / `after-mobile-390.png`
- `after-mobile-390-long-area.png`
- `after-desktop-1440-dark.png`
- `verification-results.json`
