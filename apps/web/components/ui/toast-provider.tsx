"use client";

import {
  createContext,
  useCallback,
  useContext,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Toast, type ToastItem, type ToastType } from "./toast";
import styles from "./toast.module.css";

export interface ToastOptions {
  title?: ReactNode;
  duration?: number;
}

export interface ToastContextValue {
  showToast: (type: ToastType, message: ReactNode, options?: ToastOptions) => string;
  success: (message: ReactNode, options?: ToastOptions) => string;
  error: (message: ReactNode, options?: ToastOptions) => string;
  warning: (message: ReactNode, options?: ToastOptions) => string;
  info: (message: ReactNode, options?: ToastOptions) => string;
  dismiss: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

let toastCounter = 0;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const mounted = useSyncExternalStore(() => () => {}, () => true, () => false);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (type: ToastType, message: ReactNode, options?: ToastOptions): string => {
      const id = `toast-${++toastCounter}-${Date.now()}`;
      const duration = options?.duration !== undefined ? options.duration : 3500;

      const newToast: ToastItem = {
        id,
        type,
        message,
        title: options?.title,
        duration,
      };

      setToasts((prev) => [...prev, newToast]);

      if (duration > 0) {
        setTimeout(() => {
          dismiss(id);
        }, duration);
      }

      return id;
    },
    [dismiss]
  );

  const success = useCallback(
    (message: ReactNode, options?: ToastOptions) => showToast("success", message, options),
    [showToast]
  );

  const error = useCallback(
    (message: ReactNode, options?: ToastOptions) => showToast("error", message, options),
    [showToast]
  );

  const warning = useCallback(
    (message: ReactNode, options?: ToastOptions) => showToast("warning", message, options),
    [showToast]
  );

  const info = useCallback(
    (message: ReactNode, options?: ToastOptions) => showToast("info", message, options),
    [showToast]
  );

  const contextValue: ToastContextValue = {
    showToast,
    success,
    error,
    warning,
    info,
    dismiss,
  };

  const portalContent =
    mounted && toasts.length > 0 ? (
      <div className={styles.toastContainer} data-testid="toast-container">
        {toasts.map((toast) => (
          <Toast
            key={toast.id}
            id={toast.id}
            type={toast.type}
            title={toast.title}
            message={toast.message}
            onDismiss={dismiss}
          />
        ))}
      </div>
    ) : null;

  return (
    <ToastContext.Provider value={contextValue}>
      {children}
      {portalContent && createPortal(portalContent, document.body)}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);

  if (!context) {
    return {
      showToast: () => "",
      success: () => "",
      error: () => "",
      warning: () => "",
      info: () => "",
      dismiss: () => {},
    };
  }

  return context;
}
