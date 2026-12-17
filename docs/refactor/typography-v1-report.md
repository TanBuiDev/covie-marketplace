# CoVie Typography System V1 — Implementation & Verification Report

- **Target App:** `apps/web-mercur` (live on `http://localhost:3001`, API on `http://localhost:8081`)
- **Approved Font Architecture:**
  - **Signature Flow:** Locked brand logo & wordmark SVG assets (`public/brand/covie/*`) — untouched.
  - **Fraunces (variable, normal, 500–600):** Editorial Hero, Banner, and Campaign headings only (`/` Hero H1, `"Mua theo nhu cầu"` campaign card H3s, `/partner` campaign H1).
  - **Plus Jakarta Sans (variable, normal, 400–700):** All functional UI across Public, Buyer, Seller, Admin, and Auth — completely replacing `Inter`.
- **Release Gate:** Local working tree only (branch `refactor/mercur-first-ui`). Not pushed, merged, or deployed prior to owner visual approval.

## Verification Summary
- `pnpm typecheck` (`tsc --noEmit`): **PASS (exit 0)**
- `pnpm lint` (`eslint .`): **PASS (exit 0)**
- `pnpm build` (`next build`, 34/34 routes): **PASS (exit 0)**
- Real-browser Typography V1 Suite (`verify-typography-v1.mjs`): **20/20 PASS**
  - Same-origin `.woff2` delivery: **6 files, 136 KB total**, HTTP `200`, **0 external Google Fonts requests**
  - `document.fonts`: `Plus Jakarta Sans` (`200 800`) + `Fraunces` (`100 900`), **0 `Inter`**
  - Home CLS: **`0.0014`** (`<= 0.1`)
  - Responsive (`320, 390, 768, 1024, 1440, 1920, 2560 px`) & `200%` zoom (`720px`): **0 horizontal overflow**, keyboard focus verified
  - Light & Dark Mode: fonts preserved with **0 additional font downloads**
  - Console/page/hydration errors: **0**
- Signature Flow Brand Regression Suite: **10/10 PASS**
- Mercur Review Fixes & Sliding Underline Suite: **11/11 PASS**

## Evidence Files
Stored in `docs/refactor/evidence/typography-v1/`:
- `before-desktop-1440.png` / `after-desktop-1440.png`
- `before-tablet-768.png` / `after-tablet-768.png`
- `before-mobile-390.png` / `after-mobile-390.png`
- `after-desktop-1440-dark.png`
- `after-pdp-1440.png`
- `after-auth-login-1280.png`
- `after-seller-1440.png`
- `after-admin-1440.png`
- `verification-results.json`
