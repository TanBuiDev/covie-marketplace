# Third-Party Notices — CoVie Admin Console V2

This directory and the ported Admin Console UI components under `apps/web-mercur/src/components/admin-core/` reuse open-source code from the following pinned upstream repositories, preserving all required license notices:

## 1. OrbynAdmin (UI Core & Design Authority)
- **Repository:** `https://github.com/masondevx/orbynadmin.git`
- **Pinned Commit SHA:** `6c2796f7baf7330ca9f4e8260a92af59cb97070d`
- **License:** MIT License
- **Copyright:** Copyright (c) 2026 OrbynAdmin
- **Reused Scope:** Admin Shell (`SidebarProvider`, `Sidebar`, `SidebarInset`, `AppSidebar`, `AppHeader`, `NavUser`), `PageHeader`, `StatCard`, `DataTable`, Recharts chart wrappers (`RevenueAreaChart`, `CategoryBarChart`), scoped design tokens (`orbyn-admin.css`), and shadcn/ui Radix primitives (`button`, `card`, `badge`, `table`, `dialog`, `sheet`, `alert-dialog`, `dropdown-menu`, `select`, `tabs`, `command`, `breadcrumb`, `avatar`, `progress`, `switch`, `checkbox`, `tooltip`, `collapsible`, `input`, `textarea`, `label`, `separator`, `skeleton`, `kbd`).

## 2. Mercur (Marketplace Business Reference & Seller Core in Phase 02+)
- **Repository:** `https://github.com/mercurjs/mercur.git`
- **Pinned Commit SHA:** `fd2167a1a731ec1aadbbb39d68b760add6eda004`
- **License:** MIT License
- **Copyright:** Copyright (c) 2025 Rigby
- **Role in Admin Console:** Marketplace admin domain taxonomy, workflow patterns, and seller-approval/commission/payout UX structure (implemented strictly on OrbynAdmin Core primitives).

## 3. Kiranism — next-shadcn-dashboard-starter (Technical Reference)
- **Repository:** `https://github.com/Kiranism/next-shadcn-dashboard-starter.git`
- **Pinned Commit SHA:** `80255d8ef9dc2120ebfb5ab652342de257a4e979`
- **License:** MIT License
- **Copyright:** Copyright (c) 2023 Kiranism
- **Role in Admin Console:** Next.js App Router + TanStack Table + feature-folder technical patterns (no Clerk auth, no second UI shell).

## 4. GoCart (Commerce Helper Reference)
- **Repository:** `https://github.com/GreatStackDev/gocart.git`
- **Pinned Commit SHA:** `8366667a730c700a63b020f3e8c493cac449bbe1`
- **License:** MIT License
- **Copyright:** Copyright (c) 2025 GreatStackDev
- **Role in Admin Console:** Commerce helper patterns (coupon/store-approval workflow reference).

## 5. Nimara E-Commerce (Next.js Commerce Reference)
- **Repository:** `https://github.com/mirumee/nimara-ecommerce.git`
- **Pinned Commit SHA:** `deddf882baa4556959773aeb8f370e1c590d5d79`
- **License:** BSD 3-Clause License
- **Copyright:** Copyright 2024, Mirumee Labs
- **Role:** Reference for Next.js App Router commerce flows and checkout UX (not an Admin UI Core).

---

### MIT License Text (applies to OrbynAdmin, Mercur, Kiranism, GoCart)

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
