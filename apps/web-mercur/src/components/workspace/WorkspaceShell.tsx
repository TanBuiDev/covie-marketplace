'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowLeft, Menu, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import { BrandLogo } from '@/components/brand/BrandLogo';

export interface WorkspaceNavItem {
  href: string;
  label: string;
  icon: React.ReactNode;
}

interface WorkspaceShellProps {
  roleLabel: string;
  roleTone: 'seller' | 'admin';
  homeHref: string;
  title: string;
  subtitle?: string;
  navItems: WorkspaceNavItem[];
  headerExtra?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * CoVie Role Workspace Shell (OrbynAdmin / Kiranism / shadcn sidebar-07 pattern)
 * Uses official Signature Flow BrandLogo: full lockup when expanded, symbol mark when collapsed.
 */
export function WorkspaceShell({
  roleLabel,
  roleTone,
  homeHref,
  title,
  subtitle,
  navItems,
  headerExtra,
  children,
}: WorkspaceShellProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const badgeClass =
    roleTone === 'admin'
      ? 'bg-[#252824] text-white dark:bg-[#1D2622] dark:border dark:border-[#36453E]'
      : 'bg-[#E6F3EB] text-[#065F46] border border-[#C3E2CB] dark:bg-[#122C21] dark:text-[#6EE7B7] dark:border-[#047857]';

  const renderNavContent = (isCollapsed: boolean) => (
    <div className={`flex h-full flex-col justify-between ${isCollapsed ? 'p-3' : 'p-4'}`}>
      <div>
        <div
          className={`mb-5 flex border-b border-[#DEDAD1] pb-4 ${
            isCollapsed ? 'flex-col items-center gap-3' : 'flex-col gap-2.5 px-1'
          }`}
        >
          <div className={`flex w-full items-center ${isCollapsed ? 'justify-center' : 'justify-between gap-2'}`}>
            <Link
              href={homeHref}
              aria-label={`CoVie ${roleLabel}`}
              data-testid="workspace-brand-link"
              className="inline-flex items-center py-0.5 transition-opacity hover:opacity-90"
            >
              {isCollapsed ? (
                <BrandLogo variant="symbol" size="sm" decorative />
              ) : (
                <BrandLogo variant="full" size="sm" decorative />
              )}
            </Link>

            {!isCollapsed && (
              <button
                type="button"
                onClick={() => setCollapsed(true)}
                data-testid="workspace-sidebar-toggle"
                aria-label="Thu gọn thanh bên"
                title="Thu gọn thanh bên"
                className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#555C54] transition-colors hover:bg-[#F1EEE8] hover:text-[#252824] lg:inline-flex"
              >
                <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          {isCollapsed ? (
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              data-testid="workspace-sidebar-toggle"
              aria-label="Mở rộng thanh bên"
              title="Mở rộng thanh bên"
              className="hidden h-8 w-8 items-center justify-center rounded-lg text-[#555C54] transition-colors hover:bg-[#F1EEE8] hover:text-[#252824] lg:inline-flex"
            >
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : (
            <span
              className={`inline-flex w-fit whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-bold ${badgeClass}`}
            >
              {roleLabel}
            </span>
          )}
        </div>

        <nav aria-label={`Điều hướng ${roleLabel}`} className="space-y-1">
          {navItems.map((item) => {
            const isExact = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                title={isCollapsed ? item.label : undefined}
                aria-label={isCollapsed ? item.label : undefined}
                className={`flex min-h-[42px] items-center rounded-xl text-[14px] font-medium transition-colors duration-150 ${
                  isCollapsed ? 'justify-center px-0' : 'gap-2.5 px-3'
                } ${
                  isExact
                    ? 'bg-[#E6F3EB] font-semibold text-[#065F46] dark:bg-[#122C21] dark:text-[#6EE7B7]'
                    : 'text-[#555C54] hover:bg-[#F1EEE8] hover:text-[#252824] dark:text-[#C7CDC5] dark:hover:bg-[#1D2622]'
                }`}
              >
                <span className="shrink-0">{item.icon}</span>
                {!isCollapsed && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="mt-6 border-t border-[#DEDAD1] pt-4">
        <Link
          href="/"
          title={isCollapsed ? 'Về chợ CoVie' : undefined}
          aria-label={isCollapsed ? 'Về chợ CoVie' : undefined}
          className={`flex min-h-[40px] items-center rounded-xl text-[13px] font-medium text-[#555C54] hover:bg-[#F1EEE8] hover:text-[#252824] ${
            isCollapsed ? 'justify-center px-0' : 'gap-2 px-3'
          }`}
        >
          <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
          {!isCollapsed && <span>Về chợ CoVie</span>}
        </Link>
      </div>
    </div>
  );

  return (
    <div className="min-h-[75vh] bg-[#FAF8F4]" data-covie-workspace={roleTone}>
      <div className="mercur-container py-6">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
          {/* Desktop Collapsible Sidebar */}
          <aside
            data-testid="workspace-sidebar"
            data-collapsed={collapsed ? 'true' : 'false'}
            className={`hidden shrink-0 transition-[width] duration-200 lg:block ${
              collapsed ? 'w-[76px]' : 'w-[264px]'
            }`}
          >
            <div className="sticky top-[92px] rounded-2xl border border-[#DEDAD1] bg-white shadow-xs">
              {renderNavContent(collapsed)}
            </div>
          </aside>

          {/* Mobile Sidebar Trigger */}
          <div className="flex items-center justify-between rounded-2xl border border-[#DEDAD1] bg-white px-4 py-3 lg:hidden">
            <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${badgeClass}`}>
              {roleLabel}
            </span>
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Mở menu quản lý"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#797F75]/60 bg-white px-3 text-[13px] font-semibold text-[#252824] hover:bg-[#F1EEE8]"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              <span>Danh mục quản lý</span>
            </button>
          </div>

          {mobileOpen && (
            <div className="rounded-2xl border border-[#DEDAD1] bg-white shadow-sm lg:hidden">
              {renderNavContent(false)}
            </div>
          )}

          {/* Main Workspace Area */}
          <main id="main-content" className="min-w-0 flex-1">
            <div className="mb-6 flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-[#DEDAD1] bg-white p-6">
              <div>
                <h1 className="covie-type-page text-[#252824]">
                  {title}
                </h1>
                {subtitle && <p className="mt-1 text-[14px] text-[#555C54]">{subtitle}</p>}
              </div>
              {headerExtra}
            </div>

            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
