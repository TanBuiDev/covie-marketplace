'use client';

import { NotificationSlot } from '@/components/enterprise/NotificationHost';

/**
 * Ported (L1) from Mercur packages/vendor/src/components/layout/shell/shell.tsx
 * (MIT, commit fd2167a1a731ec1aadbbb39d68b760add6eda004).
 *
 * Preserves Mercur Vendor's exact full-viewport two-pane flex shell:
 * - Desktop rail: `w-[220px]` collapsing cleanly to `w-[52px]` with `--ms-ease-sidebar`
 * - Mobile slide-over: Radix Dialog drawer (`max-w-[304px]`)
 * - Topbar: `SidebarLeft` toggle + `TriangleRightMini` breadcrumbs + store badge + Storefront link + theme toggle
 * - Main content gutter: `max-w-[1600px] p-3`
 */

import * as React from 'react';
import Link from 'next/link';
import {InboxBell} from '@/components/pwa/inbox'
import { ChatIndicator } from '@/components/chat/chat-links';
import { usePathname } from 'next/navigation';
import {
  ArrowUpRightOnBox,
  Moon,
  SidebarLeft,
  Sun,
  TriangleRightMini,
  XMark,
} from '@medusajs/icons';
import { Dialog as RadixDialog } from 'radix-ui';
import { cn } from '@/lib/utils';
import { formatMerchantRoleVi, formatMerchantStatusVi } from '@/lib/order-status';
import { useSeller } from './seller-context';
import { useSellerSidebar } from './sidebar-provider';
import { SELLER_SEGMENT_LABELS } from './nav-config';
import { MercurBadge } from './page-layouts';

function SellerBreadcrumbs() {
  const pathname = usePathname() || '/seller';
  const segments = pathname.split('/').filter(Boolean);

  const crumbs = segments.map((seg, idx) => {
    const href = `/${segments.slice(0, idx + 1).join('/')}`;
    const label =
      SELLER_SEGMENT_LABELS[seg] ??
      (seg.length > 16 ? `${seg.slice(0, 8)}…` : seg.replace(/-/g, ' '));
    return { href, label };
  });

  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex select-none items-center text-[13px] font-medium leading-5 text-[var(--ms-fg-muted)]">
        {crumbs.map((crumb, index) => {
          const isLast = index === crumbs.length - 1;
          const isSingle = crumbs.length === 1;
          return (
            <li key={crumb.href} className="flex items-center">
              {!isLast ? (
                <Link
                  href={crumb.href}
                  className="transition-colors hover:text-[var(--ms-fg-subtle)]"
                >
                  {crumb.label}
                </Link>
              ) : (
                <div>
                  {!isSingle && <span className="block sm:hidden">…</span>}
                  <span
                    className={cn(
                      'text-[var(--ms-fg-base)]',
                      !isSingle && 'hidden sm:block'
                    )}
                  >
                    {crumb.label}
                  </span>
                </div>
              )}
              {!isLast && (
                <span className="mx-1.5 text-[var(--ms-fg-muted)]" aria-hidden="true">
                  <TriangleRightMini />
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function ToggleSidebarButton() {
  const { toggle, state } = useSellerSidebar();

  return (
    <div>
      <button
        type="button"
        onClick={() => toggle('desktop')}
        aria-expanded={state === 'expanded'}
        aria-label={state === 'expanded' ? 'Thu gọn thanh bên' : 'Mở rộng thanh bên'}
        data-testid="seller-sidebar-desktop-toggle"
        className="hidden size-7 items-center justify-center rounded-md text-[var(--ms-fg-muted)] transition-colors hover:bg-[var(--ms-bg-subtle-hover)] hover:text-[var(--ms-fg-base)] lg:flex"
      >
        <SidebarLeft />
      </button>
      <button
        type="button"
        onClick={() => toggle('mobile')}
        aria-label="Mở menu điều hướng"
        data-testid="seller-sidebar-mobile-toggle"
        className="flex size-8 items-center justify-center rounded-md text-[var(--ms-fg-muted)] transition-colors hover:bg-[var(--ms-bg-subtle-hover)] hover:text-[var(--ms-fg-base)] lg:hidden"
      >
        <SidebarLeft />
      </button>
    </div>
  );
}

function SellerTopbar() {
  const { activeMerchant, isDark, toggleTheme } = useSeller();
  const roleLabel = formatMerchantRoleVi(activeMerchant.currentUserRole);
  const statusInfo = formatMerchantStatusVi(activeMerchant.status);

  return (
    <header
      data-slot="mercur-seller-topbar"
      data-covie-toast-header=""
      className="flex h-[56px] w-full shrink-0 items-center justify-between gap-3 border-b border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] px-4"
    >
      <div className="flex min-w-0 items-center gap-x-1.5">
        <ToggleSidebarButton />
        <SellerBreadcrumbs />
      </div>

      <div className="flex shrink-0 items-center gap-x-2">
        <span className="hidden items-center gap-1.5 md:inline-flex" data-testid="seller-active-merchant-pill">
          <MercurBadge tone="green">{roleLabel}</MercurBadge>
          {activeMerchant.status && (
            <MercurBadge tone={statusInfo.mercurTone}>{statusInfo.label}</MercurBadge>
          )}
        </span>

        <Link
          href={`/merchants/${activeMerchant.id}`}
          data-testid="seller-view-public-shop"
          className="hidden h-8 items-center gap-1.5 rounded-md border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] px-3 text-[13px] font-medium text-[var(--ms-fg-subtle)] transition-colors hover:bg-[var(--ms-bg-base-hover)] hover:text-[var(--ms-fg-base)] sm:inline-flex"
        >
          <span>Xem gian hàng</span>
          <ArrowUpRightOnBox className="size-3.5" aria-hidden="true" />
        </Link>

        <Link
          href="/"
          data-testid="seller-back-to-storefront"
          className="inline-flex h-8 items-center gap-1 rounded-md px-2.5 text-[13px] font-medium text-[var(--ms-fg-subtle)] transition-colors hover:bg-[var(--ms-bg-subtle-hover)] hover:text-[var(--ms-fg-base)]"
        >
          <span className="hidden sm:inline">Về chợ CoVie</span>
          <span className="sm:hidden">Chợ</span>
        </Link>

        <InboxBell seller/>
        <ChatIndicator key={activeMerchant.id} merchant={activeMerchant.id} />
        <button
          type="button"
          onClick={toggleTheme}
          data-testid="seller-theme-toggle"
          aria-label={isDark ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
          className="flex size-8 items-center justify-center rounded-md text-[var(--ms-fg-subtle)] transition-colors hover:bg-[var(--ms-bg-subtle-hover)] hover:text-[var(--ms-fg-base)]"
        >
          {isDark ? <Sun className="size-4" /> : <Moon className="size-4" />}
        </button>
      </div>
    </header>
  );
}

function DesktopSidebarContainer({
  children,
  rail = true,
}: {
  children: React.ReactNode;
  rail?: boolean;
}) {
  const { state } = useSellerSidebar();

  return (
    <div
      data-state={state}
      data-testid="mercur-seller-desktop-sidebar"
      className={cn(
        'group/sidebar ms-sidebar-transition hidden h-svh w-[220px] shrink-0 overflow-x-hidden border-r border-[var(--ms-border-base)] bg-[var(--ms-bg-subtle)] lg:flex',
        rail
          ? 'data-[state=collapsed]:w-[52px]'
          : 'data-[state=collapsed]:w-0 data-[state=collapsed]:border-r-0'
      )}
    >
      {rail ? children : <div className="flex w-[220px] shrink-0">{children}</div>}
    </div>
  );
}

function MobileSidebarContainer({ children }: { children: React.ReactNode }) {
  const { mobile, setMobile } = useSellerSidebar();

  return (
    <RadixDialog.Root open={mobile} onOpenChange={setMobile}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay
          data-mercur-seller-portal=""
          className="fixed inset-0 z-[55] bg-[var(--ms-bg-overlay)] backdrop-blur-[2px]"
        />
        <RadixDialog.Content
          data-mercur-seller-portal=""
          data-testid="mercur-seller-mobile-drawer"
          className="ms-modal ms-surface-subtle fixed inset-y-2 left-2 z-[60] flex w-[calc(100vw-1rem)] max-w-[304px] flex-col overflow-hidden rounded-xl border border-[var(--ms-border-base)] bg-[var(--ms-bg-subtle)]"
        >
          <div className="flex items-center justify-between border-b border-[var(--ms-border-base)] px-3 py-2.5">
            <RadixDialog.Title className="text-[13px] font-semibold text-[var(--ms-fg-base)]">
              Điều hướng Kênh người bán
            </RadixDialog.Title>
            <RadixDialog.Description className="sr-only">
              Danh mục quản trị cửa hàng CoVie Seller Center
            </RadixDialog.Description>
            <RadixDialog.Close asChild>
              <button
                type="button"
                aria-label="Đóng menu điều hướng"
                className="flex size-7 items-center justify-center rounded-md text-[var(--ms-fg-subtle)] hover:bg-[var(--ms-bg-subtle-hover)] hover:text-[var(--ms-fg-base)]"
              >
                <XMark />
              </button>
            </RadixDialog.Close>
          </div>
          <NotificationSlot className="shrink-0 px-3"/>
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{children}</div>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}

export function MercurSellerShell({
  sidebar,
  rail = true,
  children,
}: {
  sidebar: React.ReactNode;
  rail?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname() || '/seller';
  const {
    activeMerchant,
    canReach,
    invalidScopeNotice,
    dismissInvalidScopeNotice,
    isDark,
  } = useSeller();

  const routeAllowed = canReach(pathname);

  return (
    <div
      data-mercur-seller=""
      data-seller-theme={isDark ? 'dark' : 'light'}
      data-testid="mercur-seller-shell"
      className="relative flex h-svh w-full flex-col items-start overflow-hidden lg:flex-row"
    >
      <MobileSidebarContainer>{sidebar}</MobileSidebarContainer>
      <DesktopSidebarContainer rail={rail}>{sidebar}</DesktopSidebarContainer>

      <div className="flex h-svh min-w-0 flex-1 flex-col overflow-hidden bg-[var(--ms-bg-subtle)]">
        <SellerTopbar />

        <main
          id="main-content"
          className="flex min-w-0 flex-1 flex-col items-center overflow-y-auto"
        >
          <div className="flex w-full max-w-[1600px] flex-col gap-y-4 px-3 py-4 sm:px-5 sm:py-5 lg:px-6 lg:py-6">
            {invalidScopeNotice && (
              <div
                role="alert"
                data-testid="seller-invalid-scope-notice"
                className="flex items-center justify-between gap-3 rounded-lg border border-[var(--ms-tag-orange-border)] bg-[var(--ms-tag-orange-bg)] px-3.5 py-2.5 text-[13px] text-[var(--ms-tag-orange-text)]"
              >
                <span>{invalidScopeNotice}</span>
                <button
                  type="button"
                  onClick={dismissInvalidScopeNotice}
                  className="shrink-0 rounded px-2 py-0.5 text-[12px] font-semibold underline hover:opacity-80"
                >
                  Đóng
                </button>
              </div>
            )}

            {routeAllowed ? (
              children
            ) : (
              <div
                data-testid="seller-route-forbidden"
                className="ms-card mx-auto my-10 max-w-lg p-6 text-center"
              >
                <h1 className="text-[16px] font-semibold text-[var(--ms-fg-base)]">
                  Không đủ quyền truy cập mục này
                </h1>
                <p className="mt-2 text-[13px] text-[var(--ms-fg-subtle)]">
                  Vai trò hiện tại (<strong>{formatMerchantRoleVi(activeMerchant.currentUserRole)}</strong>) tại
                  cửa hàng <strong>{activeMerchant.name}</strong> không được phép mở đường dẫn{' '}
                  <span className="font-mono text-xs">{pathname}</span>.
                </p>
                <Link
                  href="/seller"
                  className="mt-4 inline-flex h-8 items-center rounded-md bg-[var(--ms-brand)] px-3.5 text-[13px] font-medium text-white hover:bg-[var(--ms-brand-hover)]"
                >
                  Quay về tổng quan
                </Link>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
