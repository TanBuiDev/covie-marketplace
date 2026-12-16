"use client";

import Link from "next/link";
import {
  ArrowRight,
  Compass,
  Handshake,
  MapPin,
  Tag,
  Wrench,
} from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import styles from "./home-hero-bento.module.css";

export interface HomeHeroBentoProps {
  locationLabel?: string | null;
  onSelectLocation?: () => void;
}

/**
 * Ported & adapted from 02-gocart@8366667 (components/Hero.jsx) + 03-nimara@deddf88 (hero-banner.tsx).
 * - Preserves GoCart's 1 primary + 2 secondary Bento composition with CoVie's editorial DS 2.0 tokens.
 * - Zero fake prices, zero fake discounts, zero hardcoded donor images; every CTA maps to real CoVie routes.
 */
export function HomeHeroBento({ locationLabel, onSelectLocation }: HomeHeroBentoProps) {
  return (
    <section className={styles.bento} aria-label="Khám phá chợ cư dân CoVie">
      <div className={styles.primaryCard}>
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <span className={styles.eyebrow}>
            <MapPin size={14} weight="fill" aria-hidden="true" />
            <span>{locationLabel ? `Khu vực: ${locationLabel}` : "Chợ cư dân nội khu"}</span>
          </span>
          <h2 className={styles.headline}>
            Mua sắm, dịch vụ &amp; thanh lý ngay trong toà nhà bạn
          </h2>
          <p className={styles.subcopy}>
            Kết nối trực tiếp với gian hàng, thợ uy tín và cư dân cùng khu vực. Giá niêm yết minh bạch, giao nhận nhanh tại sảnh hoặc tận cửa.
          </p>
        </div>

        <div className={styles.ctaRow}>
          <Button
            href="/search?sort=DISTANCE"
            variant="primary"
            size="lg"
            iconLeft={<Compass size={18} weight="duotone" aria-hidden="true" />}
          >
            Khám phá gần bạn
          </Button>
          <Button
            href="/needs/new"
            variant="secondary"
            size="lg"
            iconLeft={<Handshake size={18} weight="duotone" aria-hidden="true" />}
          >
            Đăng nhu cầu mua
          </Button>
          {!locationLabel && onSelectLocation ? (
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={onSelectLocation}
              iconLeft={<MapPin size={18} weight="duotone" aria-hidden="true" />}
            >
              Chọn khu vực
            </Button>
          ) : null}
        </div>
      </div>

      <div className={styles.sideStack}>
        <Link
          href="/search?type=SERVICE&sort=DISTANCE"
          className={`${styles.sideTile} ${styles.sideTileService}`}
        >
          <div className={styles.sideTileContent}>
            <span className={styles.sideTileLabel}>Tiện ích tại nhà</span>
            <h3 className={styles.sideTileTitle}>Dịch vụ cư dân</h3>
            <span className={styles.sideTileLink}>
              <span>Xem dịch vụ gần bạn</span>
              <ArrowRight size={15} weight="bold" aria-hidden="true" />
            </span>
          </div>
          <div className={styles.sideTileIcon} aria-hidden="true">
            <Wrench size={26} weight="duotone" />
          </div>
        </Link>

        <Link
          href="/search?type=PRODUCT&listingKind=RESALE&sort=DISTANCE"
          className={`${styles.sideTile} ${styles.sideTileResale}`}
        >
          <div className={styles.sideTileContent}>
            <span className={styles.sideTileLabel}>Tiết kiệm &amp; Bền vững</span>
            <h3 className={styles.sideTileTitle}>Đồ thanh lý nội khu</h3>
            <span className={styles.sideTileLink}>
              <span>Xem đồ thanh lý</span>
              <ArrowRight size={15} weight="bold" aria-hidden="true" />
            </span>
          </div>
          <div className={styles.sideTileIcon} aria-hidden="true">
            <Tag size={26} weight="duotone" />
          </div>
        </Link>
      </div>
    </section>
  );
}
