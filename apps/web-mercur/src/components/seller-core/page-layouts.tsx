'use client';

/**
 * Ported (L0/L1) from Mercur Vendor layout primitives:
 * - packages/vendor/src/components/layout/pages/single-column-page/single-column-page.tsx
 * - packages/vendor/src/components/layout/pages/two-column-page/two-column-page.tsx
 * - packages/dashboard-shared/src/components/common/section/section-row.tsx
 * (MIT, commit fd2167a1a731ec1aadbbb39d68b760add6eda004)
 */

import * as React from 'react';
import { cn } from '@/lib/utils';

export function SingleColumnPage({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={cn('flex w-full min-w-0 flex-col gap-y-4', className)}>{children}</div>;
}

function TwoColumnRoot({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const childrenArray = React.Children.toArray(children);
  const [main, sidebar] = childrenArray;

  return (
    <div className={cn('flex w-full flex-col gap-y-4', className)}>
      <div className="flex w-full flex-col items-start gap-x-5 gap-y-4 xl:grid xl:grid-cols-[minmax(0,_1fr)_400px] 2xl:grid-cols-[minmax(0,_1fr)_440px]">
        <div className="flex w-full min-w-0 flex-col gap-y-4">{main}</div>
        <div className="flex w-full flex-col gap-y-4 xl:mt-0">{sidebar}</div>
      </div>
    </div>
  );
}

function TwoColumnMain({
  children,
  className,
  ...props
}: React.ComponentPropsWithoutRef<'div'>) {
  return (
    <div className={cn('flex w-full min-w-0 flex-col gap-y-4', className)} {...props}>
      {children}
    </div>
  );
}

function TwoColumnSidebar({
  children,
  className,
  ...props
}: React.ComponentPropsWithoutRef<'div'>) {
  return (
    <div
      className={cn('flex w-full max-w-full flex-col gap-y-4 xl:mt-0 xl:max-w-[440px]', className)}
      {...props}
    >
      {children}
    </div>
  );
}

export const TwoColumnPage = Object.assign(TwoColumnRoot, {
  Main: TwoColumnMain,
  Sidebar: TwoColumnSidebar,
});

/** Mercur Container card matching Medusa UI `<Container>` shadow & divide-y cadence */
export function MercurContainer({
  children,
  className,
  ...props
}: React.ComponentPropsWithoutRef<'section'>) {
  return (
    <section className={cn('ms-card overflow-hidden', className)} {...props}>
      {children}
    </section>
  );
}

export function MercurPageHeader({
  title,
  subtitle,
  actions,
  badge,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  badge?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-[22px] font-semibold leading-7 tracking-[-0.015em] text-[var(--ms-fg-base)] sm:text-[24px] sm:leading-8">
            {title}
          </h1>
          {badge}
        </div>
        {subtitle && (
          <p className="mt-1 text-[13px] leading-5 text-[var(--ms-fg-subtle)] sm:text-[14px]">
            {subtitle}
          </p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/** Direct port of Mercur `SectionRow` (`section-row.tsx`) */
export function SectionRow({
  title,
  value,
  actions,
}: {
  title: string;
  value?: React.ReactNode | string | null;
  actions?: React.ReactNode;
}) {
  const isValueString = typeof value === 'string' || !value;

  return (
    <div
      className={cn(
        'grid w-full grid-cols-1 items-center gap-2 px-6 py-4 text-[var(--ms-fg-subtle)] sm:grid-cols-2 sm:gap-4',
        actions && 'sm:grid-cols-[1fr_1fr_auto]'
      )}
    >
      <span className="text-[13px] font-medium leading-5 text-[var(--ms-fg-subtle)]">{title}</span>
      {isValueString ? (
        <span className="whitespace-pre-line text-pretty text-[14px] leading-5 text-[var(--ms-fg-base)]">
          {value ?? '—'}
        </span>
      ) : (
        <div className="flex flex-wrap items-center gap-1.5 text-[14px] text-[var(--ms-fg-base)]">
          {value}
        </div>
      )}
      {actions && <div className="flex items-center justify-end">{actions}</div>}
    </div>
  );
}

export type MercurBadgeTone = 'neutral' | 'green' | 'blue' | 'orange' | 'red' | 'purple';

const TONE_STYLES: Record<MercurBadgeTone, string> = {
  neutral:
    'bg-[var(--ms-tag-neutral-bg)] border-[var(--ms-tag-neutral-border)] text-[var(--ms-tag-neutral-text)]',
  green:
    'bg-[var(--ms-tag-green-bg)] border-[var(--ms-tag-green-border)] text-[var(--ms-tag-green-text)]',
  blue: 'bg-[var(--ms-tag-blue-bg)] border-[var(--ms-tag-blue-border)] text-[var(--ms-tag-blue-text)]',
  orange:
    'bg-[var(--ms-tag-orange-bg)] border-[var(--ms-tag-orange-border)] text-[var(--ms-tag-orange-text)]',
  red: 'bg-[var(--ms-tag-red-bg)] border-[var(--ms-tag-red-border)] text-[var(--ms-tag-red-text)]',
  purple:
    'bg-[var(--ms-tag-purple-bg)] border-[var(--ms-tag-purple-border)] text-[var(--ms-tag-purple-text)]',
};

export function MercurBadge({
  children,
  tone = 'neutral',
  className,
}: {
  children: React.ReactNode;
  tone?: MercurBadgeTone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12px] font-medium leading-4 whitespace-nowrap',
        TONE_STYLES[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

export type MercurButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';
export type MercurButtonSize = 'sm' | 'md';

const BUTTON_VARIANTS: Record<MercurButtonVariant, string> = {
  primary:
    'bg-[var(--ms-brand)] text-white border border-transparent hover:bg-[var(--ms-brand-hover)] shadow-xs',
  secondary:
    'bg-[var(--ms-button-neutral)] text-[var(--ms-fg-base)] border border-[var(--ms-border-strong)] hover:bg-[var(--ms-button-neutral-hover)]',
  danger:
    'bg-[var(--ms-button-danger)] text-white border border-transparent hover:bg-[var(--ms-button-danger-hover)]',
  ghost:
    'bg-transparent text-[var(--ms-fg-subtle)] border border-transparent hover:bg-[var(--ms-bg-subtle-hover)] hover:text-[var(--ms-fg-base)]',
};

const BUTTON_SIZES: Record<MercurButtonSize, string> = {
  sm: 'h-8 px-3 text-[13px] gap-1.5 rounded-md',
  md: 'h-9 px-3.5 text-[13px] gap-2 rounded-md',
};

export function MercurButton({
  variant = 'secondary',
  size = 'md',
  className,
  type = 'button',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: MercurButtonVariant;
  size?: MercurButtonSize;
}) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50',
        BUTTON_VARIANTS[variant],
        BUTTON_SIZES[size],
        className
      )}
      {...props}
    />
  );
}

export function MercurEmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-10 text-center">
      <p className="text-[14px] font-semibold text-[var(--ms-fg-base)]">{title}</p>
      {description && (
        <p className="max-w-md text-[13px] leading-5 text-[var(--ms-fg-subtle)]">{description}</p>
      )}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
