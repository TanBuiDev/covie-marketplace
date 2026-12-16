"use client";

import { type ReactNode } from "react";
import {
  CheckCircle,
  WarningCircle,
  ShieldWarning,
  Info,
  X,
} from "@phosphor-icons/react";
import styles from "./toast.module.css";

export type ToastType = "success" | "error" | "warning" | "info";

export interface ToastItem {
  id: string;
  type: ToastType;
  message: ReactNode;
  title?: ReactNode;
  duration?: number;
}

export interface ToastProps {
  id: string;
  type?: ToastType;
  title?: ReactNode;
  message: ReactNode;
  onDismiss: (id: string) => void;
  className?: string;
}

const iconMap = {
  success: <CheckCircle size={18} weight="fill" />,
  error: <WarningCircle size={18} weight="fill" />,
  warning: <ShieldWarning size={18} weight="fill" />,
  info: <Info size={18} weight="fill" />,
};

const typeClassMap = {
  success: styles.toastSuccess,
  error: styles.toastError,
  warning: styles.toastWarning,
  info: styles.toastInfo,
};

export function Toast({
  id,
  type = "info",
  title,
  message,
  onDismiss,
  className,
}: ToastProps) {
  const isAlert = type === "error";

  return (
    <div
      role={isAlert ? "alert" : "status"}
      aria-live={isAlert ? "assertive" : "polite"}
      className={`${styles.toast} ${typeClassMap[type]} ${className || ""}`}
      data-testid={`toast-${type}`}
      data-toast-id={id}
    >
      <div className={styles.iconWrapper} aria-hidden="true">
        {iconMap[type]}
      </div>

      <div className={styles.content}>
        {title && <h4 className={styles.title}>{title}</h4>}
        <div className={styles.message}>{message}</div>
      </div>

      <button
        type="button"
        className={styles.closeButton}
        onClick={() => onDismiss(id)}
        aria-label="Đóng thông báo"
      >
        <X size={16} weight="bold" />
      </button>
    </div>
  );
}

export { ToastProvider, useToast } from "./toast-provider";
