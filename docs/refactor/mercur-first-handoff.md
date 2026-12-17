# CoVie Mercur-First UI Refactor — Handoff & Provenance Record

- **Branch:** `refactor/mercur-first-ui` (branched cleanly from safe checkpoint `main@a0d8a27e`; **not pushed, merged, or deployed** awaiting visual owner acceptance).
- **Primary Donor Repository:** `https://github.com/mercurjs/mercur.git` @ `fd2167a1a731ec1aadbbb39d68b760add6eda004` (`MIT`).
  - Reused directly from `apps/storefront/`: `Funnel Display` `.woff2` fonts (`latin` + `latin-ext` Vietnamese range `U+1E00-1EFF`), `colors.css` monochrome RGB palette (`#FFFFFF`, `#F7F7F7`, `#EEEEEE`, `#090909`), typography scale, two-tier `Header` + `CategoryNavbar` + hover mega-menu, 50/50 `Hero` split with dual invert-on-hover CTA tiles, `ProductCard` with hover slide-up jet-black CTA bar, square-to-circle morphing `CategoryCard`, `#090909` `BannerSection`, `ShopByStyleSection`, 3-column bordered architectural `Footer`, 50/50 `ProductDetailsPage`, and `ProductListing` + `ProductSidebar`.
  - Reused directly from `packages/vendor/`, `packages/admin/`, and `packages/dashboard-shared/`: Medusa UI Zinc subtle canvas (`#FAFAFA` / `#141416`), `220px` -> `52px` collapsible icon rail (`--ease-sidebar: cubic-bezier(0.2, 0, 0, 1)`), dashed dividers, `⌘K` searchbar trigger, elevated white active pill (`--ui-shadow-card-rest`), persistent `52px` topbar with breadcrumbs, and `max-w-[1600px]` gutter.
- **Supplemental Donors (preserved without breaking Mercur aesthetic):**
  - `05-kiranism@80255d8` (`MIT`): circular View Transition theme reveal (`::view-transition-new(root)`).
  - `04-orbynadmin@6c2796f` (`MIT`): Admin analytics chart layout & density preset.
- **Transparency on `Mercur.mp4` & Enterprise Demo:**
  - `Mercur.mp4` was not present in the workspace or attachments; no closed Enterprise source was accessed or claimed. Visual fidelity was achieved directly against the MIT-licensed open-source Mercur repository (`fd2167a`).
- **Backend & Data Integrity:**
  - Spring Boot API (`8081`), PostgreSQL/PostGIS (`5433/covie`), isolated CoVie Redis (`6380`, Orvetrio `6379` untouched), MinIO (`9000/9001`), OpenAPI contract, RBAC, and all 66 CoVie routes remain 100% preserved with real API data (zero mock data; `listPublicCategories(parentId?)` wired to real `GET /api/v1/categories?parentId=...`).
- **Verification Summary:**
  - `pnpm web:typecheck` (0 errors), `pnpm web:lint` (0 errors), `pnpm api-client:check` (0 errors)
  - `pnpm web:test` (`175/175` files, `873/873` tests PASS) + `ssr-refresh-redis.test.ts` on Redis `6380` (`12/12` PASS) = **885/885 PASS**
  - `pnpm --filter @covie/web build` (`66/66` App Router routes compiled in `11.8s`)
  - Docker build `covie-web:mercur-verify` (`297 MB` distroless nonroot, container smoke test `HTTP 200` with `mercur-hero`)
  - Live Playwright Chromium visual audit across 25 Public/Buyer/Seller/Admin views (Desktop/Tablet/Mobile, Light/Dark): **0 page errors, 0 horizontal overflow, 0 broken images, Seller collapsed rail = `52px`**.
