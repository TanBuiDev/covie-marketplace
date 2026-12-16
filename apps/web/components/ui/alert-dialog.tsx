"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { WarningCircle, ShieldWarning, Info, CheckCircle, X } from "@phosphor-icons/react";
import { Button } from "./button";
import styles from "./alert-dialog.module.css";

export type AlertDialogVariant = "error" | "warning" | "info" | "success";

export interface AlertDialogProps {
  open: boolean;
  title: string;
  description?: string;
  variant?: AlertDialogVariant;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm?: () => void;
  confirmLoading?: boolean;
  onClose: () => void;
  children?: ReactNode;
}

export function AlertDialog({
  open,
  title,
  description,
  variant = "error",
  confirmLabel = "Đã hiểu",
  cancelLabel,
  onConfirm,
  confirmLoading = false,
  onClose,
  children,
}: AlertDialogProps) {
  const confirmButtonRef = useRef<HTMLButtonElement | HTMLAnchorElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    confirmButtonRef.current?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onCloseRef.current();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      previousFocus?.focus();
    };
  }, [open]);

  if (!open) return null;

  const renderIcon = () => {
    switch (variant) {
      case "error":
        return <WarningCircle size={28} weight="duotone" />;
      case "warning":
        return <ShieldWarning size={28} weight="duotone" />;
      case "info":
        return <Info size={28} weight="duotone" />;
      case "success":
        return <CheckCircle size={28} weight="duotone" />;
    }
  };

  const iconBoxClass = (() => {
    switch (variant) {
      case "error":
        return styles.iconBoxError;
      case "warning":
        return styles.iconBoxWarning;
      case "info":
        return styles.iconBoxInfo;
      case "success":
        return styles.iconBoxSuccess;
    }
  })();

  const confirmButtonClass = (() => {
    switch (variant) {
      case "error":
        return styles.confirmButtonError;
      case "warning":
        return styles.confirmButtonWarning;
      case "info":
        return styles.confirmButtonInfo;
      case "success":
        return styles.confirmButtonSuccess;
    }
  })();

  return (
    <div
      className={styles.backdrop}
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && !confirmLoading) onClose();
      }}
    >
      <section
        className={styles.dialog}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="alert-dialog-title"
        aria-describedby={description ? "alert-dialog-description" : undefined}
      >
        <div className={styles.header}>
          <div className={`${styles.iconBox} ${iconBoxClass}`}>{renderIcon()}</div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className={styles.closeButton}
            onClick={onClose}
            disabled={confirmLoading}
            aria-label="Đóng thông báo"
          >
            <X size={20} weight="bold" />
          </Button>
        </div>

        <div className={styles.body}>
          <h2 id="alert-dialog-title" className={styles.title}>
            {title}
          </h2>
          {description ? (
            <p id="alert-dialog-description" className={styles.description}>
              {description}
            </p>
          ) : null}
          {children}
        </div>

        <div className={styles.footer}>
          <div className={cancelLabel ? styles.footerActions : undefined}>
            {cancelLabel ? (
              <Button
                type="button"
                variant="secondary"
                size="md"
                disabled={confirmLoading}
                onClick={onClose}
              >
                {cancelLabel}
              </Button>
            ) : null}
            <Button
              ref={confirmButtonRef}
              type="button"
              variant={variant === "error" ? "danger" : "primary"}
              size="md"
              fullWidth={!cancelLabel}
              loading={confirmLoading}
              className={`${styles.confirmButton} ${confirmButtonClass}`}
              onClick={() => {
                if (onConfirm) {
                  onConfirm();
                } else {
                  onClose();
                }
              }}
            >
              {confirmLabel}
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}

