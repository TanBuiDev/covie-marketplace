"use client";

import {
  useId,
  useRef,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import styles from "./radio-group.module.css";

export interface RadioOption {
  value: string;
  label: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  badge?: ReactNode;
  disabled?: boolean;
  ariaLabel?: string;
}

export type RadioGroupVariant = "simple" | "cards";
export type RadioGroupDirection = "vertical" | "horizontal";

export interface RadioGroupProps {
  name: string;
  value: string;
  onChange: (value: string) => void;
  options: RadioOption[];
  variant?: RadioGroupVariant;
  direction?: RadioGroupDirection;
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
}

export function RadioGroup({
  name,
  value,
  onChange,
  options,
  variant = "simple",
  direction = "vertical",
  disabled = false,
  className,
  ariaLabel,
}: RadioGroupProps) {
  const groupRef = useRef<HTMLDivElement>(null);
  const baseId = useId();

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const enabledOptions = options.filter((opt) => !opt.disabled && !disabled);
    const currentIndex = enabledOptions.findIndex((opt) => opt.value === value);

    if (currentIndex === -1) return;

    let targetOption: RadioOption | undefined;

    switch (e.key) {
      case "ArrowDown":
      case "ArrowRight":
        e.preventDefault();
        targetOption = enabledOptions[(currentIndex + 1) % enabledOptions.length];
        break;
      case "ArrowUp":
      case "ArrowLeft":
        e.preventDefault();
        targetOption =
          enabledOptions[
            (currentIndex - 1 + enabledOptions.length) % enabledOptions.length
          ];
        break;
      default:
        break;
    }

    if (targetOption) {
      onChange(targetOption.value);
      const targetInput = groupRef.current?.querySelector<HTMLInputElement>(
        `input[value="${targetOption.value}"]`
      );
      targetInput?.focus();
    }
  };

  const directionClass =
    direction === "horizontal"
      ? styles.directionHorizontal
      : styles.directionVertical;

  const variantClass =
    variant === "cards" ? styles.variantCards : styles.variantSimple;

  return (
    <div
      ref={groupRef}
      role="radiogroup"
      aria-label={ariaLabel}
      onKeyDown={handleKeyDown}
      className={`${styles.radiogroup} ${directionClass} ${variantClass} ${
        className || ""
      }`}
    >
      {options.map((option, index) => {
        const isChecked = option.value === value;
        const isDisabled = Boolean(disabled || option.disabled);
        const optionId = `${baseId}-opt-${index}`;

        return (
          <label
            key={option.value}
            htmlFor={optionId}
            data-radio-value={option.value}
            className={`${styles.radioItem} ${isChecked ? styles.checked : ""} ${
              isDisabled ? styles.disabled : ""
            }`}
          >
            <input
              type="radio"
              id={optionId}
              name={name}
              value={option.value}
              aria-label={option.ariaLabel}
              checked={isChecked}
              disabled={isDisabled}
              onChange={() => !isDisabled && onChange(option.value)}
              className={styles.hiddenInput}
            />

            {variant === "cards" && option.icon && (
              <div className={styles.iconWrapper} aria-hidden="true">
                {option.icon}
              </div>
            )}

            <div className={styles.radioCircle} aria-hidden="true">
              <span className={styles.radioDot} />
            </div>

            <div className={styles.contentArea}>
              <div className={styles.labelRow}>
                <span className={styles.label}>{option.label}</span>
                {option.badge && <span>{option.badge}</span>}
              </div>

              {option.description && (
                <span className={styles.description}>{option.description}</span>
              )}
            </div>
          </label>
        );
      })}
    </div>
  );
}
