"use client";

import {
  useRef,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import styles from "./tabs.module.css";

export interface TabItem {
  key: string;
  label: ReactNode;
  count?: number;
  icon?: ReactNode;
  disabled?: boolean;
}

export type TabsVariant = "segmented" | "underline" | "pills";
export type TabsSize = "sm" | "md" | "lg";

export interface TabsProps {
  items: TabItem[];
  value: string;
  onChange: (key: string) => void;
  variant?: TabsVariant;
  size?: TabsSize;
  fullWidth?: boolean;
  className?: string;
  ariaLabel?: string;
}

export function Tabs({
  items,
  value,
  onChange,
  variant = "segmented",
  size = "md",
  fullWidth = false,
  className,
  ariaLabel,
}: TabsProps) {
  const tablistRef = useRef<HTMLDivElement>(null);

  const variantClass = {
    segmented: styles.variantSegmented,
    underline: styles.variantUnderline,
    pills: styles.variantPills,
  }[variant];

  const sizeClass = {
    sm: styles.sizeSm,
    md: styles.sizeMd,
    lg: styles.sizeLg,
  }[size];

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const enabledItems = items.filter((item) => !item.disabled);
    const currentIndex = enabledItems.findIndex((item) => item.key === value);

    if (currentIndex === -1) return;

    let targetItem: TabItem | undefined;

    switch (event.key) {
      case "ArrowRight":
      case "ArrowDown":
        event.preventDefault();
        targetItem = enabledItems[(currentIndex + 1) % enabledItems.length];
        break;
      case "ArrowLeft":
      case "ArrowUp":
        event.preventDefault();
        targetItem =
          enabledItems[(currentIndex - 1 + enabledItems.length) % enabledItems.length];
        break;
      case "Home":
        event.preventDefault();
        targetItem = enabledItems[0];
        break;
      case "End":
        event.preventDefault();
        targetItem = enabledItems[enabledItems.length - 1];
        break;
      default:
        break;
    }

    if (targetItem) {
      onChange(targetItem.key);
      const targetButton = tablistRef.current?.querySelector<HTMLButtonElement>(
        `[data-tab-key="${targetItem.key}"]`
      );
      targetButton?.focus();
    }
  };

  return (
    <div
      ref={tablistRef}
      role="tablist"
      aria-label={ariaLabel}
      onKeyDown={handleKeyDown}
      className={`${styles.tablist} ${variantClass} ${sizeClass} ${
        fullWidth ? styles.fullWidth : ""
      } ${className || ""}`}
    >
      {items.map((item) => {
        const isActive = item.key === value;
        return (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={isActive}
            aria-controls={`tabpanel-${item.key}`}
            id={`tab-${item.key}`}
            data-tab-key={item.key}
            tabIndex={isActive ? 0 : -1}
            disabled={item.disabled}
            onClick={() => !item.disabled && onChange(item.key)}
            className={`${styles.tab} ${isActive ? styles.active : ""}`}
          >
            {item.icon && <span className={styles.tabIcon}>{item.icon}</span>}
            <span>{item.label}</span>
            {item.count !== undefined && (
              <span className={styles.tabCount}>{item.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
