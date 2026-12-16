"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Xác nhận",
  cancelLabel = "Quay lại",
  dangerous = false,
  confirmDisabled = false,
  cancelDisabled = false,
  presentation = "modal",
  onConfirm,
  onCancel,
  children,
}: {
  open: boolean;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  dangerous?: boolean;
  confirmDisabled?: boolean;
  cancelDisabled?: boolean;
  presentation?: "modal" | "seller-page";
  onConfirm: () => void;
  onCancel: () => void;
  children?: ReactNode;
}) {
  const dialogRef = useRef<HTMLElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const onCancelRef = useRef(onCancel);
  const cancelDisabledRef = useRef(cancelDisabled);

  useEffect(() => {
    onCancelRef.current = onCancel;
    cancelDisabledRef.current = cancelDisabled;
  }, [cancelDisabled, onCancel]);

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    cancelRef.current?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (!cancelDisabledRef.current) onCancelRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
      ) ?? []);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      previousFocus?.focus();
    };
  }, [open]);

  if (!open) return null;
  return (
    <div
      className={`dialog-backdrop${presentation === "seller-page" ? " dialog-backdrop--seller-page" : ""}`}
      role="presentation"
      onMouseDown={(event) => {
        if (!cancelDisabled && event.currentTarget === event.target) onCancel();
      }}
    >
      <section
        ref={dialogRef}
        className={`confirm-dialog${presentation === "seller-page" ? " confirm-dialog--seller-page seller-order-action" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby={description ? "confirm-dialog-description" : undefined}
      >
        <h2 id="confirm-dialog-title">{title}</h2>
        {description && <p id="confirm-dialog-description">{description}</p>}
        {children}
        <div className={`dialog-actions${presentation === "seller-page" ? " seller-order-action__footer" : ""}`}>
          <Button
            ref={cancelRef as React.ForwardedRef<HTMLButtonElement>}
            type="button"
            variant="secondary"
            size="md"
            disabled={cancelDisabled}
            onClick={onCancel}
          >
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant={dangerous ? "danger" : "primary"}
            size="md"
            disabled={confirmDisabled}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </div>
      </section>
    </div>
  );
}
