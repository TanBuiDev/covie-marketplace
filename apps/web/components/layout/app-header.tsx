"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Bell,
  CaretDown,
  MagnifyingGlass,
  MapPin,
  ShoppingBag,
} from "@phosphor-icons/react";
import { useCartCount } from "@/features/cart/use-cart-count";
import { LocationChooser } from "@/features/location/location-chooser";
import { useBrowseLocation } from "@/features/location/use-browse-location";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ui/theme-toggle";

export function AppHeader() {
  const { location } = useBrowseLocation();
  const [locationOpen, setLocationOpen] = useState(false);
  const cartCount = useCartCount();

  return (
    <>
      <header className="app-header">
        <Link className="app-brand" href="/" aria-label="CoVie - Trang chủ">
          COVIE
        </Link>

        <Button
          className="app-header__location"
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setLocationOpen(true)}
          aria-label="Chọn khu vực cư dân"
          iconLeft={<MapPin size={14} weight="regular" className="app-header__location-icon" aria-hidden="true" />}
          iconRight={<CaretDown size={11} weight="bold" aria-hidden="true" />}
        >
          <span className="app-header__location-text">{location?.label ?? "Chọn toà nhà"}</span>
        </Button>

        <nav className="app-header__actions" aria-label="Tác vụ nhanh">
          <Button
            className="app-header__icon-btn"
            variant="ghost"
            size="sm"
            href="/search"
            aria-label="Tìm kiếm"
          >
            <MagnifyingGlass size={19} weight="regular" aria-hidden="true" />
          </Button>
          <ThemeToggle className="app-header__icon-btn" />
          <Button
            className="app-header__icon-btn"
            variant="ghost"
            size="sm"
            href="/me/notifications"
            aria-label="Thông báo"
          >
            <Bell size={19} weight="regular" aria-hidden="true" />
          </Button>
          <Button
            className="app-header__icon-btn app-header__cart"
            variant="ghost"
            size="sm"
            href="/cart"
            aria-label="Mở giỏ hàng"
          >
            <ShoppingBag size={19} weight="regular" aria-hidden="true" />
            {cartCount > 0 && (
              <span className="app-header__cart-badge" aria-label={`${cartCount} món trong giỏ hàng`}>
                {cartCount > 99 ? "99+" : cartCount}
              </span>
            )}
          </Button>
        </nav>
      </header>

      {locationOpen && (
        <LocationChooser
          onComplete={() => setLocationOpen(false)}
          onCancel={() => setLocationOpen(false)}
        />
      )}
    </>
  );
}
