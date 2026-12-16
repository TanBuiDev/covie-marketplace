"use client";

import Link from "next/link";
import {
  forwardRef,
  type AnchorHTMLAttributes,
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";
import styles from "./button.module.css";

export type ButtonVariant = "primary" | "secondary" | "danger" | "ghost" | "outline";
export type ButtonSize = "sm" | "md" | "lg";

export interface BaseButtonProps {
  /**
   * Phong cách trực quan của nút:
   * - `primary`: Hành động chính (Submit, Lưu, Đăng bán, Thanh toán)
   * - `secondary`: Hành động phụ (Hủy, Đóng, Lọc)
   * - `danger`: Hành động nguy hiểm (Xóa, Thu hồi, Khóa)
   * - `ghost`: Nút phẳng không viền nền (Xem tất cả, Đóng nhanh)
   * - `outline`: Nút viền trong suốt
   * @default "primary"
   */
  variant?: ButtonVariant;
  /**
   * Kích thước chiều cao:
   * - `sm`: 36px (toolbar nhỏ, bảng dữ liệu)
   * - `md`: 44px (chuẩn tối thiểu Touch Target trên Mobile/Tablet)
   * - `lg`: 52px (nút lớn kêu gọi hành động CTA)
   * @default "md"
   */
  size?: ButtonSize;
  /** Giãn rộng toàn bộ 100% chiều ngang container */
  fullWidth?: boolean;
  /** Tự động hiển thị spinner overlay giữ nguyên chiều rộng và khóa nút (aria-busy) */
  loading?: boolean;
  /** Nhãn screen-reader khi đang loading */
  loadingLabel?: string;
  /** Trạng thái vô hiệu hóa nút */
  disabled?: boolean;
  /** Icon hiển thị bên trái văn bản (tự động căn khoảng đệm gap 8px) */
  iconLeft?: ReactNode;
  /** Icon hiển thị bên phải văn bản (tự động căn khoảng đệm gap 8px) */
  iconRight?: ReactNode;
  /** CSS class phụ thêm (nếu cần tinh chỉnh layout ngoài) */
  className?: string;
  children?: ReactNode;
}

export type ButtonAsButton = BaseButtonProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, keyof BaseButtonProps> & {
    href?: undefined;
  };

export type ButtonAsLink = BaseButtonProps &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, keyof BaseButtonProps> & {
    href: string;
  };

export type ButtonProps = ButtonAsButton | ButtonAsLink;

/**
 * UI Primitive chuẩn duy nhất cho nút bấm trong toàn bộ dự án CoVie.
 * Hỗ trợ polymorphic tự động render Next.js `<Link>` khi có `href` và `<button>` khi không có `href`.
 *
 * @example
 * // Nút Submit cơ bản:
 * <Button variant="primary" type="submit" loading={isSubmitting}>Lưu thông tin</Button>
 *
 * // Nút Điều hướng Link:
 * <Button href="/seller/catalog" variant="secondary" iconLeft={<ArrowLeft size={16} />}>Quay lại</Button>
 */
export const Button = forwardRef<HTMLButtonElement | HTMLAnchorElement, ButtonProps>(
  function Button(props, ref) {
    const {
      variant = "primary",
      size = "md",
      fullWidth = false,
      loading = false,
      loadingLabel = "Đang xử lý…",
      iconLeft,
      iconRight,
      className,
      children,
      disabled,
      ...restProps
    } = props;

    const sizeClass =
      size === "sm" ? styles.sizeSm : size === "lg" ? styles.sizeLg : styles.sizeMd;
    const variantClass = styles[variant] ?? styles.primary;

    const combinedClassName = [
      styles.button,
      sizeClass,
      variantClass,
      fullWidth ? styles.fullWidth : "",
      loading ? styles.buttonLoading : "",
      className ?? "",
    ]
      .filter(Boolean)
      .join(" ");

    const content = (
      <>
        {loading ? (
          <span className={styles.spinnerOverlay} aria-hidden="true">
            <span className={styles.spinner} />
          </span>
        ) : null}
        <span className={`${styles.contentInner} ${loading ? styles.contentHidden : ""}`}>
          {iconLeft ? (
            <span className={styles.icon} aria-hidden="true">
              {iconLeft}
            </span>
          ) : null}
          {children}
          {iconRight ? (
            <span className={styles.icon} aria-hidden="true">
              {iconRight}
            </span>
          ) : null}
        </span>
      </>
    );

    if (props.href) {
      const { href, ...linkProps } = restProps as ButtonAsLink;
      return (
        <Link
          ref={ref as React.ForwardedRef<HTMLAnchorElement>}
          href={href}
          className={combinedClassName}
          aria-disabled={disabled || loading ? true : undefined}
          tabIndex={disabled || loading ? -1 : undefined}
          {...linkProps}
        >
          {content}
        </Link>
      );
    }

    const { type = "button", ...buttonProps } = restProps as ButtonAsButton;

    return (
      <>
        <button
          ref={ref as React.ForwardedRef<HTMLButtonElement>}
          type={type}
          disabled={disabled || loading}
          aria-busy={loading ? true : undefined}
          className={combinedClassName}
          {...buttonProps}
        >
          {content}
        </button>
        {loading && loadingLabel ? (
          <span aria-live="polite" className="sr-only">
            {loadingLabel}
          </span>
        ) : null}
      </>
    );
  }
);

Button.displayName = "Button";
