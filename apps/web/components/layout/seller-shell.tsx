"use client";

import { useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeft,
  ArrowSquareOut,
  Bell,
  CaretRight,
  CreditCard,
  Gear,
  Handshake,
  MagnifyingGlass,
  MapPinLine,
  Megaphone,
  Package,
  PlusCircle,
  Receipt,
  SidebarSimple,
  SquaresFour,
  Star,
  Storefront,
  Warehouse,
} from "@phosphor-icons/react";
import { SellerNavLinks } from "@/features/seller/seller-nav";
import { SellerPageTitle } from "@/features/seller/seller-page-title";
import { sellerBasePath } from "@/features/seller/seller-context";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { CommandPalette, type CommandPaletteItem } from "@/components/layout/command-palette";

let sidebarFallback = false;
function readSidebar() {
  try {
    return localStorage.getItem("covie_seller_sidebar_collapsed") === "true";
  } catch {
    return sidebarFallback;
  }
}
function subscribeSidebar(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener("covie-sidebar-change", listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener("covie-sidebar-change", listener);
  };
}

function statusLabel(status?: string) {
  switch (status) {
    case "ACTIVE":
      return "đang hoạt động";
    case "PAUSED":
      return "tạm dừng";
    case "SUSPENDED":
      return "bị hạn chế";
    case "DELETED":
      return "đã đóng";
    default:
      return "đang hoạt động";
  }
}

function resolveSellerBreadcrumb(pathname: string, base: string): string {
  const rest = pathname.startsWith(base) ? pathname.slice(base.length) : "";
  if (!rest || rest === "/") return "Tổng quan";
  if (rest.startsWith("/orders")) return "Đơn hàng";
  if (rest.startsWith("/catalog/new")) return "Đăng sản phẩm mới";
  if (rest.startsWith("/catalog")) return "Danh mục";
  if (rest.startsWith("/inventory")) return "Tồn kho";
  if (rest.startsWith("/locations")) return "Điểm bán";
  if (rest.startsWith("/needs")) return "Nhu cầu cư dân";
  if (rest.startsWith("/ads")) return "Quảng cáo";
  if (rest.startsWith("/billing")) return "Thuê bao & Hóa đơn";
  if (rest.startsWith("/reputation")) return "Uy tín & Đánh giá";
  if (rest.startsWith("/notices")) return "Thông báo";
  if (rest.startsWith("/settings")) return "Cài đặt";
  return "Tổng quan";
}

export function SellerShell({
  merchantId,
  merchantStatus,
  merchantName,
  logoUrl,
  switcher,
  children,
}: {
  merchantId: string;
  merchantStatus?: "ACTIVE" | "PAUSED" | "SUSPENDED" | "DELETED";
  merchantName?: string;
  logoUrl?: string | null;
  coverUrl?: string | null;
  switcher?: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname() ?? "";
  const base = sellerBasePath(merchantId);
  const restricted = merchantStatus && merchantStatus !== "ACTIVE";
  const collapsed = useSyncExternalStore(subscribeSidebar, readSidebar, () => false);
  const [commandOpen, setCommandOpen] = useState(false);

  const currentSectionLabel = resolveSellerBreadcrumb(pathname, base);
  const storeInitial = (merchantName?.trim().charAt(0) || "C").toUpperCase();

  const commandItems = useMemo<CommandPaletteItem[]>(
    () => [
      { id: "overview", label: "Tổng quan gian hàng", group: "Vận hành", href: base, icon: <SquaresFour size={16} /> },
      { id: "orders", label: "Đơn hàng", group: "Vận hành", href: `${base}/orders`, icon: <Receipt size={16} /> },
      { id: "catalog", label: "Danh mục sản phẩm & dịch vụ", group: "Danh mục", href: `${base}/catalog`, icon: <Package size={16} /> },
      { id: "catalog-new", label: "Đăng món / sản phẩm mới", group: "Danh mục", href: `${base}/catalog/new`, icon: <PlusCircle size={16} /> },
      { id: "inventory", label: "Tồn kho theo điểm bán", group: "Danh mục", href: `${base}/inventory`, icon: <Warehouse size={16} /> },
      { id: "locations", label: "Điểm bán & giao nhận", group: "Vận hành", href: `${base}/locations`, icon: <MapPinLine size={16} /> },
      { id: "needs", label: "Nhu cầu cư dân phù hợp", group: "Vận hành", href: `${base}/needs`, icon: <Handshake size={16} /> },
      { id: "ads", label: "Quảng cáo nội khu", group: "Kênh & Cài đặt", href: `${base}/ads`, icon: <Megaphone size={16} /> },
      { id: "billing", label: "Thuê bao & hóa đơn", group: "Kênh & Cài đặt", href: `${base}/billing`, icon: <CreditCard size={16} /> },
      { id: "reputation", label: "Uy tín & đánh giá", group: "Kênh & Cài đặt", href: `${base}/reputation`, icon: <Star size={16} /> },
      { id: "notices", label: "Thông báo cửa hàng", group: "Kênh & Cài đặt", href: `${base}/notices`, icon: <Bell size={16} /> },
      { id: "settings", label: "Cài đặt gian hàng", group: "Kênh & Cài đặt", href: `${base}/settings`, icon: <Gear size={16} /> },
      { id: "marketplace", label: "Quay lại Chợ CoVie", group: "Chuyển khu vực", href: "/", icon: <ArrowLeft size={16} /> },
    ],
    [base]
  );

  function toggleCollapsed() {
    sidebarFallback = !collapsed;
    try {
      localStorage.setItem("covie_seller_sidebar_collapsed", String(sidebarFallback));
    } catch {
      /* storage may be unavailable */
    }
    window.dispatchEvent(new Event("covie-sidebar-change"));
  }

  return (
    <div
      className={`seller-shell ${collapsed ? "seller-shell--collapsed" : "seller-shell--expanded"}`}
      data-state={collapsed ? "collapsed" : "expanded"}
    >
      <CommandPalette
        scopeLabel={merchantName ? `Seller · ${merchantName}` : "Seller Center"}
        items={commandItems}
        open={commandOpen}
        onOpenChange={setCommandOpen}
      />

      {/* MOBILE HEADER & 5-TAB STRIP */}
      <header className="seller-mobile-header" role="banner">
        <div className="seller-mobile-header-bar">
          <Button
            href="/"
            variant="ghost"
            size="sm"
            className="seller-mobile-back-btn"
            aria-label="Quay lại Chợ CoVie"
            iconLeft={<ArrowLeft size={15} weight="bold" aria-hidden="true" />}
          >
            Chợ CoVie
          </Button>
          <div style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
            <ThemeToggle size="sm" />
            <Button
              href={`${base}/ads`}
              variant="ghost"
              size="sm"
              className="button-link"
            >
              Quảng cáo
            </Button>
          </div>
        </div>
        <SellerPageTitle merchantId={merchantId} />
        {switcher ? <div className="seller-mobile-switcher">{switcher}</div> : null}
      </header>

      <div className="seller-mobile-tabs">
        <SellerNavLinks merchantId={merchantId} scrollActiveIntoView />
      </div>

      {/* MERCUR VENDOR SIDEBAR (220px -> 52px rail, packages/vendor/main-layout.tsx) */}
      <aside
        className={`seller-desktop-navigation ${collapsed ? "seller-desktop-navigation--collapsed" : "seller-desktop-navigation--expanded"}`}
        aria-label="Menu quản lý người bán"
      >
        {/* Top Store Switcher Header */}
        <div className={`seller-desktop-header ${collapsed ? "seller-desktop-header--collapsed" : ""}`}>
          <div className="seller-store-identity" title={merchantName ?? "Cửa hàng của tôi"}>
            <div className="seller-store-avatar" aria-hidden="true">
              {logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={logoUrl}
                  alt={merchantName ?? "Logo"}
                  style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "5px" }}
                />
              ) : (
                <span>{storeInitial}</span>
              )}
              <span className={`seller-status-dot seller-status-dot--${merchantStatus?.toLowerCase() ?? "active"}`} />
            </div>
            {!collapsed && (
              <div className="seller-store-info">
                <strong className="seller-store-name">{merchantName ?? "Cửa hàng của tôi"}</strong>
                <span className="seller-store-status-badge">
                  <span className={`seller-pulse-dot seller-pulse-dot--${merchantStatus?.toLowerCase() ?? "active"}`} />
                  <span>{statusLabel(merchantStatus)}</span>
                </span>
              </div>
            )}
          </div>
          {!collapsed && switcher ? <div className="seller-desktop-switcher">{switcher}</div> : null}
        </div>

        <div className="mercur-dashed-divider" aria-hidden="true" />

        {/* Mercur Sidebar Search Trigger (⌘K) */}
        <div className="seller-sidebar-search-wrap">
          <button
            type="button"
            className="seller-sidebar-search-btn"
            onClick={() => setCommandOpen(true)}
            title="Tìm nhanh (Ctrl+K)"
            aria-label="Tìm nhanh"
          >
            <MagnifyingGlass size={15} weight="regular" aria-hidden="true" />
            {!collapsed && (
              <>
                <span className="seller-sidebar-search-label">Tìm nhanh</span>
                <kbd className="seller-sidebar-kbd">⌘K</kbd>
              </>
            )}
          </button>
        </div>

        <div className="seller-desktop-nav-body">
          <SellerNavLinks merchantId={merchantId} includeAds collapsed={collapsed} />
        </div>

        <div className="mercur-dashed-divider" aria-hidden="true" />

        <div className="seller-desktop-footer">
          <Link
            href="/"
            className="seller-desktop-back-btn"
            title="Về Chợ CoVie"
          >
            <Storefront size={16} weight="regular" aria-hidden="true" />
            {!collapsed && <span>Về Chợ CoVie</span>}
          </Link>
        </div>
      </aside>

      {/* MERCUR VENDOR CONTENT COLUMN (Topbar + Gutter, packages/vendor/shell.tsx) */}
      <div className="seller-workspace-column">
        <div className="seller-desktop-topbar">
          <div className="seller-topbar-left">
            <button
              type="button"
              className="seller-collapse-btn"
              onClick={toggleCollapsed}
              aria-label={collapsed ? "Mở rộng thanh điều hướng" : "Thu gọn thanh điều hướng"}
              aria-expanded={!collapsed}
              title={collapsed ? "Mở rộng thanh điều hướng" : "Thu gọn thanh điều hướng"}
            >
              <SidebarSimple size={16} weight="regular" aria-hidden="true" />
            </button>
            <nav className="seller-topbar-breadcrumbs" aria-label="Đường dẫn trang">
              <Link href={base} className="seller-breadcrumb-root">
                CoVie Seller
              </Link>
              <CaretRight size={12} weight="bold" className="seller-breadcrumb-sep" aria-hidden="true" />
              <span className="seller-breadcrumb-current">{currentSectionLabel}</span>
            </nav>
          </div>
          <div className="seller-topbar-right">
            <Link
              href="/"
              target="_blank"
              rel="noreferrer"
              className="seller-topbar-storefront"
            >
              <span>Xem Chợ</span>
              <ArrowSquareOut size={13} weight="regular" aria-hidden="true" />
            </Link>
            <ThemeToggle size="sm" />
          </div>
        </div>

        <main className="seller-shell__main" id="main-content" tabIndex={-1}>
          <div className="seller-gutter">
            {restricted ? (
              <section className="warning-banner seller-restriction-banner" role="status" aria-label="Trạng thái cửa hàng">
                <strong>Cửa hàng hiện {statusLabel(merchantStatus)}.</strong>
                <p>Một số dữ liệu hoặc thao tác có thể bị giới hạn. CoVie chỉ hiển thị những thao tác hiện còn khả dụng.</p>
              </section>
            ) : null}
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
