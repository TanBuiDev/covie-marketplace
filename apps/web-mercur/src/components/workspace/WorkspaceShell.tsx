'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowLeft, Menu, X } from 'lucide-react';
import { CovieLogo } from '@/components/enterprise/CovieLogo';

export interface WorkspaceNavItem {
  href: string;
  label: string;
  icon: React.ReactNode;
}

interface WorkspaceShellProps {
  roleLabel: string;
  roleTone: 'seller' | 'admin';
  title: string;
  subtitle?: string;
  navItems: WorkspaceNavItem[];
  headerExtra?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * CoVie Role Workspace Shell (OrbynAdmin / Kiranism / shadcn sidebar-07 pattern)
 * Unified under CoVie Approved Brand Foundation v1.1 Emerald & Slate tokens.
 */
export function WorkspaceShell({
  roleLabel,
  roleTone,
  title,
  subtitle,
  navItems,
  headerExtra,
  children,
}: WorkspaceShellProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const badgeClass =
    roleTone === 'admin'
      ? 'bg-[#0F172A] text-white'
      : 'bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0]';

  const navContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div>
        <div className="mb-5 flex flex-col gap-2.5 border-b border-[#F1F5F9] px-2 pb-4">
          <Link href="/" className="inline-flex w-fit items-center">
            <CovieLogo size="sm" />
          </Link>
          <span
            className={`inline-flex w-fit whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-bold ${badgeClass}`}
          >
            {roleLabel}
          </span>
        </div>

        <nav aria-label={`Điều hướng ${roleLabel}`} className="space-y-1">
          {navItems.map((item) => {
            const isExact = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex min-h-[42px] items-center gap-2.5 rounded-xl px-3 text-[14px] font-medium transition-colors duration-150 ${
                  isExact
                    ? 'bg-[#ECFDF5] font-semibold text-[#047857]'
                    : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
                }`}
              >
                <span className="shrink-0">{item.icon}</span>
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="mt-6 border-t border-[#E2E8F0] pt-4">
        <Link
          href="/"
          className="flex min-h-[40px] items-center gap-2 rounded-xl px-3 text-[13px] font-medium text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Về chợ CoVie</span>
        </Link>
      </div>
    </div>
  );

  return (
    <div className="min-h-[75vh] bg-[#F8FAFC]">
      <div className="mercur-container py-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Desktop Sidebar */}
          <aside className="hidden lg:col-span-3 lg:block">
            <div className="sticky top-[92px] rounded-2xl border border-[#E2E8F0] bg-white shadow-xs">
              {navContent}
            </div>
          </aside>

          {/* Mobile Sidebar Trigger */}
          <div className="flex items-center justify-between rounded-2xl border border-[#E2E8F0] bg-white px-4 py-3 lg:hidden">
            <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${badgeClass}`}>
              {roleLabel}
            </span>
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Mở menu quản lý"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#E2E8F0] px-3 text-[13px] font-semibold text-[#0F172A]"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              <span>Danh mục quản lý</span>
            </button>
          </div>

          {mobileOpen && (
            <div className="rounded-2xl border border-[#E2E8F0] bg-white shadow-sm lg:hidden">
              {navContent}
            </div>
          )}

          {/* Main Workspace Area */}
          <main id="main-content" className="min-w-0 lg:col-span-9">
            <div className="mb-6 flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-white p-6">
              <div>
                <h1 className="text-[24px] font-bold tracking-[-0.025em] text-[#0F172A]">
                  {title}
                </h1>
                {subtitle && <p className="mt-1 text-[14px] text-[#475569]">{subtitle}</p>}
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
