"use client";

import { ArrowDown } from "@phosphor-icons/react/dist/ssr";
import styles from "./load-more-button.module.css";

export interface LoadMoreButtonProps {
  hasMore: boolean;
  loading: boolean;
  onLoadMore: () => void;
  error?: string | null;
  onRetry?: () => void;
  label?: string;
  loadingLabel?: string;
  endLabel?: string;
  showEndMessage?: boolean;
  disabled?: boolean;
  className?: string;
  id?: string;
}

export function LoadMoreButton({
  hasMore,
  loading,
  onLoadMore,
  error,
  onRetry,
  label = "Tải thêm",
  loadingLabel = "Đang tải thêm...",
  endLabel = "Đã tải hết tất cả dữ liệu",
  showEndMessage = true,
  disabled = false,
  className,
  id,
}: LoadMoreButtonProps) {
  if (error) {
    return (
      <div id={id} className={`${styles.container} ${className || ""}`} data-testid="load-more-error">
        <div className={styles.errorBox} role="alert">
          <span>{error}</span>
          <button
            type="button"
            onClick={onRetry || onLoadMore}
            className={styles.retryBtn}
          >
            Thử lại
          </button>
        </div>
      </div>
    );
  }

  if (!hasMore) {
    if (!showEndMessage) return null;
    return (
      <div id={id} className={`${styles.container} ${className || ""}`} data-testid="load-more-ended">
        <p className={styles.endText}>{endLabel}</p>
      </div>
    );
  }

  return (
    <div id={id} className={`${styles.container} ${className || ""}`}>
      <button
        type="button"
        disabled={loading || disabled}
        onClick={onLoadMore}
        aria-busy={loading}
        className={styles.button}
        data-testid="load-more-button"
      >
        {loading ? (
          <>
            <span className={styles.spinner} aria-hidden="true" />
            <span>{loadingLabel}</span>
          </>
        ) : (
          <>
            <span>{label}</span>
            <ArrowDown size={16} weight="bold" aria-hidden="true" />
          </>
        )}
      </button>
    </div>
  );
}
