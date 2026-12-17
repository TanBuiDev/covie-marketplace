'use client';

import React from 'react';
import { PageHeader } from '@/components/admin-core/page-header';

/**
 * Compatibility bridge for existing /admin/* pages during Phase 01 while they
 * await full OrbynAdmin DataTable/Card migration in Phase 02. Auth & Sidebar
 * chrome are now exclusively owned by apps/web-mercur/src/app/admin/layout.tsx
 * (OrbynAdminShell).
 */
export function AdminWorkspaceFrame({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-6">
      <PageHeader title={title} description={subtitle}>
        {actions}
      </PageHeader>
      <div>{children}</div>
    </div>
  );
}
