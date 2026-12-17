# CoVie · Warm Ivory Color System — Implementation & QA Report

- **Inspected HEAD:** `576379537acebba94657dbd06cb34a173b9c2800` (`refactor/mercur-first-ui`)
- **Active Frontend App:** `apps/web-mercur` (running production server at `http://localhost:3001`, API at `http://localhost:8081`)
- **Color Token Source of Truth:**
  - `apps/web-mercur/src/app/covie-colors.css` (imported in `src/app/layout.tsx` immediately after `globals.css`)
  - `apps/web-mercur/tailwind.config.ts` (semantic color mappings)
  - `apps/web-mercur/src/lib/order-status.ts` (shared semantic status badges across Buyer, Seller, Admin)
  - `apps/web-mercur/public/studio/hero-marketplace-ivory.png` (1360×760 transparent RGBA editorial trio matching natural tabletop daylight)
- **Typography V1 Co-existence:** Preserved `src/lib/fonts.ts` (`Plus Jakarta Sans` + `Fraunces`), `src/app/globals.css` semantic typography scale, and all locked Signature Flow brand SVG assets (`public/brand/covie/*`). Legacy `apps/web/` and Backend/API/DB/Docker untouched.

## Verification Gates (Combined Warm Ivory + Typography V1 Build)
- `pnpm typecheck` (`tsc --noEmit`): **PASS (exit 0)**
- `pnpm lint` (`eslint .`): **PASS (exit 0)**
- `pnpm build` (`next build`, 34/34 routes): **PASS (exit 0)**
- Warm Ivory & WCAG Contrast Suite: **20/20 PASS** (`docs/refactor/evidence/warm-ivory/verification-results.json`)
  - Hero H1 `#252824` on `#F4EFE6`: **13.03:1**
  - Hero Subtitle `#555C54` on `#F4EFE6`: **6.02:1**
  - Hero Primary CTA `#FFFFFF` on `#047857`: **5.48:1**
  - Hero Secondary Link `#065F46` on `#F4EFE6`: **6.71:1**
  - Area Badge `#065F46` on `#E6F3EB`: **6.73:1**
  - Search Input `#252824` on `#F1EEE8`: **12.88:1**
  - Product Card Title / Meta on `#FFFFFF`: **14.92:1** / **6.90:1**
  - Input Control Border `#797F75` on `#FFFFFF`: **4.11:1**
  - Disabled Control `#62685F` on `#EBE9E3`: **4.72:1**
  - Error Alert `#942F28` on `#FCEBE7`: **6.74:1**
  - Pending Status Badge `#704800` on `#FFF1CF`: **7.16:1**
- Typography System V1 Suite: **20/20 PASS** (`CLS = 0.0014`, 6 same-origin `.woff2` files, 0 `Inter`)
- Signature Flow Brand Suite: **10/10 PASS**
- Mercur Review Fixes & Sliding Underline Suite: **11/11 PASS**

## Evidence Artifacts (`docs/refactor/evidence/warm-ivory/`)
- `before-desktop-1440.png` / `after-desktop-1440.png`
- `before-desktop-1280.png` / `after-desktop-1280.png`
- `before-mobile-390.png` / `after-mobile-390.png`
- `after-desktop-1440-dark.png`
- `after-pdp-1440.png`
- `after-checkout-1440.png`
- `after-seller-orders-1440.png`
- `after-admin-orders-1440.png`
- `after-focus-error-login-1280.png`
- `verification-results.json`
