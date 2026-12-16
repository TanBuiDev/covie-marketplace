# CoVie Design System 2.0 — Dependency & Architecture Decisions

## 1. Core Stack Preserved (Authoritative CoVie Baseline)
- **Framework & Runtime:** Next.js `16.4.1` (App Router), React `19.2.0`, TypeScript `5.9.2`, pnpm workspace.
- **Data & Forms:** `@tanstack/react-query ^5.102.2`, `react-hook-form ^7.86.0`, `zod ^4.6.7`, `@covie/api-client` (OpenAPI-generated).
- **Icons:** `@phosphor-icons/react ^2.1.10` (unified icon family; zero Unicode emoji in UI per `.agents/rules/ui-rules.md`; Lucide/Tabler/Medusa icons from donors mapped to Phosphor).
- **Styling Pipeline:** Native CSS Custom Properties + CSS Modules (`globals.css` + `design-tokens.css` + scoped `*.module.css`). We deliberately do **NOT** install Tailwind v3 or v4 alongside CoVie's existing CSS Modules system, preventing dual-engine conflicts, CSS reset breakage, and unnecessary bundle growth (per Master Plan Section 5).
- **Primitives Engine:** CoVie's unified accessible CSS Module primitives (`apps/web/components/ui/*`), enhanced with Kiranism/Mercur/OrbynAdmin/Nimara interaction patterns (overlay-spinner `Button`, focus-trapped `Modal`/`Drawer`, `PageContainer`, `TwoColumnPage`, `DisplayId`, `CommandPalette`, `DataTable`, `ThemeProvider`). No dual Radix + Base UI engines.

## 2. Minimal Runtime Dependencies Added
| Package | Version | Purpose | Justification & Donor Origin |
|---|---|---|---|
| `recharts` | `^3.x` | Admin & Seller data visualization (Area/Bar charts) | Sole chart library recommended by Master Plan §5; ported directly from OrbynAdmin (`04-orbynadmin`), lazy-loaded in Admin/Seller analytics chunks only (never loaded on Public/Buyer storefront). |
| `@tanstack/react-table` | `^8.x` | Unified `DataTable` core for Seller & Admin | Matches Mercur (`01-mercur`) & OrbynAdmin (`04-orbynadmin`) v8 API; supports manual server-side pagination/sorting/filtering, URL state sync, and column visibility without client-side full-table fetching. |

## 3. Explicitly Excluded Donor Dependencies
- **Excluded Auth/Billing/Backends:** Clerk, NextAuth, Stripe, Prisma, Medusa SDK, Saleor GraphQL, React Router, Redux Toolkit, AI SDK, Sentry/telemetry, `copy-to-clipboard` (replaced with native `navigator.clipboard`), `react-hot-toast`/`sonner` (CoVie already has `ToastProvider`), `next-themes` (implemented natively via zero-FOUC SSR inline script + `ThemeProvider` + View Transitions circular reveal ported from Kiranism).
- **Excluded Assets:** All donor demo images, brand logos, fonts, mock datasets (`src/data/index.ts`, `dummyStoreData`, etc.), and upstream CI/scripts/instructions.

## 4. License & Attribution Disposition
- Original MIT (`01-mercur`, `02-gocart`, `04-orbynadmin`, `05-kiranism`) and BSD-3-Clause (`03-nimara`) license files are retained in quarantined staging (`E:/WebApp/CoVie-refactor-inputs`) and summarized in `docs/refactor/THIRD-PARTY-NOTICES.md`.
- Zero donor branding, logos, author names, preset names, or external feedback/telemetry URLs are exposed in CoVie UI.
