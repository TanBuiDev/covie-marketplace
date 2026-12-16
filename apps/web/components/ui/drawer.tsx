"use client";

import {
  useEffect,
  useId,
  useRef,
  useSyncExternalStore,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { X } from "@phosphor-icons/react";
import styles from "./drawer.module.css";

export type DrawerPlacement = "right" | "left" | "bottom" | "top";
export type DrawerSize = "sm" | "md" | "lg" | "xl" | "full";

export interface DrawerProps {
  isOpen: boolean;
  onClose: () => void;
  title?: ReactNode;
  subtitle?: ReactNode;
  placement?: DrawerPlacement;
  size?: DrawerSize;
  width?: string | number;
  height?: string | number;
  footer?: ReactNode;
  closeOnBackdropClick?: boolean;
  closeOnEsc?: boolean;
  showCloseButton?: boolean;
  closeButtonAriaLabel?: string;
  children?: ReactNode;
  className?: string;
  ariaLabel?: string;
}

export function Drawer({
  isOpen,
  onClose,
  title,
  subtitle,
  placement = "right",
  size = "md",
  width,
  height,
  footer,
  closeOnBackdropClick = true,
  closeOnEsc = true,
  showCloseButton = true,
  closeButtonAriaLabel = "Đóng bảng trượt",
  children,
  className,
  ariaLabel,
}: DrawerProps) {
  const mounted = useSyncExternalStore(() => () => {}, () => true, () => false);
  const titleId = useId();
  const drawerRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;

    const previouslyFocused = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusTarget = drawerRef.current;
    if (focusTarget) {
      const focusables = focusTarget.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (focusables.length > 0) {
        focusables[0]?.focus();
      } else {
        focusTarget.focus();
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (closeOnEsc && event.key === "Escape") {
        onCloseRef.current();
        return;
      }
      if (event.key === "Tab" && drawerRef.current) {
        const focusables = drawerRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
      previouslyFocused?.focus?.();
    };
  }, [isOpen, closeOnEsc]);

  if (!isOpen || !mounted) {
    return null;
  }

  const handleBackdropClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (closeOnBackdropClick && event.target === event.currentTarget) {
      onClose();
    }
  };

  const placementClass = {
    right: styles.placementRight,
    left: styles.placementLeft,
    bottom: styles.placementBottom,
    top: styles.placementTop,
  }[placement];

  const sizeClass = {
    sm: styles.sizeSm,
    md: styles.sizeMd,
    lg: styles.sizeLg,
    xl: styles.sizeXl,
    full: styles.sizeFull,
  }[size];

  const customStyle: React.CSSProperties = {};
  if (width && (placement === "left" || placement === "right")) {
    customStyle.width = typeof width === "number" ? `${width}px` : width;
  }
  if (height && (placement === "top" || placement === "bottom")) {
    customStyle.height = typeof height === "number" ? `${height}px` : height;
  }

  const drawerContent = (
    <>
      <div
        className={styles.backdrop}
        onClick={handleBackdropClick}
        data-testid="drawer-backdrop"
      />
      <div
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-label={!title ? ariaLabel : undefined}
        tabIndex={-1}
        style={customStyle}
        className={`${styles.drawer} ${placementClass} ${sizeClass} ${
          className || ""
        }`}
        data-testid="drawer-dialog"
      >
        {placement === "bottom" && (
          <div className={styles.dragHandle} aria-hidden="true" />
        )}

        {(title || showCloseButton) && (
          <header className={styles.header}>
            <div className={styles.titleArea}>
              {title && (
                <h3 id={titleId} className={styles.title}>
                  {title}
                </h3>
              )}
              {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
            </div>

            {showCloseButton && (
              <button
                type="button"
                className={styles.closeButton}
                onClick={onClose}
                aria-label={closeButtonAriaLabel}
                data-testid="drawer-close-button"
              >
                <X size={20} weight="bold" />
              </button>
            )}
          </header>
        )}

        <div className={styles.body}>{children}</div>

        {footer && <footer className={styles.footer}>{footer}</footer>}
      </div>
    </>
  );

  return createPortal(drawerContent, document.body);
}

export function DrawerHeader({
  children,
  className,
  style,
}: {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  return <div className={`${styles.header} ${className || ""}`} style={style}>{children}</div>;
}

export function DrawerBody({
  children,
  className,
  style,
}: {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  return <div className={`${styles.body} ${className || ""}`} style={style}>{children}</div>;
}

export function DrawerFooter({
  children,
  className,
  style,
}: {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  return <div className={`${styles.footer} ${className || ""}`} style={style}>{children}</div>;
}
