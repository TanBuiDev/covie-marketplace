"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useMemo, useRef, useState, type ReactNode } from "react";
import {
  House,
  ClockCounterClockwise,
  Command,
  Package,
  PlusCircle,
  Megaphone,
  CreditCard,
  Users,
  Storefront,
  MapPin,
  Tag,
  ShieldWarning,
  MapTrifold,
  Folders,
  Gear,
  ArrowSquareOut,
  CaretLeft,
  CaretRight,
  List,
  SignOut,
  ShieldCheck,
  Storefront as MarketIcon,
} from "@phosphor-icons/react";
import { logout } from "@/features/auth/auth-api";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { SearchInput } from "@/components/ui/input";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { CommandPalette, type CommandPaletteItem } from "@/components/layout/command-palette";
import styles from "./admin-shell.module.css";

export type NavItem = {
  href: string;
  label: string;
  icon: typeof House;
  badge?: string;
  badgeType?: "warning" | "danger" | "info";
};

export type NavSection = {
  id: string;
  title: string;
  items: NavItem[];
};

/**
 * Authoritative Admin navigation registry (zero hardcoded/fake badge counts).
 */
export const adminSections: NavSection[] = [
  {
    id: "overview",
    title: "Tổng quan & Dữ liệu",
    items: [
      { href: "/admin", label: "Tổng quan sàn", icon: House },
      { href: "/admin/audit", label: "Nhật ký kiểm toán", icon: ClockCounterClockwise },
    ],
  },
  {
    id: "commerce",
    title: "Vận hành thương mại",
    items: [
      { href: "/admin/orders", label: "Đơn hàng toàn sàn", icon: Package },
      { href: "/admin/needs", label: "Nhu cầu cư dân", icon: PlusCircle },
      { href: "/admin/ads", label: "Chiến dịch quảng cáo", icon: Megaphone },
      { href: "/admin/billing", label: "Thuê bao Seller", icon: CreditCard },
    ],
  },
  {
    id: "entities",
    title: "Quản lý thực thể & An ninh",
    items: [
      { href: "/admin/users", label: "Người dùng & Tài khoản", icon: Users },
      { href: "/admin/merchants", label: "Người bán & Gian hàng", icon: Storefront },
      { href: "/admin/shops", label: "Cửa hàng & Điểm bán", icon: MapPin },
      { href: "/admin/listings", label: "Nội dung đăng bán", icon: Tag },
      { href: "/admin/reports", label: "Hàng đợi báo cáo vi phạm", icon: ShieldWarning },
    ],
  },
  {
    id: "system",
    title: "Cấu hình hệ thống",
    items: [
      { href: "/admin/zones", label: "Khu vực & Phân vùng", icon: MapTrifold },
      { href: "/admin/categories", label: "Danh mục ngành hàng", icon: Folders },
      { href: "/admin/settings", label: "Cài đặt hệ thống", icon: Gear },
    ],
  },
];

function isActive(pathname: string, href: string) {
  if (href === "/admin") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export type AdminShellProps = {
  children: ReactNode;
  user?: {
    displayName?: string | null;
    email?: string | null;
  };
};

export function AdminShell({ children, user }: AdminShellProps) {
  const pathname = usePathname() ?? "/admin";
  const router = useRouter();
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const logoutInProgress = useRef(false);

  const displayName = user?.displayName?.trim() || "Quản trị viên CoVie";
  const email = user?.email?.trim() || "";
  const initials =
    displayName
      .split(/\s+/)
      .map((w) => w[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase() || "AD";

  const handleLogout = async () => {
    if (logoutInProgress.current) return;
    logoutInProgress.current = true;
    setIsLoggingOut(true);
    try {
      await logout((path) => router.replace(path));
    } catch {
      logoutInProgress.current = false;
      setIsLoggingOut(false);
    }
  };

  const query = searchQuery.toLowerCase().trim();
  const filteredSections = adminSections
    .map((section) => ({
      ...section,
      items: section.items.filter(
        (item) =>
          item.label.toLowerCase().includes(query) ||
          section.title.toLowerCase().includes(query)
      ),
    }))
    .filter((section) => section.items.length > 0);

  const commandItems = useMemo<CommandPaletteItem[]>(() => {
    const items: CommandPaletteItem[] = [];
    for (const section of adminSections) {
      for (const item of section.items) {
        const Icon = item.icon;
        items.push({
          id: item.href,
          label: item.label,
          group: section.title,
          href: item.href,
          icon: <Icon size={16} weight="duotone" aria-hidden="true" />,
        });
      }
    }
    items.push({
      id: "moderation-cases",
      label: "Hồ sơ kiểm duyệt",
      group: "Quản lý thực thể & An ninh",
      href: "/admin/moderation",
      icon: <ShieldWarning size={16} weight="duotone" aria-hidden="true" />,
    });
    items.push({
      id: "public-home",
      label: "Mở giao diện Chợ CoVie",
      group: "Chuyển khu vực",
      href: "/",
      icon: <MarketIcon size={16} weight="duotone" aria-hidden="true" />,
    });
    return items;
  }, []);

  const renderNavSections = (compact: boolean, onItemClick?: () => void) => (
    <nav className={`admin-nav ${styles.navScroll}`} aria-label="Menu chính quản trị">
      {filteredSections.map((section) => (
        <div key={section.id} className={styles.navSection}>
          {!compact && <div className={styles.sectionHeader}>{section.title}</div>}
          {section.items.map((item) => {
            const active = isActive(pathname, item.href);
            const IconComponent = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onItemClick}
                className={`admin-nav__link ${styles.navLink} ${active ? styles.navLinkActive : ""} ${
                  compact ? styles.collapsedItem : ""
                }`}
                aria-current={active ? "page" : undefined}
                title={compact ? item.label : undefined}
              >
                <span className={styles.linkIndicator} aria-hidden="true" />
                <IconComponent
                  size={18}
                  weight={active ? "fill" : "regular"}
                  className={styles.navIcon}
                  aria-hidden="true"
                />
                {!compact && <span className={styles.linkLabel}>{item.label}</span>}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );

  return (
    <div
      className={`workspace-shell workspace-shell--admin ${styles.shell} ${
        isCollapsed ? styles.shellCollapsed : styles.shellExpanded
      }`}
    >
      <CommandPalette
        scopeLabel="CoVie Admin"
        items={commandItems}
        open={commandOpen}
        onOpenChange={setCommandOpen}
        onNavigate={(href) => router.push(href)}
      />

      {/* MOBILE / TABLET HEADER BAR */}
      <header className={styles.mobileBar}>
        <div className={styles.mobileBarLeft}>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setMobileNavOpen(true)}
            aria-label="Mở menu quản trị"
          >
            <List size={20} weight="bold" aria-hidden="true" />
          </Button>
          <Link className={styles.brandLink} href="/admin">
            <div className={styles.logoIcon}>
              <ShieldCheck size={20} weight="fill" aria-hidden="true" />
            </div>
            <span className={styles.brandTitle}>CoVie Admin</span>
          </Link>
        </div>
        <div className={styles.mobileBarRight}>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setCommandOpen(true)}
            aria-label="Tìm nhanh trang quản trị"
          >
            <Command size={18} weight="bold" aria-hidden="true" />
          </Button>
          <ThemeToggle size="sm" />
        </div>
      </header>

      {/* MOBILE SLIDE-OVER DRAWER (focus-trapped, Escape close) */}
      <Drawer
        isOpen={mobileNavOpen}
        onClose={() => setMobileNavOpen(false)}
        placement="left"
        size="sm"
        title="CoVie Admin"
        subtitle="Điều hướng vận hành"
      >
        {renderNavSections(false, () => setMobileNavOpen(false))}
        <div className={styles.footerActions} style={{ marginTop: "16px" }}>
          <Button href="/" variant="secondary" size="sm" fullWidth iconLeft={<MarketIcon size={14} />}>
            Về Chợ
          </Button>
          <Button
            type="button"
            variant="danger"
            size="sm"
            fullWidth
            loading={isLoggingOut}
            onClick={handleLogout}
            iconLeft={<SignOut size={14} />}
          >
            Đăng xuất
          </Button>
        </div>
      </Drawer>

      {/* DESKTOP SIDEBAR */}
      <aside
        className={`admin-sidebar ${styles.sidebar} ${
          isCollapsed ? styles.sidebarCollapsed : styles.sidebarExpanded
        }`}
        aria-label="Điều hướng quản trị"
      >
        <div className={`${styles.brandHeader} ${isCollapsed ? styles.brandHeaderCollapsed : ""}`}>
          {isCollapsed ? (
            <div className={styles.brandRowCollapsed}>
              <Link className={styles.logoIcon} href="/admin" title="Bảng điều khiển CoVie Admin">
                <ShieldCheck size={22} weight="fill" aria-hidden="true" />
              </Link>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className={styles.collapseToggleCollapsed}
                onClick={() => setIsCollapsed(false)}
                title="Mở rộng thanh điều hướng"
                aria-label="Mở rộng menu"
              >
                <CaretRight size={14} weight="bold" aria-hidden="true" />
              </Button>
            </div>
          ) : (
            <div className={styles.brandRow}>
              <Link className={styles.brandLink} href="/admin" title="Bảng điều khiển CoVie Admin">
                <div className={styles.logoIcon}>
                  <ShieldCheck size={22} weight="fill" aria-hidden="true" />
                </div>
                <div className={styles.brandMeta}>
                  <span className={styles.brandTitle}>CoVie Admin</span>
                  <span className={styles.brandSubtitle}>
                    <span className={styles.liveDot} aria-hidden="true" />
                    Hệ thống vận hành
                  </span>
                </div>
              </Link>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className={styles.collapseToggle}
                onClick={() => setIsCollapsed(true)}
                title="Thu gọn thanh điều hướng"
                aria-label="Thu gọn menu"
              >
                <CaretLeft size={14} weight="bold" aria-hidden="true" />
              </Button>
            </div>
          )}

          {!isCollapsed && (
            <>
              <div className={styles.quickActions}>
                <Link
                  href="/"
                  target="_blank"
                  rel="noreferrer"
                  className={styles.storefrontLink}
                  title="Mở giao diện Chợ CoVie công khai"
                >
                  <MarketIcon size={14} weight="bold" aria-hidden="true" />
                  <span>Xem Chợ CoVie</span>
                  <ArrowSquareOut size={12} weight="bold" aria-hidden="true" />
                </Link>
                <div style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setCommandOpen(true)}
                    aria-label="Mở bảng lệnh nhanh (Ctrl+K)"
                    title="Tìm nhanh (Ctrl+K)"
                  >
                    <Command size={16} weight="bold" aria-hidden="true" />
                  </Button>
                  <ThemeToggle size="sm" />
                </div>
              </div>

              <div style={{ padding: "0 2px" }}>
                <SearchInput
                  placeholder="Lọc menu quản trị..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  aria-label="Lọc menu quản trị"
                  size="sm"
                  clearable
                  onClear={() => setSearchQuery("")}
                />
              </div>
            </>
          )}
        </div>

        {renderNavSections(isCollapsed)}

        <div className={isCollapsed ? styles.collapsedFooter : styles.footer}>
          {!isCollapsed ? (
            <>
              <div className={styles.userCard}>
                <div className={styles.userAvatar} aria-hidden="true">
                  {initials}
                </div>
                <div className={styles.userInfo}>
                  <div className={styles.userNameRow}>
                    <span className={styles.userName} title={displayName}>
                      {displayName}
                    </span>
                    <span className={styles.roleChip}>ADMIN</span>
                  </div>
                  {email ? (
                    <span className={styles.userEmail} title={email}>
                      {email}
                    </span>
                  ) : null}
                </div>
              </div>

              <div className={styles.footerActions}>
                <Button href="/" variant="secondary" size="sm" fullWidth iconLeft={<MarketIcon size={14} />}>
                  Về Chợ
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  fullWidth
                  loading={isLoggingOut}
                  onClick={handleLogout}
                  iconLeft={<SignOut size={14} />}
                >
                  Đăng xuất
                </Button>
              </div>
            </>
          ) : (
            <>
              <ThemeToggle size="sm" />
              <div className={styles.collapsedUserAvatar} title={email ? `${displayName} (${email})` : displayName}>
                {initials}
              </div>
              <Button href="/" variant="ghost" size="sm" aria-label="Về Chợ CoVie" title="Về Chợ CoVie">
                <MarketIcon size={16} aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="danger"
                size="sm"
                loading={isLoggingOut}
                onClick={handleLogout}
                title="Đăng xuất"
                aria-label="Đăng xuất"
              >
                <SignOut size={16} aria-hidden="true" />
              </Button>
            </>
          )}
        </div>
      </aside>

      <main id="main-content" tabIndex={-1} className="workspace-main admin-main">
        {children}
      </main>
    </div>
  );
}
