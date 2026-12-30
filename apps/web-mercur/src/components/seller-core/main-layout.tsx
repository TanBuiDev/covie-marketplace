'use client';

import { NotificationSlot } from '@/components/enterprise/NotificationHost';

/**
 * Ported (L1) from Mercur:
 * - packages/vendor/src/components/layout/main-layout/main-layout.tsx
 * - packages/vendor/src/components/layout/user-menu/user-menu.tsx
 * (MIT, commit fd2167a1a731ec1aadbbb39d68b760add6eda004)
 *
 * Includes:
 * - Real Mercur MainSidebar composition (Header merchant switcher, dashed dividers,
 *   Searchbar + accent-insensitive Ctrl/Cmd+K command dialog, permission-filtered
 *   collapsible SidebarGroups, UtilitySection + UserMenu + Keyboard shortcuts modal)
 * - CoVie Signature Flow BrandLogo + isolated `covie_seller_theme`
 */

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowUpRightOnBox,
  CheckMini,
  CircleHalfSolid,
  EllipsisHorizontal,
  Keyboard,
  MagnifyingGlass,
  MinusMini,
  OpenRectArrowOut,
  Plus,
  User as UserIcon,
  XMark,
} from '@medusajs/icons';
import {
  Collapsible as RadixCollapsible,
  Dialog as RadixDialog,
  DropdownMenu as RadixDropdown,
  Tooltip as RadixTooltip,
} from 'radix-ui';
import { cn } from '@/lib/utils';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { formatMerchantRoleVi } from '@/lib/order-status';
import { useSeller } from './seller-context';
import {
  SellerSidebarProvider,
  SIDEBAR_MENU_CONTENT,
  SIDEBAR_RAIL_FADE,
  useSellerSidebar,
} from './sidebar-provider';
import { MercurSellerShell } from './shell';
import { SellerNavItem } from './nav-item';
import {
  normalizeVietnamese,
  SELLER_NAV_GROUPS,
  SELLER_PRIMARY_ITEMS,
  SELLER_SETTINGS_ITEM,
  type SellerNavGroupConfig,
  type SellerNavItemConfig,
} from './nav-config';

const SELLER_SHORTCUTS = [
  { label: 'Mở tìm nhanh điều hướng', keys: ['Ctrl', 'K'] },
  { label: 'Mở bảng phím tắt', keys: ['Shift', '?'] },
  { label: 'Đi tới Tổng quan', keys: ['G', 'H'] },
  { label: 'Đi tới Đơn hàng', keys: ['G', 'O'] },
  { label: 'Đi tới Sản phẩm & Dịch vụ', keys: ['G', 'P'] },
  { label: 'Đi tới Tồn kho', keys: ['G', 'I'] },
  { label: 'Đi tới Nhu cầu & Báo giá', keys: ['G', 'N'] },
  { label: 'Đi tới Khiếu nại', keys: ['G', 'S'] },
];

function getInitials(name?: string, fallback = 'S') {
  const clean = (name || '').trim();
  if (!clean) return fallback;
  const parts = clean.split(/\s+/);
  if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  return clean.slice(0, 2).toUpperCase();
}

function MerchantSwitcherHeader() {
  const { activeMerchant, merchants, selectMerchant, isDark } = useSeller();
  const { state } = useSellerSidebar();
  const initials = getInitials(activeMerchant.name, 'C');

  return (
    <div className="w-full p-3">
      <div className="mb-2.5 flex items-center justify-between gap-2 px-0.5">
        <Link
          href="/seller"
          aria-label="CoVie Kênh người bán"
          className="flex shrink-0 items-center"
        >
          {state === 'collapsed' ? (
            <BrandLogo
              variant="symbol"
              height={24}
              theme={isDark ? 'dark' : 'light'}
              decorative
              priority
            />
          ) : (
            <BrandLogo
              variant="full"
              height={26}
              theme={isDark ? 'dark' : 'light'}
              decorative
              priority
            />
          )}
        </Link>
        <span
          className={cn(
            'shrink-0 whitespace-nowrap rounded-full bg-[var(--ms-tag-green-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ms-tag-green-text)]',
            SIDEBAR_RAIL_FADE
          )}
        >
          Kênh bán
        </span>
      </div>

      <RadixDropdown.Root>
        <RadixDropdown.Trigger
          data-testid="seller-merchant-switcher"
          className={cn(
            'grid w-full grid-cols-[24px_1fr_15px] items-center gap-x-2.5 rounded-md bg-[var(--ms-bg-subtle)] p-1 pr-2 text-left transition-colors outline-none',
            'hover:bg-[var(--ms-bg-subtle-hover)] data-[state=open]:bg-[var(--ms-bg-subtle-hover)]'
          )}
        >
          <span className="flex size-6 shrink-0 items-center justify-center rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-base)] text-[11px] font-semibold text-[var(--ms-fg-base)]">
            {initials.slice(0, 1)}
          </span>
          <span
            className={cn(
              'truncate whitespace-nowrap text-[13px] font-medium leading-5 text-[var(--ms-fg-base)]',
              SIDEBAR_RAIL_FADE
            )}
          >
            {activeMerchant.name}
          </span>
          <EllipsisHorizontal className={cn('text-[var(--ms-fg-muted)]', SIDEBAR_RAIL_FADE)} />
        </RadixDropdown.Trigger>

        <RadixDropdown.Portal>
          <RadixDropdown.Content
            side={state === 'collapsed' ? 'right' : 'bottom'}
            align="start"
            sideOffset={6}
            collisionPadding={8}
            data-mercur-seller-portal=""
            data-testid="seller-merchant-switcher-menu"
            className={cn(
              'ms-flyout z-[50] rounded-lg border border-[var(--ms-border-base)] p-1.5',
              SIDEBAR_MENU_CONTENT
            )}
          >
            <div className="flex items-center gap-x-2.5 px-2.5 py-2">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-[var(--ms-border-strong)] bg-[var(--ms-bg-subtle)] text-[12px] font-semibold text-[var(--ms-fg-base)]">
                {initials}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold text-[var(--ms-fg-base)]">
                  {activeMerchant.name}
                </p>
                <p className="text-[12px] text-[var(--ms-fg-subtle)]">
                  Vai trò: {formatMerchantRoleVi(activeMerchant.currentUserRole)}
                </p>
              </div>
            </div>

            <RadixDropdown.Separator className="my-1 h-px bg-[var(--ms-border-base)]" />

            <RadixDropdown.Label className="px-2 py-1 text-[11px] font-medium text-[var(--ms-fg-muted)]">
              Cửa hàng được phân quyền ({merchants.length})
            </RadixDropdown.Label>

            {merchants.map((m) => {
              const selected = m.id === activeMerchant.id;
              return (
                <RadixDropdown.Item
                  key={m.id}
                  data-testid={`seller-switch-merchant-${m.id}`}
                  onSelect={() => selectMerchant(m.id)}
                  className="flex cursor-pointer items-center gap-x-2 rounded-md px-2 py-1.5 text-[13px] text-[var(--ms-fg-base)] outline-none hover:bg-[var(--ms-bg-base-hover)] focus:bg-[var(--ms-bg-base-hover)]"
                >
                  <span className="flex size-5 shrink-0 items-center justify-center rounded border border-[var(--ms-border-strong)] bg-[var(--ms-bg-subtle)] text-[10px] font-semibold">
                    {m.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-medium">{m.name}</span>
                  {selected && <CheckMini className="size-4 shrink-0 text-[var(--ms-brand)]" />}
                </RadixDropdown.Item>
              );
            })}

            <RadixDropdown.Separator className="my-1 h-px bg-[var(--ms-border-base)]" />

            <RadixDropdown.Item asChild>
              <Link
                href="/partner"
                className="flex items-center gap-x-2 rounded-md px-2 py-1.5 text-[13px] font-medium text-[var(--ms-fg-subtle)] outline-none hover:bg-[var(--ms-bg-base-hover)] hover:text-[var(--ms-fg-base)]"
              >
                <Plus className="size-4" />
                <span>Mở thêm cửa hàng</span>
              </Link>
            </RadixDropdown.Item>
          </RadixDropdown.Content>
        </RadixDropdown.Portal>
      </RadixDropdown.Root>
    </div>
  );
}

function SidebarSearchbar({ onOpen }: { onOpen: () => void }) {
  return (
    <div className="px-3">
      <button
        type="button"
        onClick={onOpen}
        data-testid="seller-search-trigger"
        className={cn(
          'flex w-full items-center gap-x-2.5 rounded-md bg-[var(--ms-bg-subtle)] px-2 py-1.5 text-[var(--ms-fg-subtle)] transition-[padding,background-color] duration-200 outline-none',
          'hover:bg-[var(--ms-bg-subtle-hover)] hover:text-[var(--ms-fg-base)]',
          'group-data-[state=collapsed]/sidebar:px-1.5'
        )}
      >
        <MagnifyingGlass className="size-[15px] shrink-0" />
        <span
          className={cn(
            'flex-1 whitespace-nowrap text-left text-[13px] font-medium leading-5',
            SIDEBAR_RAIL_FADE
          )}
        >
          Tìm nhanh...
        </span>
        <kbd
          className={cn(
            'rounded border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] px-1 text-[11px] font-medium text-[var(--ms-fg-muted)]',
            SIDEBAR_RAIL_FADE
          )}
        >
          Ctrl K
        </kbd>
      </button>
    </div>
  );
}

function SidebarGroupSection({
  group,
  items,
}: {
  group: SellerNavGroupConfig;
  items: SellerNavItemConfig[];
}) {
  if (items.length === 0) return null;

  return (
    <RadixCollapsible.Root defaultOpen className="py-2.5" data-testid={`seller-sidebar-group-${group.id}`}>
      <div className="px-3">
        <div
          className={cn(
            'flex h-7 items-center justify-between overflow-hidden whitespace-nowrap px-2 text-[var(--ms-fg-muted)]',
            SIDEBAR_RAIL_FADE
          )}
        >
          <span className="text-[12px] font-semibold tracking-[0.01em] leading-4">{group.label}</span>
          <RadixCollapsible.Trigger asChild>
            <button
              type="button"
              aria-label={`Thu gọn nhóm ${group.label}`}
              className="flex size-5 items-center justify-center rounded hover:bg-[var(--ms-bg-subtle-hover)]"
            >
              <MinusMini />
            </button>
          </RadixCollapsible.Trigger>
        </div>
      </div>
      <RadixCollapsible.Content>
        <nav className="flex flex-col gap-y-0.5 pt-0.5">
          {items.map((route) => (
            <SellerNavItem key={route.to} icon={route.icon} label={route.label} to={route.to} />
          ))}
        </nav>
      </RadixCollapsible.Content>
    </RadixCollapsible.Root>
  );
}

function SellerUserMenu({ onOpenShortcuts }: { onOpenShortcuts: () => void }) {
  const { user, activeMerchant, isDark, toggleTheme, logout } = useSeller();
  const { state } = useSellerSidebar();
  const displayName = user.displayName || user.email || 'Đối tác CoVie';
  const initials = getInitials(user.displayName || user.email, 'U');

  return (
    <div className="p-3">
      <RadixDropdown.Root>
        <RadixDropdown.Trigger
          data-testid="seller-user-menu-trigger"
          className={cn(
            'grid w-full grid-cols-[24px_1fr_15px] items-center gap-x-2.5 rounded-md bg-[var(--ms-bg-subtle)] p-1 pr-2 text-left transition-colors outline-none',
            'hover:bg-[var(--ms-bg-subtle-hover)] data-[state=open]:bg-[var(--ms-bg-subtle-hover)]'
          )}
        >
          <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[var(--ms-tag-green-bg)] text-[11px] font-semibold text-[var(--ms-tag-green-text)]">
            {initials.slice(0, 1)}
          </span>
          <span
            className={cn(
              'truncate whitespace-nowrap text-[13px] font-medium text-[var(--ms-fg-base)]',
              SIDEBAR_RAIL_FADE
            )}
          >
            {displayName}
          </span>
          <EllipsisHorizontal className={cn('text-[var(--ms-fg-muted)]', SIDEBAR_RAIL_FADE)} />
        </RadixDropdown.Trigger>

        <RadixDropdown.Portal>
          <RadixDropdown.Content
            side={state === 'collapsed' ? 'right' : 'top'}
            align="start"
            sideOffset={6}
            collisionPadding={8}
            data-mercur-seller-portal=""
            data-testid="seller-user-menu-content"
            className={cn(
              'ms-flyout z-[50] rounded-lg border border-[var(--ms-border-base)] p-1.5',
              SIDEBAR_MENU_CONTENT
            )}
          >
            <div className="flex items-center gap-x-2.5 px-2 py-1.5">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[var(--ms-tag-green-bg)] text-[11px] font-semibold text-[var(--ms-tag-green-text)]">
                {initials}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-medium text-[var(--ms-fg-base)]">
                  {displayName}
                </p>
                <p className="truncate text-[11px] text-[var(--ms-fg-subtle)]">{user.email}</p>
              </div>
            </div>

            <RadixDropdown.Separator className="my-1 h-px bg-[var(--ms-border-base)]" />

            <RadixDropdown.Item asChild>
              <Link
                href="/account"
                className="flex items-center gap-x-2 rounded-md px-2 py-1.5 text-[13px] text-[var(--ms-fg-base)] outline-none hover:bg-[var(--ms-bg-base-hover)]"
              >
                <UserIcon className="size-4 text-[var(--ms-fg-subtle)]" />
                <span>Hồ sơ tài khoản</span>
              </Link>
            </RadixDropdown.Item>
            <RadixDropdown.Item asChild>
              <Link
                href={`/merchants/${activeMerchant.id}`}
                className="flex items-center gap-x-2 rounded-md px-2 py-1.5 text-[13px] text-[var(--ms-fg-base)] outline-none hover:bg-[var(--ms-bg-base-hover)]"
              >
                <ArrowUpRightOnBox className="size-4 text-[var(--ms-fg-subtle)]" />
                <span>Trang gian hàng công khai</span>
              </Link>
            </RadixDropdown.Item>

            <RadixDropdown.Separator className="my-1 h-px bg-[var(--ms-border-base)]" />

            <RadixDropdown.Item
              onSelect={onOpenShortcuts}
              className="flex cursor-pointer items-center gap-x-2 rounded-md px-2 py-1.5 text-[13px] text-[var(--ms-fg-base)] outline-none hover:bg-[var(--ms-bg-base-hover)]"
            >
              <Keyboard className="size-4 text-[var(--ms-fg-subtle)]" />
              <span>Phím tắt bàn phím</span>
            </RadixDropdown.Item>

            <RadixDropdown.Item
              onSelect={toggleTheme}
              className="flex cursor-pointer items-center gap-x-2 rounded-md px-2 py-1.5 text-[13px] text-[var(--ms-fg-base)] outline-none hover:bg-[var(--ms-bg-base-hover)]"
            >
              <CircleHalfSolid className="size-4 text-[var(--ms-fg-subtle)]" />
              <span>{isDark ? 'Chuyển giao diện sáng' : 'Chuyển giao diện tối'}</span>
            </RadixDropdown.Item>

            <RadixDropdown.Separator className="my-1 h-px bg-[var(--ms-border-base)]" />

            <RadixDropdown.Item
              onSelect={() => void logout()}
              data-testid="seller-logout-button"
              className="flex cursor-pointer items-center gap-x-2 rounded-md px-2 py-1.5 text-[13px] font-medium text-[var(--ms-fg-error)] outline-none hover:bg-[var(--ms-tag-red-bg)]"
            >
              <OpenRectArrowOut className="size-4" />
              <span>Đăng xuất</span>
            </RadixDropdown.Item>
          </RadixDropdown.Content>
        </RadixDropdown.Portal>
      </RadixDropdown.Root>
    </div>
  );
}

function SellerCommandPalette({
  open,
  onOpenChange,
  items,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: SellerNavItemConfig[];
}) {
  const router = useRouter();
  const { toggleTheme, isDark } = useSeller();
  const [query, setQuery] = React.useState('');

  const handleOpenChange = React.useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen) setQuery('');
      onOpenChange(nextOpen);
    },
    [onOpenChange]
  );

  const normalizedQuery = normalizeVietnamese(query);
  const filtered = React.useMemo(() => {
    if (!normalizedQuery) return items;
    return items.filter((item) => {
      const hay = normalizeVietnamese(
        `${item.label} ${item.to} ${(item.keywords || []).join(' ')}`
      );
      return hay.includes(normalizedQuery);
    });
  }, [items, normalizedQuery]);

  const navigateTo = (href: string) => {
    handleOpenChange(false);
    router.push(href);
  };

  return (
    <RadixDialog.Root open={open} onOpenChange={handleOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay
          data-mercur-seller-portal=""
          className="fixed inset-0 z-[55] bg-[var(--ms-bg-overlay)] backdrop-blur-[2px]"
        />
        <RadixDialog.Content
          data-mercur-seller-portal=""
          data-testid="seller-command-dialog"
          className="ms-modal fixed left-1/2 top-[15%] z-[60] flex max-h-[70vh] w-[calc(100vw-2rem)] max-w-[540px] -translate-x-1/2 flex-col overflow-hidden rounded-xl border border-[var(--ms-border-base)]"
        >
          <RadixDialog.Title className="sr-only">Tìm nhanh Kênh người bán</RadixDialog.Title>
          <RadixDialog.Description className="sr-only">
            Tìm kiếm trang và thao tác trong CoVie Seller Center (hỗ trợ không dấu)
          </RadixDialog.Description>
          <div className="flex items-center gap-2 border-b border-[var(--ms-border-base)] px-3.5 py-2.5">
            <MagnifyingGlass className="size-4 shrink-0 text-[var(--ms-fg-muted)]" />
            <input
              type="search"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm trang quản lý (VD: don hang, ton kho, khieu nai)..."
              data-testid="seller-command-input"
              className="w-full bg-transparent text-[14px] text-[var(--ms-fg-base)] placeholder:text-[var(--ms-fg-muted)] focus:outline-none focus:shadow-none"
            />
            <RadixDialog.Close asChild>
              <button
                type="button"
                aria-label="Đóng tìm nhanh"
                className="flex size-6 items-center justify-center rounded text-[var(--ms-fg-muted)] hover:bg-[var(--ms-bg-subtle-hover)]"
              >
                <XMark />
              </button>
            </RadixDialog.Close>
          </div>

          <NotificationSlot className="shrink-0 px-3"/>
          <div className="flex-1 min-h-0 overflow-y-auto p-2">
            {filtered.length === 0 ? (
              <p className="py-8 text-center text-[13px] text-[var(--ms-fg-muted)]">
                Không tìm thấy mục phù hợp với &ldquo;{query}&rdquo;.
              </p>
            ) : (
              <div className="flex flex-col gap-0.5">
                {filtered.map((item) => (
                  <button
                    key={item.to}
                    type="button"
                    onClick={() => navigateTo(item.to)}
                    data-testid={`seller-cmd-item-${item.id}`}
                    className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-[13px] font-medium text-[var(--ms-fg-base)] hover:bg-[var(--ms-bg-base-hover)]"
                  >
                    <span className="flex size-5 items-center justify-center text-[var(--ms-fg-subtle)]">
                      {item.icon}
                    </span>
                    <span className="flex-1 truncate">{item.label}</span>
                    <span className="font-mono text-[11px] text-[var(--ms-fg-muted)]">
                      {item.to}
                    </span>
                  </button>
                ))}
              </div>
            )}

            <div className="mt-2 border-t border-[var(--ms-border-base)] pt-2">
              <button
                type="button"
                onClick={() => {
                  toggleTheme();
                  onOpenChange(false);
                }}
                className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-[13px] font-medium text-[var(--ms-fg-subtle)] hover:bg-[var(--ms-bg-base-hover)] hover:text-[var(--ms-fg-base)]"
              >
                <CircleHalfSolid className="size-4" />
                <span>{isDark ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}</span>
              </button>
              <button
                type="button"
                onClick={() => navigateTo('/')}
                className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-[13px] font-medium text-[var(--ms-fg-subtle)] hover:bg-[var(--ms-bg-base-hover)] hover:text-[var(--ms-fg-base)]"
              >
                <ArrowUpRightOnBox className="size-4" />
                <span>Quay về trang chủ chợ CoVie</span>
              </button>
            </div>
          </div>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}

function SellerShortcutsModal({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay
          data-mercur-seller-portal=""
          className="fixed inset-0 z-[55] bg-[var(--ms-bg-overlay)] backdrop-blur-[2px]"
        />
        <RadixDialog.Content
          data-mercur-seller-portal=""
          data-testid="seller-shortcuts-dialog"
          className="ms-modal fixed left-1/2 top-1/2 z-[60] flex max-h-[70vh] w-[calc(100vw-2rem)] max-w-[440px] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-xl border border-[var(--ms-border-base)]"
        >
          <div className="flex items-center justify-between border-b border-[var(--ms-border-base)] px-5 py-3.5">
            <div>
              <RadixDialog.Title className="text-[15px] font-semibold text-[var(--ms-fg-base)]">
                Phím tắt bàn phím
              </RadixDialog.Title>
              <RadixDialog.Description className="text-[12px] text-[var(--ms-fg-subtle)]">
                Điều hướng nhanh trong Kênh người bán CoVie
              </RadixDialog.Description>
            </div>
            <RadixDialog.Close asChild>
              <button
                type="button"
                aria-label="Đóng hộp thoại phím tắt"
                className="flex size-7 items-center justify-center rounded-md text-[var(--ms-fg-muted)] hover:bg-[var(--ms-bg-subtle-hover)]"
              >
                <XMark />
              </button>
            </RadixDialog.Close>
          </div>
          <NotificationSlot className="shrink-0 px-3"/>
          <div className="divide-y divide-[var(--ms-border-base)] overflow-y-auto">
            {SELLER_SHORTCUTS.map((sc) => (
              <div key={sc.label} className="flex items-center justify-between px-5 py-2.5 text-[13px]">
                <span className="text-[var(--ms-fg-subtle)]">{sc.label}</span>
                <div className="flex items-center gap-1">
                  {sc.keys.map((k) => (
                    <kbd
                      key={k}
                      className="rounded border border-[var(--ms-border-strong)] bg-[var(--ms-bg-subtle)] px-1.5 py-0.5 font-mono text-[11px] font-medium text-[var(--ms-fg-base)]"
                    >
                      {k}
                    </kbd>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}

export function MercurSellerMainLayout({
  defaultDesktopOpen = true,
  children,
}: {
  defaultDesktopOpen?: boolean;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const { canReach } = useSeller();
  const [commandOpen, setCommandOpen] = React.useState(false);
  const [shortcutsOpen, setShortcutsOpen] = React.useState(false);

  const visiblePrimary = React.useMemo(
    () => SELLER_PRIMARY_ITEMS.filter((i) => canReach(i.to)),
    [canReach]
  );
  const visibleGroups = React.useMemo(
    () =>
      SELLER_NAV_GROUPS.map((g) => ({
        ...g,
        items: g.items.filter((i) => canReach(i.to)),
      })).filter((g) => g.items.length > 0),
    [canReach]
  );
  const canSeeSettings = Boolean(SELLER_SETTINGS_ITEM && canReach(SELLER_SETTINGS_ITEM.to));

  const allCommandItems = React.useMemo(
    () => [
      ...visiblePrimary,
      ...visibleGroups.flatMap((g) => g.items),
      ...(canSeeSettings && SELLER_SETTINGS_ITEM ? [SELLER_SETTINGS_ITEM] : []),
    ],
    [visiblePrimary, visibleGroups, canSeeSettings]
  );

  // Global keyboard shortcuts (Ctrl/Cmd+K, Shift+?, and G + letter sequences like Mercur KeybindProvider)
  React.useEffect(() => {
    let awaitingSecondKey = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
        return;
      }

      if (inEditable) return;

      if (e.key === '?' && e.shiftKey) {
        e.preventDefault();
        setShortcutsOpen((prev) => !prev);
        return;
      }

      if (!e.metaKey && !e.ctrlKey && !e.altKey) {
        const lower = e.key.toLowerCase();
        if (awaitingSecondKey) {
          awaitingSecondKey = false;
          if (timer) clearTimeout(timer);
          const map: Record<string, string> = {
            h: '/seller',
            o: '/seller/orders',
            p: '/seller/catalog',
            i: '/seller/inventory',
            n: '/seller/needs',
            s: '/seller/support',
          };
          const dest = map[lower];
          if (dest && canReach(dest)) {
            e.preventDefault();
            router.push(dest);
          }
          return;
        }
        if (lower === 'g') {
          awaitingSecondKey = true;
          timer = setTimeout(() => {
            awaitingSecondKey = false;
          }, 900);
        }
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      if (timer) clearTimeout(timer);
    };
  }, [router, canReach]);

  const sidebarContent = (
    <aside className="flex flex-1 flex-col justify-between overflow-y-auto overflow-x-hidden bg-[var(--ms-bg-subtle)]">
      <div className="flex flex-1 flex-col">
        <div className="sticky top-0 z-10 bg-[var(--ms-bg-subtle)]">
          <MerchantSwitcherHeader />
          <div className="px-3">
            <div className="ms-divider-dashed" />
          </div>
        </div>

        <div className="flex flex-1 flex-col justify-between">
          <div className="flex flex-1 flex-col">
            <nav className="flex flex-col gap-y-0.5 py-2.5">
              <SidebarSearchbar onOpen={() => setCommandOpen(true)} />
              <div className="mt-1.5 flex flex-col gap-y-0.5">
                {visiblePrimary.map((route) => (
                  <SellerNavItem
                    key={route.to}
                    icon={route.icon}
                    label={route.label}
                    to={route.to}
                  />
                ))}
              </div>
            </nav>

            {visibleGroups.map((group) => (
              <React.Fragment key={group.id}>
                <div className="px-3">
                  <div className="ms-divider-dashed" />
                </div>
                <SidebarGroupSection group={group} items={group.items} />
              </React.Fragment>
            ))}
          </div>

          <div className="flex flex-col">
            {canSeeSettings && SELLER_SETTINGS_ITEM && (
              <>
                <div className="px-3">
                  <div className="ms-divider-dashed" />
                </div>
                <div className="py-2">
                  <SellerNavItem
                    icon={SELLER_SETTINGS_ITEM.icon}
                    label={SELLER_SETTINGS_ITEM.label}
                    to={SELLER_SETTINGS_ITEM.to}
                  />
                </div>
              </>
            )}
            <div className="px-3">
              <div className="ms-divider-dashed" />
            </div>
            <SellerUserMenu onOpenShortcuts={() => setShortcutsOpen(true)} />
          </div>
        </div>
      </div>
    </aside>
  );

  return (
    <RadixTooltip.Provider delayDuration={0}>
      <SellerSidebarProvider defaultDesktopOpen={defaultDesktopOpen}>
        <MercurSellerShell sidebar={sidebarContent}>{children}</MercurSellerShell>
        <SellerCommandPalette
          open={commandOpen}
          onOpenChange={setCommandOpen}
          items={allCommandItems}
        />
        <SellerShortcutsModal open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
      </SellerSidebarProvider>
    </RadixTooltip.Provider>
  );
}
