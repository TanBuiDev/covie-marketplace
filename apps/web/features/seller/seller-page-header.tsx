"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import styles from "./seller-page-header.module.css";

export function SellerPageHeader({
  eyebrow,
  title,
  description,
  icon,
  actions,
  badge,
  className,
}: {
  eyebrow?: string;
  title: string;
  description?: ReactNode;
  icon?: ReactNode;
  actions?: ReactNode;
  badge?: ReactNode;
  className?: string;
}) {
  return (
    <PageHeader
      eyebrow={eyebrow}
      title={title}
      description={description}
      icon={icon}
      actions={actions}
      badge={badge}
      className={className}
    />
  );
}

export function SellerHeaderAction({
  href,
  onClick,
  variant = "primary",
  disabled,
  children,
  className,
}: {
  href?: string;
  onClick?: () => void;
  variant?: "primary" | "secondary";
  disabled?: boolean;
  children: ReactNode;
  className?: string;
}) {
  if (href) {
    return (
      <Button href={href} variant={variant} disabled={disabled} className={className}>
        {children}
      </Button>
    );
  }
  return (
    <Button onClick={onClick} variant={variant} disabled={disabled} className={className}>
      {children}
    </Button>
  );
}

export { styles as headerStyles };
