"use client";

import { useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Bell,
  CaretLeft,
  CaretRight,
  Command,
  CreditCard,
  Gear,
  Handshake,
  MapPinLine,
  Megaphone,
  Package,
  PlusCircle,
  Receipt,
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

export function SellerShell({
  merchantId,
  merchantStatus,
  merchantName,
  logoUrl,
  coverUrl,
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
  const base = sellerBasePath(merchantId);
  const restricted = merchantStatus && merchantStatus !== "ACTIVE";
  const collapsed = useSyncExternalStore(subscribeSidebar, readSidebar, () => false);
  const [commandOpen, setCommandOpen] = useState(false);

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
    <div className={`seller-shell ${collapsed ? "seller-shell--collapsed" : "seller-shell--expanded"}`}>
      <CommandPalette
        scopeLabel={merchantName ? `Seller · ${merchantName}` : "Seller Center"}
        items={commandItems}
        open={commandOpen}
        onOpenChange={setCommandOpen}
      />

      <header className="seller-mobile-header" role="banner">
        <div className="seller-mobile-header-bar">
          <Button
            href="/"
            variant="ghost"
            size="sm"
            className="seller-mobile-back-btn"
            aria-label="Quay lại Chợ CoVie"
            iconLeft={<ArrowLeft size={16} weight="bold" aria-hidden="true" />}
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

      <aside
        className={`seller-desktop-navigation ${collapsed ? "seller-desktop-navigation--collapsed" : "seller-desktop-navigation--expanded"}`}
        aria-label="Menu quản lý người bán"
      >
        <div className={`seller-desktop-header ${collapsed ? "seller-desktop-header--collapsed" : ""}`}>
          {collapsed ? (
            <div className="seller-brand-row-collapsed">
              <Link className="seller-desktop-brand-icon" href={base} title="TRUNG TÂM BÁN HÀNG">
                <Storefront size={22} weight="duotone" aria-hidden="true" />
              </Link>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="seller-collapse-btn seller-collapse-btn--collapsed"
                onClick={toggleCollapsed}
                aria-label="Mở rộng thanh điều hướng"
                title="Mở rộng thanh điều hướng"
              >
                <CaretRight size={14} weight="bold" aria-hidden="true" />
              </Button>
            </div>
          ) : (
            <div className="seller-brand-row">
              <Link className="seller-desktop-brand" href={base} title="TRUNG TÂM BÁN HÀNG">
                <div className="seller-desktop-brand-icon" aria-hidden="true">
                  <Storefront size={22} weight="duotone" />
                </div>
                <div className="seller-desktop-brand-text">
                  <span className="seller-desktop-brand-title">CoVie Seller</span>
                  <span className="seller-desktop-brand-subtitle">TRUNG TÂM BÁN HÀNG</span>
                </div>
              </Link>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="seller-collapse-btn"
                onClick={toggleCollapsed}
                aria-label="Thu gọn thanh điều hướng"
                title="Thu gọn thanh điều hướng"
              >
                <CaretLeft size={14} weight="bold" aria-hidden="true" />
              </Button>
            </div>
          )}
        </div>

        <div
          className="seller-desktop-store-card"
          style={
            coverUrl && !collapsed
              ? {
                  backgroundImage: `linear-gradient(rgba(255, 255, 255, 0.90), rgba(255, 255, 255, 0.96)), url(${coverUrl})`,
                  backgroundSize: "cover",
                  backgroundPosition: "center",
                }
              : undefined
          }
        >
          <div className="seller-store-identity" title={merchantName ?? "Cửa hàng của tôi"}>
            <div className="seller-store-avatar" aria-hidden="true">
              {logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={logoUrl}
                  alt={merchantName ?? "Logo"}
                  style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "7px" }}
                />
              ) : (
                <Storefront size={16} weight="fill" />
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
          {switcher ? <div className="seller-desktop-switcher">{switcher}</div> : null}
          {!collapsed ? (
            <div style={{ display: "flex", alignItems: "center", gap: "6px", marginTop: "8px" }}>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                fullWidth
                onClick={() => setCommandOpen(true)}
                iconLeft={<Command size={14} weight="bold" aria-hidden="true" />}
              >
                Tìm nhanh (Ctrl+K)
              </Button>
              <ThemeToggle size="sm" />
            </div>
          ) : null}
        </div>

        <div className="seller-desktop-nav-body">
          <SellerNavLinks merchantId={merchantId} includeAds collapsed={collapsed} />
        </div>

        <div className="seller-desktop-footer">
          {collapsed ? <ThemeToggle size="sm" /> : null}
          <Button
            href="/"
            variant="ghost"
            size="sm"
            className="seller-desktop-back-btn"
            title="Về Chợ CoVie"
            iconLeft={<ArrowLeft size={16} weight="bold" aria-hidden="true" />}
          >
            {!collapsed && <span>Về Chợ CoVie</span>}
          </Button>
          {!collapsed && (
            <div className="seller-desktop-footer-meta">
              <span className="seller-live-indicator">
                <span className="seller-live-dot" />
                <span>Nội khu cư dân 24/7</span>
              </span>
              <p className="seller-desktop-role">Người bán / Nhà cung cấp</p>
            </div>
          )}
        </div>
      </aside>

      <main className="seller-shell__main" id="main-content" tabIndex={-1}>
        {restricted ? (
          <section className="warning-banner seller-restriction-banner" role="status" aria-label="Trạng thái cửa hàng">
            <strong>Cửa hàng hiện {statusLabel(merchantStatus)}.</strong>
            <p>Một số dữ liệu hoặc thao tác có thể bị giới hạn. CoVie chỉ hiển thị những thao tác hiện còn khả dụng.</p>
          </section>
        ) : null}
        {children}
      </main>
    </div>
  );
}
