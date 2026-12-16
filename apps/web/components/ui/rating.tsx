"use client";

import { useState, type ReactNode } from "react";
import { Star } from "@phosphor-icons/react";
import styles from "./rating.module.css";

export type RatingSize = "sm" | "md" | "lg";

export interface RatingProps {
  value: number;
  max?: number;
  readOnly?: boolean;
  onChange?: (value: number) => void;
  size?: RatingSize;
  showText?: boolean;
  count?: number;
  className?: string;
  id?: string;
  ariaLabel?: string;
}

const iconSizeMap: Record<RatingSize, number> = {
  sm: 14,
  md: 18,
  lg: 24,
};

export function Rating({
  value,
  max = 5,
  readOnly = true,
  onChange,
  size = "md",
  showText = false,
  count,
  className,
  id,
  ariaLabel,
}: RatingProps) {
  const [hoverValue, setHoverValue] = useState<number | null>(null);

  const displayValue = hoverValue !== null ? hoverValue : value;
  const clampedValue = Math.max(0, Math.min(displayValue, max));

  const sizeClass = {
    sm: styles.sizeSm,
    md: styles.sizeMd,
    lg: styles.sizeLg,
  }[size];

  const iconPx = iconSizeMap[size];

  const accessibleLabel =
    ariaLabel || `Đánh giá ${value.toFixed(1)} trên ${max} sao`;

  return (
    <div
      id={id}
      className={`${styles.ratingContainer} ${sizeClass} ${className || ""}`}
      role={readOnly ? "img" : undefined}
      aria-label={readOnly ? accessibleLabel : undefined}
      data-testid="rating-container"
    >
      <div
        className={styles.starsGroup}
        onMouseLeave={!readOnly ? () => setHoverValue(null) : undefined}
      >
        {Array.from({ length: max }).map((_, index) => {
          const starNumber = index + 1;
          const isInteractive = !readOnly && Boolean(onChange);

          if (isInteractive) {
            const isFilled = starNumber <= clampedValue;
            return (
              <button
                key={starNumber}
                type="button"
                className={`${styles.starButton} ${
                  isFilled ? styles.starFilled : ""
                }`}
                onClick={() => onChange?.(starNumber)}
                onMouseEnter={() => setHoverValue(starNumber)}
                aria-label={`${starNumber} sao`}
                data-testid={`rating-star-${starNumber}`}
              >
                <Star
                  size={iconPx}
                  weight={isFilled ? "fill" : "regular"}
                  aria-hidden="true"
                />
              </button>
            );
          }

          // Read-only fractional star rendering
          if (clampedValue >= starNumber) {
            // Full star
            return (
              <span
                key={starNumber}
                className={`${styles.starReadOnly} ${styles.starFilled}`}
                aria-hidden="true"
              >
                <Star size={iconPx} weight="fill" />
              </span>
            );
          }

          if (clampedValue > index && clampedValue < starNumber) {
            // Partial fractional star
            const percent = Math.round((clampedValue - index) * 100);
            return (
              <span
                key={starNumber}
                className={styles.partialStarWrapper}
                aria-hidden="true"
              >
                <Star size={iconPx} weight="regular" />
                <span
                  className={styles.partialStarFill}
                  style={{ width: `${percent}%` }}
                >
                  <Star size={iconPx} weight="fill" />
                </span>
              </span>
            );
          }

          // Empty star
          return (
            <span
              key={starNumber}
              className={styles.starReadOnly}
              aria-hidden="true"
            >
              <Star size={iconPx} weight="regular" />
            </span>
          );
        })}
      </div>

      {showText && (
        <span className={styles.ratingText}>{value.toFixed(1)}</span>
      )}

      {count !== undefined && (
        <span className={styles.reviewCount}>({count.toLocaleString("vi-VN")})</span>
      )}
    </div>
  );
}
