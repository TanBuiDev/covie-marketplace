import { type ReactNode } from "react";
import styles from "./page-header.module.css";

export interface PageHeaderProps {
  title: ReactNode;
  eyebrow?: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  badge?: ReactNode;
  actions?: ReactNode;
  breadcrumbs?: ReactNode;
  backButton?: ReactNode;
  className?: string;
  id?: string;
}

export function PageHeader({
  title,
  eyebrow,
  description,
  icon,
  badge,
  actions,
  breadcrumbs,
  backButton,
  className,
  id,
}: PageHeaderProps) {
  return (
    <header id={id} className={`${styles.headerContainer} ${className || ""}`}>
      {breadcrumbs && <nav aria-label="Breadcrumbs" className={styles.breadcrumbs}>{breadcrumbs}</nav>}

      <div className={styles.mainRow}>
        <div className={styles.titleArea}>
          {backButton && <div className={styles.backButton}>{backButton}</div>}
          {icon && <div className={styles.iconWrapper}>{icon}</div>}

          <div className={styles.textGroup}>
            {eyebrow && <span className={styles.eyebrow}>{eyebrow}</span>}
            <div className={styles.titleWithBadge}>
              <h1 className={styles.title}>{title}</h1>
              {badge && <span>{badge}</span>}
            </div>
            {description && <p className={styles.description}>{description}</p>}
          </div>
        </div>

        {actions && <div className={styles.actions}>{actions}</div>}
      </div>
    </header>
  );
}
