'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  IconChevronRight,
  IconDotsVertical,
  IconLogout,
  IconMoon,
  IconSun,
  IconExternalLink,
  IconBuildingStore,
  IconUserCircle,
} from '@tabler/icons-react';

import { cn } from '@/lib/utils';
import type { CovieMe } from '@/lib/covie-api';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { filterAdminNavGroups, type AdminNavItem } from './nav-config';
import { Avatar, AvatarFallback } from './ui/avatar';
import { Badge } from './ui/badge';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from './ui/collapsible';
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
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarRail,
  useSidebar,
} from './ui/sidebar';

/** Ported from OrbynAdmin src/components/app-sidebar.tsx + nav-user.tsx (MIT) */
export function AdminSidebar({
  initialUser,
  adminGroups = ['SYSTEM_ADMIN'],
  openModerationCount,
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
  const pathname = usePathname();
  const { state, isMobile } = useSidebar();
  const activeUser = initialUser;
  const visibleGroups = React.useMemo(() => filterAdminNavGroups(adminGroups), [adminGroups]);
  const isCollapsed = state === 'collapsed' && !isMobile;
  const roleBadgeLabel = adminGroups.includes('SYSTEM_ADMIN')
    ? 'Admin'
    : adminGroups.includes('SUPPORT')
      ? 'CSKH'
      : adminGroups.includes('MODERATION')
        ? 'Kiểm duyệt'
        : adminGroups.includes('FINANCE')
          ? 'Tài chính'
          : 'Admin';

  return (
    <Sidebar collapsible="icon" variant="inset">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild tooltip="CoVie Admin Console">
              <Link href="/admin" className="flex items-center gap-2.5">
                {isCollapsed ? (
                  <div className="flex size-8 items-center justify-center rounded-lg">
                    <BrandLogo
                      variant="symbol"
                      height={24}
                      theme={isDark ? 'dark' : 'light'}
                      decorative
                      priority
                    />
                  </div>
                ) : (
                  <div className="flex min-w-0 flex-1 items-center justify-between gap-2 px-1">
                    <BrandLogo
                      variant="full"
                      height={28}
                      theme={isDark ? 'dark' : 'light'}
                      decorative
                      priority
                    />
                    <Badge
                      variant="secondary"
                      data-testid="admin-group-badge"
                      className="shrink-0 bg-emerald-500/10 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400"
                    >
                      {roleBadgeLabel}
                    </Badge>
                  </div>
                )}
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent className="overscroll-contain">
        {visibleGroups.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
            <SidebarMenu>
              {group.items.map((item) => {
                const dynamicBadge =
                  item.url === '/admin/moderation' &&
                  typeof openModerationCount === 'number' &&
                  openModerationCount > 0
                    ? String(openModerationCount)
                    : item.badge;
                return (
                  <NavEntry
                    key={item.title}
                    item={{ ...item, badge: dynamicBadge }}
                    pathname={pathname || '/admin'}
                  />
                );
              })}
            </SidebarMenu>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter>
        <AdminNavUser
          user={activeUser}
          roleBadgeLabel={roleBadgeLabel}
          isDark={isDark}
          onToggleTheme={onToggleTheme}
          onLogout={onLogout}
        />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

function badgeClass(badge: string) {
  return /^\d+$/.test(badge)
    ? 'bg-sidebar-accent text-sidebar-accent-foreground'
    : 'bg-primary px-1.5 text-[10px] font-semibold text-primary-foreground';
}

// Only warm the normal partial route payload when a user indicates intent.
function SidebarRouteLink({ onMouseEnter, onFocus, onTouchStart, ...props }: React.ComponentProps<typeof Link>) {
  const [intent, setIntent] = React.useState(false);
  return (
    <Link {...props} prefetch={intent ? null : false}
      onMouseEnter={(event) => { setIntent(true); onMouseEnter?.(event); }}
      onFocus={(event) => { setIntent(true); onFocus?.(event); }}
      onTouchStart={(event) => { setIntent(true); onTouchStart?.(event); }} />
  );
}

function NavEntry({ item, pathname }: { item: AdminNavItem; pathname: string }) {
  const { setOpenMobile } = useSidebar();
  const closeMobile = () => setOpenMobile(false);

  if (item.items?.length) {
    const childActive = item.items.some((c) => pathname === c.url || pathname.startsWith(`${c.url}/`));
    return (
      <Collapsible asChild defaultOpen={childActive} className="group/collapsible">
        <SidebarMenuItem>
          <CollapsibleTrigger asChild>
            <SidebarMenuButton tooltip={item.title} isActive={childActive}>
              {item.icon && <item.icon className="size-4" />}
              <span>{item.title}</span>
              <IconChevronRight className="ml-auto size-4 transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
            </SidebarMenuButton>
          </CollapsibleTrigger>
          <CollapsibleContent className="overflow-hidden data-[state=closed]:animate-collapsible-up data-[state=open]:animate-collapsible-down">
            <SidebarMenuSub>
              {item.items.map((sub) => (
                <SidebarMenuSubItem key={sub.url}>
                  <SidebarMenuSubButton
                    asChild
                    isActive={pathname === sub.url || pathname.startsWith(`${sub.url}/`)}
                  >
                    <SidebarRouteLink href={sub.url} onClick={closeMobile}>
                      <span>{sub.title}</span>
                    </SidebarRouteLink>
                  </SidebarMenuSubButton>
                </SidebarMenuSubItem>
              ))}
            </SidebarMenuSub>
          </CollapsibleContent>
        </SidebarMenuItem>
      </Collapsible>
    );
  }

  const active =
    item.url === '/admin'
      ? pathname === '/admin'
      : !!item.url && (pathname === item.url || pathname.startsWith(`${item.url}/`));

  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        asChild
        isActive={active}
        tooltip={item.title}
        className={item.badge ? 'pr-14' : undefined}
      >
        <SidebarRouteLink href={item.url ?? '#'} onClick={closeMobile}>
          {item.icon && <item.icon className="size-4" />}
          <span className="truncate">{item.title}</span>
        </SidebarRouteLink>
      </SidebarMenuButton>
      {item.badge && (
        <SidebarMenuBadge className={badgeClass(item.badge)}>{item.badge}</SidebarMenuBadge>
      )}
    </SidebarMenuItem>
  );
}

function getInitials(name?: string, email?: string) {
  const src = (name || email || 'AD').trim();
  const parts = src.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return src.slice(0, 2).toUpperCase();
}

function AdminNavUser({
  user,
  roleBadgeLabel,
  isDark,
  onToggleTheme,
  onLogout,
}: {
  user: CovieMe;
  roleBadgeLabel: string;
  isDark: boolean;
  onToggleTheme: () => void;
  onLogout: () => Promise<void>;
}) {
  const { isMobile } = useSidebar();
  const displayName = user.displayName || 'Quản trị viên CoVie';
  const initials = getInitials(user.displayName, user.email);

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size="lg"
              data-testid="admin-sidebar-user-trigger"
              className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
            >
              <Avatar className="size-8 rounded-lg">
                <AvatarFallback className="rounded-lg bg-emerald-600/15 font-semibold text-emerald-700 dark:text-emerald-300">
                  {initials}
                </AvatarFallback>
              </Avatar>
              <div className="grid flex-1 text-left leading-tight">
                <span className="truncate text-sm font-medium">{displayName}</span>
                <span className="truncate text-xs text-muted-foreground">{user.email}</span>
              </div>
              <IconDotsVertical className="ml-auto size-4 text-muted-foreground" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="min-w-60 rounded-lg"
            side={isMobile ? 'bottom' : 'right'}
            align="end"
            sideOffset={6}
          >
            <DropdownMenuLabel className="p-0 font-normal">
              <div className="flex items-center gap-2 px-2 py-1.5">
                <Avatar className="size-8 rounded-lg">
                  <AvatarFallback className="rounded-lg bg-emerald-600/15 font-semibold text-emerald-700 dark:text-emerald-300">
                    {initials}
                  </AvatarFallback>
                </Avatar>
                <div className="grid min-w-0 flex-1 leading-tight">
                  <span className="truncate text-sm font-medium text-foreground">{displayName}</span>
                  <span className="truncate text-xs text-muted-foreground">{user.email}</span>
                </div>
                <Badge
                  variant="secondary"
                  className="bg-emerald-500/10 text-[10px] text-emerald-700 dark:text-emerald-400"
                >
                  {roleBadgeLabel}
                </Badge>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem asChild>
                <Link href="/account">
                  <IconUserCircle className="size-4" /> Hồ sơ cá nhân
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/seller">
                  <IconBuildingStore className="size-4" /> Kênh người bán
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/">
                  <IconExternalLink className="size-4" /> Về chợ CoVie
                </Link>
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={onToggleTheme}>
              {isDark ? <IconSun className="size-4" /> : <IconMoon className="size-4" />}
              {isDark ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => void onLogout()}>
              <IconLogout className="size-4" /> Đăng xuất
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
