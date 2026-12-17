'use client';

/**
 * Ported (L1) from Mercur packages/vendor/src/components/layout/nav-item/nav-item.tsx
 * (MIT, commit fd2167a1a731ec1aadbbb39d68b760add6eda004).
 * Uses Next.js `Link` + `usePathname` and Radix Tooltip for collapsed icon-rail hints.
 */

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Tooltip as RadixTooltip } from 'radix-ui';
import { cn } from '@/lib/utils';
import { SIDEBAR_RAIL_FADE, useSellerSidebar } from './sidebar-provider';

export interface SellerNavItemProps {
  icon?: React.ReactNode;
  label: string;
  to: string;
  isSetting?: boolean;
}

export function SellerNavItem({ icon, label, to, isSetting = false }: SellerNavItemProps) {
  const pathname = usePathname() || '/seller';
  const { state, setMobile } = useSellerSidebar();

  const isActive =
    to === '/seller'
      ? pathname === '/seller'
      : pathname === to || pathname.startsWith(`${to}/`);

  const linkNode = (
    <Link
      href={to}
      onClick={() => setMobile(false)}
      data-testid={`seller-nav-link-${to.replace(/\//g, '-').replace(/^-/, '')}`}
      aria-current={isActive ? 'page' : undefined}
      className={cn(
        'flex items-center gap-x-2.5 rounded-md py-1.5 pl-1.5 pr-2.5 text-[14px] font-medium leading-5 transition-colors duration-150 outline-none',
        isSetting && 'pl-2',
        isActive ? 'ms-nav-active font-semibold' : 'ms-nav-idle'
      )}
    >
      {icon && (
        <span
          className={cn(
            'flex size-6 shrink-0 items-center justify-center [&>svg]:size-[16px]',
            isActive ? 'text-[var(--ms-nav-active-fg)]' : 'text-[var(--ms-fg-subtle)]'
          )}
          aria-hidden="true"
        >
          {icon}
        </span>
      )}
      <span className={cn('shrink-0 truncate whitespace-nowrap', SIDEBAR_RAIL_FADE)}>{label}</span>
    </Link>
  );

  return (
    <div
      className="px-3"
      data-testid={`seller-nav-item-${to.replace(/\//g, '-').replace(/^-/, '')}`}
    >
      {state === 'collapsed' ? (
        <RadixTooltip.Root delayDuration={0}>
          <RadixTooltip.Trigger asChild>{linkNode}</RadixTooltip.Trigger>
          <RadixTooltip.Portal>
            <RadixTooltip.Content
              side="right"
              sideOffset={8}
              collisionPadding={8}
              data-mercur-seller-portal=""
              data-testid="seller-rail-tooltip"
              className="ms-tooltip z-[65] rounded-md px-2.5 py-1.5 text-[12px] font-medium text-[var(--ms-fg-base)]"
            >
              {label}
            </RadixTooltip.Content>
          </RadixTooltip.Portal>
        </RadixTooltip.Root>
      ) : (
        linkNode
      )}
    </div>
  );
}
