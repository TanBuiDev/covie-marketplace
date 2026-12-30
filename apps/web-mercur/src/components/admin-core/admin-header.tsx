'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  IconBell,
  IconSearch,
  IconLogout,
  IconUserCircle,
  IconSun,
  IconMoon,
  IconExternalLink,
  IconShieldCheck,
  IconBuildingStore,
} from '@tabler/icons-react';

import type { CovieMe } from '@/lib/covie-api';
import {
  ADMIN_SEGMENT_LABELS,
  filterAdminNavGroups,
  hasAnyAdminGroup,
} from './nav-config';
import { Kbd, KbdGroup } from './ui/kbd';
import { SidebarTrigger } from './ui/sidebar';
import { Button } from './ui/button';
import { Avatar, AvatarFallback } from './ui/avatar';
import { Badge } from './ui/badge';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from './ui/breadcrumb';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './ui/dropdown-menu';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from './ui/command';

/** Ported from OrbynAdmin src/components/app-header.tsx (MIT) */
function useAdminBreadcrumbs() {
  const pathname = usePathname() || '/admin';
  const segments = pathname.split('/').filter(Boolean);
  return segments.map((seg, idx) => {
    const href = `/${segments.slice(0, idx + 1).join('/')}`;
    const label =
      ADMIN_SEGMENT_LABELS[seg] ??
      (seg.length > 16 ? `${seg.slice(0, 8)}…` : seg.replace(/-/g, ' '));
    return { href, label };
  });
}

function getInitials(name?: string, email?: string) {
  const src = (name || email || 'AD').trim();
  const parts = src.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return src.slice(0, 2).toUpperCase();
}

export function AdminHeader({
  initialUser,
  adminGroups = ['SYSTEM_ADMIN'],
  openModerationCount = 0,
  isDark,
  onToggleTheme,
  onLogout,
}: {
  initialUser: CovieMe;
  adminGroups?: string[];
  openModerationCount?: number;
  isDark: boolean;
  onToggleTheme: () => void;
  onLogout: () => Promise<void>;
}) {
  const crumbs = useAdminBreadcrumbs();
  const router = useRouter();
  const activeUser = initialUser;
  const visibleGroups = React.useMemo(() => filterAdminNavGroups(adminGroups), [adminGroups]);
  const canSeeModeration = hasAnyAdminGroup(adminGroups, ['SYSTEM_ADMIN', 'MODERATION']);
  const [commandOpen, setCommandOpen] = React.useState(false);

  const go = React.useCallback(
    (url: string) => {
      setCommandOpen(false);
      router.push(url);
    },
    [router]
  );

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setCommandOpen((o) => !o);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  const displayName = activeUser.displayName || 'Quản trị viên';
  const initials = getInitials(activeUser.displayName, activeUser.email);

  return (
    <header
      data-slot="admin-topbar"
      data-covie-toast-header=""
      className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-2 border-b border-border bg-background/85 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/70"
    >
      <SidebarTrigger className="-ml-1" />
      <div className="mr-1 h-5 w-px shrink-0 self-center bg-border" />

      <Breadcrumb className="hidden sm:block">
        <BreadcrumbList>
          {crumbs.map((c, i) => (
            <React.Fragment key={c.href}>
              <BreadcrumbItem>
                {i < crumbs.length - 1 ? (
                  <BreadcrumbLink asChild>
                    <Link href={c.href}>{c.label}</Link>
                  </BreadcrumbLink>
                ) : (
                  <BreadcrumbPage>{c.label}</BreadcrumbPage>
                )}
              </BreadcrumbItem>
              {i < crumbs.length - 1 && <BreadcrumbSeparator />}
            </React.Fragment>
          ))}
        </BreadcrumbList>
      </Breadcrumb>

      <div className="ml-auto flex items-center gap-1.5">
        <Button
          variant="outline"
          data-testid="admin-command-trigger"
          className="hidden h-9 w-56 justify-start gap-2 px-3 text-muted-foreground md:flex"
          onClick={() => setCommandOpen(true)}
        >
          <IconSearch className="size-4" />
          <span className="text-sm">Tìm nhanh...</span>
          <KbdGroup className="ml-auto">
            <Kbd>Ctrl</Kbd>
            <span className="text-[11px] font-medium text-muted-foreground">+</span>
            <Kbd>K</Kbd>
          </KbdGroup>
        </Button>

        <Button
          variant="ghost"
          size="icon"
          className="rounded-full md:hidden"
          onClick={() => setCommandOpen(true)}
          aria-label="Mở tìm kiếm nhanh"
        >
          <IconSearch className="size-5" />
        </Button>

        <Button
          variant="ghost"
          size="sm"
          asChild
          className="hidden gap-1.5 text-muted-foreground hover:text-foreground lg:inline-flex"
        >
          <Link href="/" data-testid="admin-back-to-storefront">
            <IconExternalLink className="size-4" />
            <span>Về chợ CoVie</span>
          </Link>
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="relative rounded-full"
              aria-label="Thông báo vận hành"
            >
              <IconBell className="size-5" />
              {openModerationCount > 0 && (
                <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-destructive ring-2 ring-background" />
              )}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-[calc(100vw-1rem)] sm:w-80">
            <div className="flex items-center justify-between px-2 py-1.5">
              <DropdownMenuLabel className="p-0 text-foreground">
                Cảnh báo vận hành
              </DropdownMenuLabel>
              <Badge variant="secondary">
                {openModerationCount > 0 ? `${openModerationCount} chờ xử lý` : 'Ổn định'}
              </Badge>
            </div>
            <DropdownMenuSeparator />
            {canSeeModeration && (
              <>
                <DropdownMenuItem asChild className="items-start gap-3 py-2.5">
                  <Link href="/admin/moderation">
                    <IconShieldCheck className="mt-0.5 size-4 text-amber-600 dark:text-amber-400" />
                    <div className="grid min-w-0 gap-0.5">
                      <p className="text-sm font-medium">Hàng đợi kiểm duyệt</p>
                      <span className="text-xs text-muted-foreground">
                        {openModerationCount > 0
                          ? `Hiện có ${openModerationCount} hồ sơ đang chờ Quản trị viên xử lý.`
                          : 'Không có hồ sơ tồn đọng cần xử lý ngay.'}
                      </span>
                    </div>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
              </>
            )}
            <DropdownMenuItem asChild className="justify-center text-sm font-medium">
              <Link href="/admin/audit">Xem nhật ký hệ thống</Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <Button
          variant="ghost"
          size="icon"
          data-testid="admin-theme-toggle"
          className="rounded-full"
          onClick={onToggleTheme}
          aria-label={isDark ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
        >
          {isDark ? <IconSun className="size-5" /> : <IconMoon className="size-5" />}
        </Button>

        <div className="mx-1 h-6 w-px shrink-0 self-center bg-border" />

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="h-9 gap-2 px-1.5" data-testid="admin-user-menu">
              <Avatar className="size-7">
                <AvatarFallback className="bg-emerald-600/15 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  {initials}
                </AvatarFallback>
              </Avatar>
              <span className="hidden text-sm font-medium lg:inline">{displayName}</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            <DropdownMenuLabel className="flex items-center gap-2 font-normal">
              <Avatar className="size-8 shrink-0">
                <AvatarFallback className="bg-emerald-600/15 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  {initials}
                </AvatarFallback>
              </Avatar>
              <div className="grid min-w-0">
                <span className="truncate text-sm font-medium text-foreground">{displayName}</span>
                <span className="truncate text-xs text-muted-foreground">{activeUser.email}</span>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem asChild>
                <Link href="/account">
                  <IconUserCircle className="size-4" /> Hồ sơ tài khoản
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/seller">
                  <IconBuildingStore className="size-4" /> Kênh người bán
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/">
                  <IconExternalLink className="size-4" /> Quay về chợ CoVie
                </Link>
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              data-testid="admin-logout-button"
              onSelect={() => void onLogout()}
            >
              <IconLogout className="size-4" /> Đăng xuất
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <CommandDialog open={commandOpen} onOpenChange={setCommandOpen}>
        <CommandInput placeholder="Tìm trang quản trị, tính năng hoặc thao tác..." />
        <CommandList>
          <CommandEmpty>Không tìm thấy mục phù hợp.</CommandEmpty>
          {visibleGroups.map((group) => (
            <CommandGroup key={group.label} heading={group.label}>
              {group.items.flatMap((item) => {
                if (item.items?.length) {
                  return item.items.map((sub) => (
                    <CommandItem
                      key={sub.url}
                      value={`${item.title} ${sub.title} ${(sub.keywords || []).join(' ')}`}
                      onSelect={() => go(sub.url)}
                    >
                      {item.icon && <item.icon className="size-4" />}
                      <span className="min-w-0 flex-1 truncate">{sub.title}</span>
                    </CommandItem>
                  ));
                }
                return (
                  <CommandItem
                    key={item.url ?? item.title}
                    value={`${item.title} ${(item.keywords || []).join(' ')}`}
                    onSelect={() => go(item.url ?? '/admin')}
                  >
                    {item.icon && <item.icon className="size-4" />}
                    <span className="min-w-0 flex-1 truncate">{item.title}</span>
                  </CommandItem>
                );
              })}
            </CommandGroup>
          ))}
          <CommandSeparator />
          <CommandGroup heading="Thao tác nhanh">
            <CommandItem value="ve cho covie storefront trang chu" onSelect={() => go('/')}>
              <IconExternalLink className="size-4" />
              <span>Quay về trang chủ chợ CoVie</span>
            </CommandItem>
            <CommandItem
              value="doi giao dien sang toi theme dark light"
              onSelect={() => {
                onToggleTheme();
                setCommandOpen(false);
              }}
            >
              {isDark ? <IconSun className="size-4" /> : <IconMoon className="size-4" />}
              <span>{isDark ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}</span>
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </CommandDialog>
    </header>
  );
}
