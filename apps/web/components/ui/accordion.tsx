"use client";

import { useState, type ReactNode } from "react";
import { CaretDown } from "@phosphor-icons/react";
import styles from "./accordion.module.css";

export interface AccordionItem {
  id: string;
  title: ReactNode;
  content: ReactNode;
  subtitle?: ReactNode;
  icon?: ReactNode;
  defaultOpen?: boolean;
  disabled?: boolean;
}

export interface AccordionProps {
  items: AccordionItem[];
  allowMultiple?: boolean;
  variant?: "separated" | "bordered" | "clean";
  className?: string;
}

export function Accordion({
  items,
  allowMultiple = false,
  variant = "separated",
  className,
}: AccordionProps) {
  const [openIds, setOpenIds] = useState<string[]>(() =>
    items.filter((item) => item.defaultOpen).map((item) => item.id)
  );

  const toggleItem = (id: string) => {
    setOpenIds((prev) => {
      const isOpen = prev.includes(id);
      if (isOpen) {
        return prev.filter((item) => item !== id);
      }
      if (allowMultiple) {
        return [...prev, id];
      }
      return [id];
    });
  };

  const variantClass = {
    separated: styles.variantSeparated,
    bordered: styles.variantBordered,
    clean: styles.variantClean,
  }[variant];

  return (
    <div className={`${styles.accordion} ${variantClass} ${className || ""}`}>
      {items.map((item) => {
        const isOpen = openIds.includes(item.id);
        const buttonId = `accordion-btn-${item.id}`;
        const contentId = `accordion-content-${item.id}`;

        return (
          <div
            key={item.id}
            className={`${styles.item} ${isOpen ? styles.open : ""} ${
              item.disabled ? styles.disabled : ""
            }`}
            data-testid={`accordion-item-${item.id}`}
          >
            <button
              type="button"
              id={buttonId}
              aria-expanded={isOpen}
              aria-controls={contentId}
              disabled={item.disabled}
              onClick={() => toggleItem(item.id)}
              className={styles.trigger}
            >
              <div className={styles.titleArea}>
                {item.icon && <span className={styles.icon}>{item.icon}</span>}
                <div className={styles.textGroup}>
                  <span className={styles.title}>{item.title}</span>
                  {item.subtitle && (
                    <span className={styles.subtitle}>{item.subtitle}</span>
                  )}
                </div>
              </div>

              <CaretDown
                size={18}
                weight="bold"
                className={styles.chevron}
                aria-hidden="true"
              />
            </button>

            {isOpen && (
              <div
                id={contentId}
                role="region"
                aria-labelledby={buttonId}
                className={styles.contentWrapper}
              >
                <div className={styles.content}>{item.content}</div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export interface CollapsibleProps {
  title: ReactNode;
  subtitle?: ReactNode;
  icon?: ReactNode;
  children: ReactNode;
  defaultOpen?: boolean;
  disabled?: boolean;
  variant?: "separated" | "bordered" | "clean";
  className?: string;
  id?: string;
}

export function Collapsible({
  title,
  subtitle,
  icon,
  children,
  defaultOpen = false,
  disabled = false,
  variant = "separated",
  className,
  id = "collapsible",
}: CollapsibleProps) {
  return (
    <Accordion
      items={[
        {
          id,
          title,
          subtitle,
          icon,
          content: children,
          defaultOpen,
          disabled,
        },
      ]}
      variant={variant}
      className={className}
    />
  );
}
