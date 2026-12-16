"use client";

import type { ReactNode } from "react";
import styles from "./seller-empty-card.module.css";

export function SellerEmptyCard({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <section className={`state-card ${styles.emptyCard} ${className ?? ""}`} aria-live="polite">
      {icon ? (
        <div className={styles.iconWrapper} aria-hidden="true">
          {icon}
        </div>
      ) : null}
      <h2 className={styles.title}>{title}</h2>
      {description ? <p className={styles.description}>{description}</p> : null}
      {action ? <div className={`state-card__action ${styles.action}`}>{action}</div> : null}
    </section>
  );
}
