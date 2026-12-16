import type { ComponentPropsWithoutRef, ReactNode } from "react";
import styles from "./two-column-page.module.css";

/**
 * Ported from 01-mercur@fd2167a
 * (packages/vendor/src/components/layout/pages/two-column-page/two-column-page.tsx).
 * Uses responsive `clamp(280px, 28vw, 440px)` sidebar track instead of fixed 440px
 * and omits donor debug JSON/metadata panels in production.
 */
function TwoColumnRoot({
  main,
  sidebar,
  stickySidebar = false,
  className,
}: {
  main: ReactNode;
  sidebar: ReactNode;
  stickySidebar?: boolean;
  className?: string;
}) {
  return (
    <div className={`${styles.root} ${className ?? ""}`}>
      <div className={styles.grid}>
        <div className={styles.main}>{main}</div>
        <div className={`${styles.sidebar} ${stickySidebar ? styles.sidebarSticky : ""}`}>
          {sidebar}
        </div>
      </div>
    </div>
  );
}

function Main({ children, className, ...props }: ComponentPropsWithoutRef<"div">) {
  return (
    <div className={`${styles.main} ${className ?? ""}`} {...props}>
      {children}
    </div>
  );
}

function Sidebar({ children, className, ...props }: ComponentPropsWithoutRef<"div">) {
  return (
    <div className={`${styles.sidebar} ${className ?? ""}`} {...props}>
      {children}
    </div>
  );
}

export const TwoColumnPage = Object.assign(TwoColumnRoot, { Main, Sidebar });
