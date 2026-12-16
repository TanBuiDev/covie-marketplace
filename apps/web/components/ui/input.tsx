"use client";

import {
  forwardRef,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { MagnifyingGlass, X } from "@phosphor-icons/react";
import styles from "./input.module.css";

export type InputSize = "sm" | "md" | "lg";
export type InputRadius = "sm" | "md" | "lg" | "full";

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "size"> {
  /** Nhãn mô tả trường nhập liệu */
  label?: string;
  /** Gợi ý trợ giúp dưới ô nhập liệu */
  hint?: string;
  /** Thông báo lỗi hoặc boolean biểu thị lỗi */
  error?: string | boolean;
  /** Kích thước chiều cao: sm (34px), md (40px chuẩn), lg (48px) */
  size?: InputSize;
  /** Độ bo góc: sm (6px), md (10px), lg (12px chuẩn), full (viên thuốc) */
  radius?: InputRadius;
  /** Icon hoặc phần tử hiển thị bên trái */
  iconLeft?: ReactNode;
  /** Bí danh cho iconLeft */
  leftIcon?: ReactNode;
  /** Icon hoặc phần tử hiển thị bên phải */
  iconRight?: ReactNode;
  /** Bí danh cho iconRight */
  rightIcon?: ReactNode;
  /** Hiển thị nút xóa nhanh nội dung khi có dữ liệu */
  clearable?: boolean;
  /** Hàm callback khi người dùng bấm nút xóa nhanh */
  onClear?: () => void;
  /** Giãn rộng 100% container */
  fullWidth?: boolean;
  /** Class tùy biến cho wrapper bên ngoài */
  containerClassName?: string;
  /** Class tùy biến cho khung viền input */
  wrapperClassName?: string;
  /** Class tùy biến cho thẻ input trực tiếp (thay thế hoặc bổ sung className) */
  inputClassName?: string;
}

/**
 * Component Input chuẩn dùng chung cho toàn bộ hệ thống CoVie (Admin, Seller, Buyer).
 */
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  {
    label,
    hint,
    error,
    size = "md",
    radius = "lg",
    iconLeft,
    leftIcon,
    iconRight,
    rightIcon,
    clearable = false,
    onClear,
    fullWidth = true,
    containerClassName = "",
    wrapperClassName = "",
    inputClassName = "",
    className = "",
    id,
    disabled = false,
    required = false,
    value: controlledValue,
    defaultValue,
    onChange,
    onKeyDown,
    type = "text",
    ...restProps
  },
  ref
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = typeof error === "string" ? `${inputId}-error` : undefined;

  const innerRef = useRef<HTMLInputElement>(null);
  const combinedRef = (node: HTMLInputElement | null) => {
    (innerRef as { current: HTMLInputElement | null }).current = node;
    if (typeof ref === "function") {
      ref(node);
    } else if (ref) {
      (ref as { current: HTMLInputElement | null }).current = node;
    }
  };

  const [uncontrolledValue, setUncontrolledValue] = useState(defaultValue ?? "");
  const isControlled = controlledValue !== undefined;
  const currentValue = isControlled ? controlledValue : uncontrolledValue;
  const hasValue = String(currentValue ?? "").length > 0;

  function handleChange(e: ChangeEvent<HTMLInputElement>) {
    if (!isControlled) {
      setUncontrolledValue(e.target.value);
    }
    onChange?.(e);
  }

  function handleClear() {
    if (!isControlled) {
      setUncontrolledValue("");
    }
    onClear?.();

    if (innerRef.current) {
      innerRef.current.value = "";
      // Dispatch synthetic change event to maintain test & form compatibility
      const event = new Event("change", { bubbles: true });
      innerRef.current.dispatchEvent(event);
      innerRef.current.focus();
    }
  }

  const sizeClass =
    size === "sm" ? styles.sizeSm : size === "lg" ? styles.sizeLg : styles.sizeMd;
  const radiusClass =
    radius === "sm"
      ? styles.radiusSm
      : radius === "md"
      ? styles.radiusMd
      : radius === "full"
      ? styles.radiusFull
      : styles.radiusLg;

  const effectiveIconLeft = iconLeft ?? leftIcon;
  const effectiveIconRight = iconRight ?? rightIcon;

  return (
    <div
      className={`${styles.container} ${fullWidth ? styles.fullWidth : ""} ${containerClassName}`}
    >
      {label && (
        <div className={styles.labelContainer}>
          <label htmlFor={inputId} className={styles.label}>
            {label}
          </label>
          {required && (
            <span className={styles.requiredStar} aria-hidden="true">
              *
            </span>
          )}
        </div>
      )}

      <div
        className={`${styles.inputWrapper} ${sizeClass} ${radiusClass} ${
          error ? styles.hasError : ""
        } ${disabled ? styles.isDisabled : ""} ${wrapperClassName}`}
      >
        {effectiveIconLeft && <span className={styles.iconLeft}>{effectiveIconLeft}</span>}

        <input
          ref={combinedRef}
          id={inputId}
          type={type}
          disabled={disabled}
          required={required}
          value={controlledValue}
          defaultValue={defaultValue}
          onChange={handleChange}
          onKeyDown={onKeyDown}
          aria-invalid={Boolean(error)}
          aria-describedby={
            [errorId, hintId].filter(Boolean).join(" ") || undefined
          }
          className={`${styles.input} ${inputClassName ? `${inputClassName} ` : ""}${className}`.trim()}
          {...restProps}
        />

        {clearable && hasValue && !disabled && (
          <button
            type="button"
            className={styles.clearButton}
            onClick={handleClear}
            aria-label="Xóa nội dung nhập"
            tabIndex={-1}
          >
            <X size={14} weight="bold" />
          </button>
        )}

        {effectiveIconRight && <span className={styles.iconRight}>{effectiveIconRight}</span>}
      </div>

      {typeof error === "string" && (
        <p id={errorId} className={styles.errorMessage} role="alert">
          {error}
        </p>
      )}

      {!error && hint && (
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
      )}
    </div>
  );
});

export interface SearchInputProps extends Omit<InputProps, "type"> {
  /** Callback khi người dùng nhấn Enter để tìm kiếm */
  onSearch?: (value: string) => void;
}

/**
 * Component SearchInput chuẩn hóa với biểu tượng kính lúp, hỗ trợ nút xóa nhanh và phím Enter.
 */
export const SearchInput = forwardRef<HTMLInputElement, SearchInputProps>(
  function SearchInput(
    {
      iconLeft = <MagnifyingGlass size={16} />,
      clearable = true,
      placeholder = "Tìm kiếm...",
      onKeyDown,
      onSearch,
      ...restProps
    },
    ref
  ) {
    function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
      if (e.key === "Enter" && onSearch) {
        e.preventDefault();
        onSearch((e.target as HTMLInputElement).value);
      }
      onKeyDown?.(e);
    }

    return (
      <Input
        ref={ref}
        type="search"
        iconLeft={iconLeft}
        clearable={clearable}
        placeholder={placeholder}
        onKeyDown={handleKeyDown}
        {...restProps}
      />
    );
  }
);
