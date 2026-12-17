"use client";

import Link from "next/link";
import { useState } from "react";
import { MapPin } from "@phosphor-icons/react";
import { LocationChooser } from "@/features/location/location-chooser";
import { useBrowseLocation } from "@/features/location/use-browse-location";
import styles from "./app-footer.module.css";

export function AppFooter() {
  const { location } = useBrowseLocation();
  const [chooserOpen, setChooserOpen] = useState(false);

  return (
    <footer className={styles.footer} aria-label="Chân trang CoVie" data-testid="footer">
      <div className={styles.grid}>
        {/* Column 1: Customer Services (Mercur Footer.tsx cell 1) */}
        <div className={styles.column} data-testid="footer-customer-services">
          <div>
            <h2 className={styles.colHeading}>Dịch vụ khách hàng</h2>
            <nav className={styles.navList} aria-label="Dịch vụ khách hàng">
              <Link href="/search" className={styles.navLink}>
                Khám phá chợ nội khu
              </Link>
              <Link href="/needs" className={styles.navLink}>
                Nhu cầu cư dân (Cần mua / Tìm dịch vụ)
              </Link>
              <Link href="/cart" className={styles.navLink}>
                Giỏ hàng của tôi
              </Link>
              <Link href="/orders" className={styles.navLink}>
                Theo dõi đơn hàng
              </Link>
              <Link href="/me/addresses" className={styles.navLink}>
                Sổ địa chỉ nhận hàng
              </Link>
            </nav>
          </div>
          <div className={styles.locationRow}>
            <div className={styles.locationMeta}>
              <MapPin size={15} weight="regular" aria-hidden="true" />
              <span>
                Khu vực: <strong>{location?.label ?? "Chưa chọn"}</strong>
              </span>
            </div>
            <button
              type="button"
              className={styles.locationChangeBtn}
              onClick={() => setChooserOpen(true)}
              aria-label="Đổi phân khu hoặc điểm nhận"
            >
              Đổi khu
            </button>
          </div>
        </div>

        {/* Column 2: About & Sellers (Mercur Footer.tsx cell 2) */}
        <div className={styles.column} data-testid="footer-about">
          <div>
            <h2 className={styles.colHeading}>Về CoVie &amp; Người bán</h2>
            <nav className={styles.navList} aria-label="Về CoVie">
              <Link href="/seller" className={styles.navLink}>
                Trung tâm Người bán (Seller Center)
              </Link>
              <Link href="/search?type=SERVICE" className={styles.navLink}>
                Dịch vụ tại nhà nội khu
              </Link>
              <Link href="/search?type=PRODUCT&listingKind=RESALE" className={styles.navLink}>
                Đồ thanh lý cư dân
              </Link>
              <Link href="/me/reputation" className={styles.navLink}>
                Điểm uy tín &amp; Đánh giá minh bạch
              </Link>
              <Link href="/me" className={styles.navLink}>
                Quản lý tài khoản cư dân
              </Link>
            </nav>
          </div>
        </div>

        {/* Column 3: Connect (Mercur Footer.tsx cell 3) */}
        <div className={styles.column} data-testid="footer-connect">
          <div>
            <h2 className={styles.colHeading}>Kết nối</h2>
            <nav className={styles.navList} aria-label="Kết nối và hỗ trợ">
              <a href="tel:19006868" className={styles.navLink}>
                Hotline hỗ trợ: 1900 6868 (8:00 - 21:00)
              </a>
              <a href="mailto:hotro@covie.vn" className={styles.navLink}>
                Email: hotro@covie.vn
              </a>
              <a
                href="https://facebook.com"
                target="_blank"
                rel="noopener noreferrer"
                className={styles.navLink}
              >
                Facebook Cộng đồng cư dân
              </a>
              <a
                href="https://zalo.me"
                target="_blank"
                rel="noopener noreferrer"
                className={styles.navLink}
              >
                Zalo Hỗ trợ nhanh
              </a>
            </nav>
          </div>
        </div>
      </div>

      <div className={styles.copyrightBar} data-testid="footer-copyright">
        <p className={styles.copyrightText}>
          © {new Date().getFullYear()} CoVie Marketplace
        </p>
        <div className={styles.legalLinks}>
          <Link href="/search">Chợ cư dân</Link>
          <Link href="/needs">Nhu cầu cư dân</Link>
          <Link href="/seller">Bán hàng cùng CoVie</Link>
        </div>
      </div>

      {chooserOpen && (
        <div className={styles.modalBackdrop} onClick={() => setChooserOpen(false)}>
          <div className={styles.modalDialog} onClick={(e) => e.stopPropagation()}>
            <LocationChooser
              onComplete={() => setChooserOpen(false)}
              onCancel={() => setChooserOpen(false)}
            />
          </div>
        </div>
      )}
    </footer>
  );
}
