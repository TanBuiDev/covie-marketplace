import styles from "./price.module.css";

export type PriceSize = "sm" | "md" | "lg" | "xl";

export interface PriceProps {
  amount?: number | null;
  originalAmount?: number | null;
  currency?: string;
  size?: PriceSize;
  negotiableText?: string;
  discountBadge?: boolean;
  className?: string;
  id?: string;
}

export function formatPrice(amount: number, currency: string = "VND"): string {
  if (currency === "VND") {
    return new Intl.NumberFormat("vi-VN").format(amount);
  }
  return new Intl.NumberFormat("en-US").format(amount);
}

export function Price({
  amount,
  originalAmount,
  currency = "VND",
  size = "md",
  negotiableText = "Thỏa thuận",
  discountBadge = true,
  className,
  id,
}: PriceProps) {
  const sizeClass = {
    sm: styles.sizeSm,
    md: styles.sizeMd,
    lg: styles.sizeLg,
    xl: styles.sizeXl,
  }[size];

  if (amount === undefined || amount === null) {
    return (
      <span
        id={id}
        className={`${styles.priceContainer} ${sizeClass} ${className || ""}`}
        data-testid="price-negotiable"
      >
        <span className={styles.negotiable}>{negotiableText}</span>
      </span>
    );
  }

  const currencySymbol = currency === "VND" ? "₫" : currency;
  const hasDiscount = Boolean(
    originalAmount && originalAmount > amount && amount > 0
  );

  const discountPercent = hasDiscount && originalAmount
    ? Math.round(((originalAmount - amount) / originalAmount) * 100)
    : 0;

  return (
    <span
      id={id}
      className={`${styles.priceContainer} ${sizeClass} ${className || ""}`}
      data-testid="price-container"
    >
      <span className={styles.currentPrice}>
        <span className={styles.fullPriceText}>
          {formatPrice(amount, currency)} {currencySymbol}
        </span>
        <span>{formatPrice(amount, currency)}</span>{" "}
        <span className={styles.currency}>{currencySymbol}</span>
      </span>

      {hasDiscount && originalAmount && (
        <span className={styles.originalPrice}>
          {formatPrice(originalAmount, currency)} {currencySymbol}
        </span>
      )}

      {hasDiscount && discountBadge && discountPercent > 0 && (
        <span className={styles.discountBadge}>
          -{discountPercent}%
        </span>
      )}
    </span>
  );
}
