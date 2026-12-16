"use client";

import { useState, type ReactNode } from "react";
import {
  Info,
  ShieldWarning,
  WarningCircle,
  CheckCircle,
  X,
} from "@phosphor-icons/react/dist/ssr";
import styles from "./alert.module.css";

export type AlertTone = "info" | "warning" | "error" | "success";
export type AlertVariant = "subtle" | "bordered";

export interface AlertProps {
  children: ReactNode;
  tone?: AlertTone;
  variant?: AlertVariant;
  title?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  closable?: boolean;
  onClose?: () => void;
  className?: string;
  id?: string;
}

const defaultIcons: Record<AlertTone, ReactNode> = {
  info: <Info size={20} weight="fill" />,
  warning: <ShieldWarning size={20} weight="fill" />,
  error: <WarningCircle size={20} weight="fill" />,
  success: <CheckCircle size={20} weight="fill" />,
};

const toneClassMap: Record<AlertVariant, Record<AlertTone, string | undefined>> = {
  subtle: {
    info: styles.subtleInfo,
    warning: styles.subtleWarning,
    error: styles.subtleError,
    success: styles.subtleSuccess,
  },
  bordered: {
    info: styles.borderedInfo,
    warning: styles.borderedWarning,
    error: styles.borderedError,
    success: styles.borderedSuccess,
  },
};

export function Alert({
  children,
  tone = "info",
  variant = "subtle",
  title,
  icon,
  action,
  closable = false,
  onClose,
  className,
  id,
}: AlertProps) {
  const [closed, setClosed] = useState(false);

  if (closed) {
    return null;
  }

  const handleClose = () => {
    setClosed(true);
    onClose?.();
  };

  const isCritical = tone === "error" || tone === "warning";
  const toneClass = toneClassMap[variant]?.[tone] || styles.subtleInfo;

  return (
    <div
      id={id}
      role={isCritical ? "alert" : "status"}
      aria-live={isCritical ? "assertive" : "polite"}
      className={`${styles.alert} ${toneClass} ${className || ""}`}
      data-testid={`alert-${tone}`}
    >
      <div className={styles.iconWrapper} aria-hidden="true">
        {icon !== undefined ? icon : defaultIcons[tone]}
      </div>

      <div className={styles.content}>
        {title && <h5 className={styles.title}>{title}</h5>}
        <div className={styles.description}>{children}</div>
        {action && <div className={styles.action}>{action}</div>}
      </div>

      {closable && (
        <button
          type="button"
          onClick={handleClose}
          className={styles.closeButton}
          aria-label="Đóng cảnh báo"
          data-testid="alert-close-btn"
        >
          <X size={16} weight="bold" />
        </button>
      )}
    </div>
  );
}
