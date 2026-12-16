"use client";

import {
  forwardRef,
  useId,
  useState,
  type ChangeEvent,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";
import styles from "./checkbox.module.css";

export interface CheckboxProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "type"> {
  checked?: boolean;
  defaultChecked?: boolean;
  onChange?: (checked: boolean) => void;
  label?: ReactNode;
  description?: ReactNode;
  error?: string | boolean;
  className?: string;
}

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(
  (
    {
      id: customId,
      name,
      checked: controlledChecked,
      defaultChecked = false,
      onChange,
      disabled = false,
      required = false,
      label,
      description,
      error,
      className,
      ...rest
    },
    ref
  ) => {
    const generatedId = useId();
    const id = customId || generatedId;
    const isControlled = controlledChecked !== undefined;
    const [internalChecked, setInternalChecked] = useState(defaultChecked);

    const isChecked = isControlled ? controlledChecked : internalChecked;

    const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
      if (disabled) return;
      const nextChecked = e.target.checked;
      if (!isControlled) {
        setInternalChecked(nextChecked);
      }
      onChange?.(nextChecked);
    };

    const hasError = Boolean(error);
    const errorMessage = typeof error === "string" ? error : undefined;

    return (
      <label
        htmlFor={id}
        className={`${styles.checkboxContainer} ${
          isChecked ? styles.checked : ""
        } ${disabled ? styles.disabled : ""} ${hasError ? styles.error : ""} ${
          className || ""
        }`}
      >
        <input
          ref={ref}
          type="checkbox"
          id={id}
          name={name}
          checked={isChecked}
          disabled={disabled}
          required={required}
          onChange={handleChange}
          className={styles.hiddenInput}
          aria-invalid={hasError ? "true" : "false"}
          {...rest}
        />
        <div className={styles.checkboxBox} aria-hidden="true">
          {isChecked && (
            <svg
              className={styles.checkIcon}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="20 6 9 17 4 12" />
            </svg>
          )}
        </div>
        {(label || description || errorMessage) && (
          <div className={styles.contentArea}>
            {label && <span className={styles.label}>{label}</span>}
            {description && <span className={styles.description}>{description}</span>}
            {errorMessage && <span className={styles.errorMessage}>{errorMessage}</span>}
          </div>
        )}
      </label>
    );
  }
);

Checkbox.displayName = "Checkbox";
