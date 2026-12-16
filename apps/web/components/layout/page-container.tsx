"use client";

import type { ReactNode } from "react";
import { ShieldWarning } from "@phosphor-icons/react";
import { Skeleton } from "@/components/ui/skeleton";
import styles from "./page-container.module.css";

export interface PageContainerProps {
  children: ReactNode;
  isLoading?: boolean;
  access?: boolean;
  accessFallback?: ReactNode;
  pageTitle?: string;
  pageDescription?: string;
  pageHeaderAction?: ReactNode;
  className?: string;
}

/**
 * Ported from 05-kiranism@80255d8 (src/components/layout/page-container.tsx).
 * Note: `access` is a UI presentation guard only; server authorization in Spring Boot
 * remains authoritative.
 */
export function PageContainer({
  children,
  isLoading = false,
  access = true,
  accessFallback,
  pageTitle,
  pageDescription,
  pageHeaderAction,
  className,
}: PageContainerProps) {
  if (!access) {
    return (
      <div role="status" className={styles.forbiddenBox}>
        {accessFallback ?? (
          <>
            <ShieldWarning size={36} weight="duotone" color="var(--covie-danger)" aria-hidden="true" />
            <h2 className={styles.title}>Bạn không có quyền truy cập mục này</h2>
            <p className={styles.description}>
              Vui lòng liên hệ quản trị viên hoặc chuyển sang cửa hàng được cấp quyền.
            </p>
          </>
        )}
      </div>
    );
  }

  const hasHeader = Boolean(pageTitle || pageHeaderAction);

  return (
    <div className={`${styles.container} ${className ?? ""}`}>
      {hasHeader ? (
        <header className={styles.header}>
          <div className={styles.titleGroup}>
            {pageTitle ? <h1 className={styles.title}>{pageTitle}</h1> : null}
            {pageDescription ? <p className={styles.description}>{pageDescription}</p> : null}
          </div>
          {pageHeaderAction ? <div className={styles.actions}>{pageHeaderAction}</div> : null}
        </header>
      ) : null}

      {isLoading ? (
        <div className={styles.skeletonWrap} role="status" aria-label="Đang tải nội dung trang">
          <Skeleton variant="rounded" height={88} />
          <Skeleton variant="rounded" height={320} />
        </div>
      ) : (
        children
      )}
    </div>
  );
}
