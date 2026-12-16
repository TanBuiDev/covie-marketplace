import { type CSSProperties } from "react";
import styles from "./skeleton.module.css";

export type SkeletonVariant = "text" | "circular" | "rounded" | "rectangular" | "card";

export interface SkeletonProps {
  variant?: SkeletonVariant;
  width?: string | number;
  height?: string | number;
  count?: number;
  animated?: boolean;
  className?: string;
  style?: CSSProperties;
  "aria-label"?: string;
}

const variantClassMap: Record<SkeletonVariant, string | undefined> = {
  text: styles.variantText,
  circular: styles.variantCircular,
  rounded: styles.variantRounded,
  rectangular: styles.variantRectangular,
  card: styles.variantRounded,
};

export function Skeleton({
  variant = "text",
  width,
  height,
  count = 1,
  animated = true,
  className,
  style,
  "aria-label": ariaLabel = "Đang tải dữ liệu...",
}: SkeletonProps) {
  const customStyle: CSSProperties = {
    ...style,
    ...(width !== undefined ? { width: typeof width === "number" ? `${width}px` : width } : {}),
    ...(height !== undefined ? { height: typeof height === "number" ? `${height}px` : height } : {}),
  };

  const variantClass = variantClassMap[variant] || styles.variantText;
  const animClass = animated ? styles.animated : "";

  if (count > 1) {
    return (
      <div
        className={styles.skeletonGroup}
        role="status"
        aria-busy="true"
        aria-label={ariaLabel}
        data-testid="skeleton-group"
      >
        {Array.from({ length: count }).map((_, i) => (
          <span
            key={i}
            className={`${styles.skeleton} ${variantClass} ${animClass} ${className || ""}`}
            style={{
              ...customStyle,
              // Make last text skeleton line slightly shorter for realistic paragraph look
              ...(variant === "text" && i === count - 1 && !width ? { width: "70%" } : {}),
            }}
            aria-hidden="true"
          />
        ))}
      </div>
    );
  }

  return (
    <span
      role="status"
      aria-busy="true"
      aria-label={ariaLabel}
      className={`${styles.skeleton} ${variantClass} ${animClass} ${className || ""}`}
      style={customStyle}
      data-testid="skeleton"
    />
  );
}
