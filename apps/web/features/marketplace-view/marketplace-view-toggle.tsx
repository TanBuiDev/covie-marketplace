"use client";

import { Article, SquaresFour } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import type { MarketplaceViewMode } from "./marketplace-view-preference";
import styles from "./marketplace-view.module.css";

export function MarketplaceViewToggle({
  mode,
  onModeChange,
}: {
  mode: MarketplaceViewMode;
  onModeChange: (next: MarketplaceViewMode) => void;
}) {
  return (
    <div className={styles.toggle} role="group" aria-label="Chế độ hiển thị sản phẩm">
      <Button
        variant={mode === "social" ? "secondary" : "ghost"}
        size="sm"
        type="button"
        className={[styles.toggleButton, mode === "social" ? styles.toggleActive : ""].join(" ")}
        aria-pressed={mode === "social"}
        onClick={() => onModeChange("social")}
        iconLeft={<Article size={18} aria-hidden="true" />}
      >
        Khám phá
      </Button>
      <Button
        variant={mode === "catalog" ? "secondary" : "ghost"}
        size="sm"
        type="button"
        className={[styles.toggleButton, mode === "catalog" ? styles.toggleActive : ""].join(" ")}
        aria-pressed={mode === "catalog"}
        onClick={() => onModeChange("catalog")}
        iconLeft={<SquaresFour size={18} aria-hidden="true" />}
      >
        Mua sắm nhanh
      </Button>
    </div>
  );
}
