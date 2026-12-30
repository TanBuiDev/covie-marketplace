'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { IconDownload, IconRefresh, IconShieldLock } from '@tabler/icons-react';
import { toast } from '@/lib/notifications';

import { clientApi, formatVnd } from '@/lib/covie-api';
import { PageHeader } from '@/components/admin-core/page-header';
import { StatCard, type AdminStatItem } from '@/components/admin-core/stat-card';
import { DataTable, SortableHeader } from '@/components/admin-core/data-table';
import {
  AdminEmptyState,
  AdminErrorBanner,
  AdminStatusBadge,
  AdminTableSkeleton,
  formatDateTimeVi,
} from '@/components/admin-core/admin-helpers';
import { Button } from '@/components/admin-core/ui/button';
import { Badge } from '@/components/admin-core/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/admin-core/ui/tabs';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/admin-core/ui/card';

import { PaymentLockCard, type AdminPaymentState } from './payment-lock-card';

interface BillingOverview extends AdminPaymentState {
  collectedVnd?: number;
  paidInvoices?: number;
  pendingInvoices?: number;
  entitledShops?: number;
  reconciliationAlerts?: number;
}

interface BillingSubscription {
  id: string;
  merchantId?: string;
  merchantName?: string;
  planCode?: string;
  status?: string;
  currentPeriodEnd?: string;
}

interface BillingInvoice {
  id: string;
  invoiceNumber?: string;
  merchantId?: string;
  merchantName?: string;
  amountVnd?: number;
  status?: string;
  issuedAt?: string;
  paidAt?: string | null;
}

interface FinanceAssignment {
  userId: string;
  role: string;
  assignedAt?: string;
}

/** Ported from OrbynAdmin src/app/(app)/invoices/page.tsx (MIT) */
export default function AdminBillingPage() {
  const [revision, setRevision] = useState(0);
  const [overview, setOverview] = useState<BillingOverview | null>(null);
  const [subscriptions, setSubscriptions] = useState<BillingSubscription[]>([]);
  const [invoices, setInvoices] = useState<BillingInvoice[]>([]);
  const [financeAccess, setFinanceAccess] = useState<FinanceAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async (manual = false) => {
    setRevision(n => n + 1);
    setError(null);
    const [ovRes, subRes, invRes, finRes] = await Promise.all([
      clientApi<BillingOverview>('/admin/billing/overview'),
      clientApi<BillingSubscription[]>('/admin/billing/subscriptions'),
      clientApi<BillingInvoice[]>('/admin/billing/invoices'),
      clientApi<FinanceAssignment[]>('/admin/billing/finance-access'),
    ]);
    if (ovRes.ok && ovRes.data) setOverview(ovRes.data);
    else { setOverview(null); setError(ovRes.error || 'Không thể tải dữ liệu thanh toán & đối soát.'); }
    if (subRes.ok && Array.isArray(subRes.data)) setSubscriptions(subRes.data);
    if (invRes.ok && Array.isArray(invRes.data)) setInvoices(invRes.data);
    if (finRes.ok && Array.isArray(finRes.data)) setFinanceAccess(finRes.data);
    setLoading(false);
    if (manual && ovRes.ok) toast.success('Đã làm mới dữ liệu thanh toán');
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      clientApi<BillingOverview>('/admin/billing/overview'),
      clientApi<BillingSubscription[]>('/admin/billing/subscriptions'),
      clientApi<BillingInvoice[]>('/admin/billing/invoices'),
      clientApi<FinanceAssignment[]>('/admin/billing/finance-access'),
    ]).then(([ovRes, subRes, invRes, finRes]) => {
      if (!active) return;
      if (ovRes.ok && ovRes.data) setOverview(ovRes.data);
      else { setOverview(null); setError(ovRes.error || 'Không thể tải dữ liệu thanh toán & đối soát.'); }
      if (subRes.ok && Array.isArray(subRes.data)) setSubscriptions(subRes.data);
      if (invRes.ok && Array.isArray(invRes.data)) setInvoices(invRes.data);
      if (finRes.ok && Array.isArray(finRes.data)) setFinanceAccess(finRes.data);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const kpis: AdminStatItem[] = useMemo(
    () => [
      {
        label: 'Doanh thu đã thu',
        value: formatVnd(overview?.collectedVnd ?? 0),
        trend: (overview?.collectedVnd ?? 0) > 0 ? 'up' : 'neutral',
        hint: `${overview?.paidInvoices ?? 0} hóa đơn đã thanh toán`,
      },
      {
        label: 'Hóa đơn chờ thanh toán',
        value: (overview?.pendingInvoices ?? 0).toLocaleString('vi-VN'),
        trend: (overview?.pendingInvoices ?? 0) > 0 ? 'down' : 'neutral',
        hint: 'Hóa đơn đang mở cần theo dõi',
      },
      {
        label: 'Gian hàng có quyền gói',
        value: (overview?.entitledShops ?? 0).toLocaleString('vi-VN'),
        trend: 'up',
        hint: 'Gói cước hoặc quyền tài trợ còn hiệu lực',
      },
      {
        label: 'Cảnh báo đối soát',
        value: (overview?.reconciliationAlerts ?? 0).toLocaleString('vi-VN'),
        badgeText: (overview?.reconciliationAlerts ?? 0) > 0 ? 'Cần kiểm tra' : 'Ổn định',
        trend: (overview?.reconciliationAlerts ?? 0) > 0 ? 'down' : 'up',
        hint: 'Chênh lệch đối soát hóa đơn / cổng thanh toán',
      },
    ],
    [overview]
  );

  const invoiceCols: ColumnDef<BillingInvoice>[] = useMemo(
    () => [
      {
        accessorKey: 'invoiceNumber',
        header: ({ column }) => <SortableHeader column={column} title="Số hóa đơn" />,
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold">
            {row.original.invoiceNumber || row.original.id.slice(0, 8)}
          </span>
        ),
      },
      {
        accessorKey: 'merchantName',
        header: 'Cửa hàng',
        cell: ({ row }) => row.original.merchantName || row.original.merchantId?.slice(0, 8) || '—',
      },
      {
        accessorKey: 'status',
        header: 'Trạng thái',
        cell: ({ row }) => <AdminStatusBadge status={row.original.status} />,
      },
      {
        accessorKey: 'amountVnd',
        header: ({ column }) => <SortableHeader column={column} title="Số tiền" />,
        cell: ({ row }) => (
          <span className="font-semibold tabular-nums">
            {formatVnd(row.original.amountVnd ?? 0)}
          </span>
        ),
      },
      {
        accessorKey: 'issuedAt',
        header: 'Ngày phát hành',
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground tabular-nums">
            {formatDateTimeVi(row.original.issuedAt)}
          </span>
        ),
      },
    ],
    []
  );

  const subCols: ColumnDef<BillingSubscription>[] = useMemo(
    () => [
      {
        accessorKey: 'merchantName',
        header: 'Đối tác',
        cell: ({ row }) =>
          row.original.merchantName || row.original.merchantId?.slice(0, 8) || '—',
      },
      {
        accessorKey: 'planCode',
        header: 'Gói cước',
        cell: ({ row }) => <Badge variant="outline">{row.original.planCode || 'STANDARD'}</Badge>,
      },
      {
        accessorKey: 'status',
        header: 'Trạng thái',
        cell: ({ row }) => <AdminStatusBadge status={row.original.status} />,
      },
      {
        accessorKey: 'currentPeriodEnd',
        header: 'Hết hạn kỳ hiện tại',
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground tabular-nums">
            {formatDateTimeVi(row.original.currentPeriodEnd)}
          </span>
        ),
      },
    ],
    []
  );

  return (
    <div className="space-y-6" data-testid="admin-billing-page">
      <PageHeader
        title="Thanh toán & Đối soát"
        description="Giám sát hóa đơn gói cước đối tác, trạng thái tài trợ quyền lợi và phân quyền tài chính."
      >
        <Button variant="outline" size="sm" onClick={() => void loadAll(true)}>
          <IconRefresh className="size-4" /> Làm mới
        </Button>
        <Button size="sm" asChild>
          <a href="/api/v1/admin/billing/invoices/export" download>
            <IconDownload className="size-4" /> Xuất CSV hóa đơn
          </a>
        </Button>
      </PageHeader>

      {error && <AdminErrorBanner message={error} onRetry={() => void loadAll(true)} />}

      <PaymentLockCard status={overview} revision={revision} onRefresh={loadAll} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((stat) => (
          <StatCard key={stat.label} stat={stat} />
        ))}
      </div>

      {loading ? (
        <AdminTableSkeleton />
      ) : (
        <Tabs defaultValue="invoices">
          <TabsList>
            <TabsTrigger value="invoices">Hóa đơn ({invoices.length})</TabsTrigger>
            <TabsTrigger value="subscriptions">Gói đăng ký ({subscriptions.length})</TabsTrigger>
            <TabsTrigger value="finance-access">
              Phân quyền tài chính ({financeAccess.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="invoices" className="pt-2">
            {invoices.length > 0 ? (
              <DataTable
                columns={invoiceCols}
                data={invoices}
                searchKey="invoiceNumber"
                searchPlaceholder="Tìm theo số hóa đơn..."
                emptyMessage="Chưa có hóa đơn nào."
              />
            ) : (
              <AdminEmptyState
                title="Chưa phát sinh hóa đơn gói cước"
                description="Khi tính năng thu phí gói đối tác được kích hoạt, toàn bộ hóa đơn và trạng thái đối soát sẽ hiển thị tại đây."
              />
            )}
          </TabsContent>

          <TabsContent value="subscriptions" className="pt-2">
            {subscriptions.length > 0 ? (
              <DataTable
                columns={subCols}
                data={subscriptions}
                searchKey="merchantName"
                searchPlaceholder="Tìm theo đối tác..."
                emptyMessage="Chưa có gói đăng ký nào."
              />
            ) : (
              <AdminEmptyState
                title="Chưa có gói đăng ký đang hoạt động"
                description="Danh sách gói cước định kỳ của đối tác bán hàng hiện đang trống."
              />
            )}
          </TabsContent>

          <TabsContent value="finance-access" className="pt-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <IconShieldLock className="size-4" /> Nhân sự có quyền đối soát tài chính
                </CardTitle>
                <CardDescription>
                  Quản trị viên được cấp quyền thực hiện đối soát và tài trợ gói cước
                </CardDescription>
              </CardHeader>
              <CardContent>
                {financeAccess.length > 0 ? (
                  <div className="divide-y divide-border">
                    {financeAccess.map((f) => (
                      <div
                        key={f.userId}
                        className="flex items-center justify-between py-2.5 text-sm"
                      >
                        <span className="font-mono text-xs">{f.userId}</span>
                        <Badge variant="secondary">{f.role}</Badge>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Chưa có phân công riêng (chỉ Quản trị viên chính mặc định).
                  </p>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
