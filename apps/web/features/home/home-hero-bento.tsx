"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, MapPin } from "@phosphor-icons/react";
import styles from "./home-hero-bento.module.css";

export type HomeHeroBentoProps = {
  locationLabel?: string;
  onSelectLocation?: () => void;
};

/**
 * Mercur Storefront Hero Architecture (01-mercur@fd2167a sections/Hero/Hero.tsx)
 * 50/50 editorial split with bordered architectural panel & dual invert-on-hover CTA tiles.
 */
export function HomeHeroBento({
  locationLabel,
  onSelectLocation,
}: HomeHeroBentoProps) {
  return (
    <section
      className={styles.heroSection}
      aria-label="Giới thiệu CoVie Marketplace"
      data-testid="mercur-hero"
    >
      <div className={styles.heroGrid}>
        <div className={styles.imageCol}>
          <Image
            src="/images/mercur/hero.jpg"
            alt="CoVie — Mua sắm, dịch vụ và thanh lý trong tầm tay cư dân"
            fill
            priority
            sizes="(min-width: 1024px) 50vw, 100vw"
            className={styles.heroImage}
          />
        </div>

        <div className={styles.contentCol}>
          <div className={styles.textBox}>
            {onSelectLocation ? (
              <button
                type="button"
                className={styles.locationChip}
                onClick={onSelectLocation}
              >
                <MapPin size={14} weight="regular" aria-hidden="true" />
                <span>{locationLabel ?? "Chọn khu vực cư dân"}</span>
              </button>
            ) : null}

            <h2 className={styles.heading}>
              Mua sắm &amp; dịch vụ trong tầm tay cư dân
            </h2>
            <p className={styles.paragraph}>
              Kết nối sản phẩm nội khu, thợ sửa chữa tận nhà, đồ thanh lý và nhu cầu
              mua bán minh bạch ngay tại tòa nhà của bạn.
            </p>
          </div>

          <div className={styles.splitActions}>
            <Link
              href="/search"
              className={styles.actionTile}
              aria-label="Mua ngay"
              title="Mua ngay"
            >
              <span>
                <span className={styles.actionHash}>#</span>Mua ngay
              </span>
              <ArrowRight size={20} weight="regular" className={styles.actionArrow} aria-hidden="true" />
            </Link>
            <Link
              href="/seller"
              className={styles.actionTile}
              aria-label="Bán ngay"
              title="Bán ngay"
            >
              <span>
                <span className={styles.actionHash}>#</span>Bán ngay
              </span>
              <ArrowRight size={20} weight="regular" className={styles.actionArrow} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
