"use client";

import {
  useId,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import styles from "./checkbox.module.css";

export type SwitchSize = "sm" | "md";

export interface SwitchProps {
  id?: string;
  name?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  label?: ReactNode;
  description?: ReactNode;
  size?: SwitchSize;
  className?: string;
  ariaLabel?: string;
}

export function Switch({
  id: customId,
  name,
  checked,
  onChange,
  disabled = false,
  label,
  description,
  size = "md",
  className,
  ariaLabel,
}: SwitchProps) {
  const generatedId = useId();
  const id = customId || generatedId;

  const handleToggle = () => {
    if (!disabled) {
      onChange(!checked);
    }
  };

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      onChange(!checked);
    }
  };

  const sizeClass = size === "sm" ? styles.switchSm : styles.switchMd;

  return (
    <div
      className={`${styles.switchContainer} ${sizeClass} ${
        checked ? styles.switchActive : ""
      } ${disabled ? styles.disabled : ""} ${className || ""}`}
    >
      <button
        type="button"
        role="switch"
        id={id}
        name={name}
        aria-checked={checked}
        aria-label={ariaLabel || (typeof label === "string" ? label : undefined)}
        disabled={disabled}
        onClick={handleToggle}
        onKeyDown={handleKeyDown}
        className={styles.switchTrack}
      >
        <span className={styles.switchThumb} aria-hidden="true" />
      </button>

      {(label || description) && (
        <label
          htmlFor={id}
          className={styles.contentArea}
          onClick={handleToggle}
          style={{ cursor: disabled ? "not-allowed" : "pointer" }}
        >
          {label && <span className={styles.label}>{label}</span>}
          {description && <span className={styles.description}>{description}</span>}
        </label>
      )}
    </div>
  );
}
