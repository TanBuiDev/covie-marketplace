"use client";

import { type ReactNode } from "react";
import { X } from "@phosphor-icons/react/dist/ssr";
import styles from "./badge.module.css";

export type BadgeTone =
  | "neutral"
  | "primary"
  | "success"
  | "warning"
  | "danger"
  | "info"
  | "purple";

export type BadgeVariant = "subtle" | "solid" | "outline";
export type BadgeSize = "xs" | "sm" | "md";

export interface BadgeProps {
  children: ReactNode;
  tone?: BadgeTone;
  variant?: BadgeVariant;
  size?: BadgeSize;
  dot?: boolean;
  icon?: ReactNode;
  removable?: boolean;
  onRemove?: () => void;
  className?: string;
  id?: string;
}

const toneMap: Record<BadgeVariant, Record<BadgeTone, string | undefined>> = {
  subtle: {
    neutral: styles.subtleNeutral,
    primary: styles.subtlePrimary,
    success: styles.subtleSuccess,
    warning: styles.subtleWarning,
    danger: styles.subtleDanger,
    info: styles.subtleInfo,
    purple: styles.subtlePurple,
  },
  solid: {
    neutral: styles.solidNeutral,
    primary: styles.solidPrimary,
    success: styles.solidSuccess,
    warning: styles.solidWarning,
    danger: styles.solidDanger,
    info: styles.solidInfo,
    purple: styles.solidPurple,
  },
  outline: {
    neutral: styles.outlineNeutral,
    primary: styles.outlinePrimary,
    success: styles.outlineSuccess,
    warning: styles.outlineWarning,
    danger: styles.outlineDanger,
    info: styles.outlineInfo,
    purple: styles.outlinePurple,
  },
};

const sizeMap: Record<BadgeSize, string | undefined> = {
  xs: styles.sizeXs,
  sm: styles.sizeSm,
  md: styles.sizeMd,
};

export function Badge({
  children,
  tone = "neutral",
  variant = "subtle",
  size = "sm",
  dot = false,
  icon,
  removable = false,
  onRemove,
  className,
  id,
}: BadgeProps) {
  const toneClass = toneMap[variant]?.[tone] || styles.subtleNeutral;
  const sizeClass = sizeMap[size] || styles.sizeSm;

  return (
    <span
      id={id}
      className={`${styles.badge} ${toneClass} ${sizeClass} ${className || ""}`}
    >
      {dot && <span className={styles.dot} aria-hidden="true" />}
      {icon && <span className={styles.icon}>{icon}</span>}
      <span>{children}</span>
      {removable && onRemove && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
          className={styles.removeBtn}
          aria-label="Gỡ bỏ"
        >
          <X size={12} weight="bold" />
        </button>
      )}
    </span>
  );
}
