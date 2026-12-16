"use client";

import { type ReactNode } from "react";
import { TrendUp, TrendDown, Minus } from "@phosphor-icons/react/dist/ssr";
import { Skeleton } from "./skeleton";
import styles from "./stat-card.module.css";

export type StatDeltaType = "positive" | "negative" | "neutral";

export interface StatCardProps {
  title: string;
  titleAs?: "h2" | "h3" | "h4" | "span" | "p";
  value: ReactNode;
  delta?: ReactNode;
  deltaType?: StatDeltaType;
  deltaLabel?: string;
  subtext?: ReactNode;
  icon?: ReactNode;
  loading?: boolean;
  onClick?: () => void;
  className?: string;
  id?: string;
}

export function StatCard({
  title,
  titleAs: TitleTag = "h3",
  value,
  delta,
  deltaType = "neutral",
  deltaLabel,
  subtext,
  icon,
  loading = false,
  onClick,
  className,
  id,
}: StatCardProps) {
  const deltaClass = {
    positive: styles.deltaPositive,
    negative: styles.deltaNegative,
    neutral: styles.deltaNeutral,
  }[deltaType];

  const deltaIcon = {
    positive: <TrendUp size={14} weight="bold" />,
    negative: <TrendDown size={14} weight="bold" />,
    neutral: <Minus size={14} weight="bold" />,
  }[deltaType];

  if (loading) {
    return (
      <div
        id={id}
        className={`${styles.card} ${className || ""}`}
        data-testid="stat-card-loading"
      >
        <div className={styles.topRow}>
          <Skeleton width="40%" height={16} />
          {icon && <Skeleton variant="rounded" width={36} height={36} />}
        </div>
        <div className={styles.valueRow}>
          <Skeleton width="60%" height={32} />
        </div>
        {subtext && <Skeleton width="50%" height={14} />}
      </div>
    );
  }

  return (
    <div
      id={id}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      className={`${styles.card} ${onClick ? styles.clickable : ""} ${
        className || ""
      }`}
      data-testid="stat-card"
    >
      <div className={styles.topRow}>
        <TitleTag className={styles.title}>{title}</TitleTag>
        {icon && <div className={styles.iconWrapper}>{icon}</div>}
      </div>

      <div className={styles.valueRow}>
        <span className={styles.value}>{value}</span>
        {delta && (
          <span
            className={`${styles.deltaBadge} ${deltaClass}`}
            aria-label={deltaLabel || `Thay đổi: ${delta}`}
          >
            {deltaIcon}
            <span>{delta}</span>
          </span>
        )}
      </div>

      {subtext && (
        <div className={styles.bottomRow}>
          <span className={styles.subtext}>{subtext}</span>
        </div>
      )}
    </div>
  );
}
