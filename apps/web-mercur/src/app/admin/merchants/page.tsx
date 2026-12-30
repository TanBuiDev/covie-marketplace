'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { ColumnDef } from '@tanstack/react-table';
import {
  IconRefresh,
  IconDotsVertical,
  IconEye,
  IconBan,
  IconCheck,
  IconExternalLink,
} from '@tabler/icons-react';
import { toast } from '@/lib/notifications';

import { clientApi } from '@/lib/covie-api';
import { PageHeader } from '@/components/admin-core/page-header';
import { StatCard, type AdminStatItem } from '@/components/admin-core/stat-card';
import { DataTable, SortableHeader } from '@/components/admin-core/data-table';
import {
  AdminErrorBanner,
  AdminStatusBadge,
  AdminTableSkeleton,
  ConfirmReasonDialog,
  extractList,
  formatDateTimeVi,
} from '@/components/admin-core/admin-helpers';
import { Button } from '@/components/admin-core/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/admin-core/ui/tabs';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/admin-core/ui/dropdown-menu';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/admin-core/ui/sheet';
import { Separator } from '@/components/admin-core/ui/separator';

interface AdminMerchantRow {
  id: string;
  name: string;
  slug?: string;
  status?: string;
  merchantStatus?: string;
  moderationStatus?: string;
  createdAt?: string;
  updatedAt?: string;
}

/** Ported from OrbynAdmin src/app/(app)/customers/page.tsx (MIT) */
export default function AdminMerchantsPage() {
  const [merchants, setMerchants] = useState<AdminMerchantRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusTab, setStatusTab] = useState<'ALL' | 'ACTIVE' | 'SUSPENDED'>('ALL');

  const [selected, setSelected] = useState<AdminMerchantRow | null>(null);
  const [actionTarget, setActionTarget] = useState<{
    merchant: AdminMerchantRow;
    mode: 'suspend' | 'restore';
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadMerchants = useCallback(async (manual = false) => {
    setError(null);
    const params = new URLSearchParams({ page: '0', size: '100' });
    if (statusTab !== 'ALL') params.set('status', statusTab);
    const res = await clientApi<unknown>(`/admin/merchants?${params.toString()}`);
    if (res.ok) {
      const parsed = extractList<AdminMerchantRow>(res.data);
      setMerchants(parsed.items);
      setTotal(parsed.total);
      if (manual) toast.success('Đã làm mới danh sách cửa hàng đối tác');
    } else {
      setError(res.error || 'Không thể tải danh sách cửa hàng đối tác.');
    }
    setLoading(false);
  }, [statusTab]);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ page: '0', size: '100' });
    if (statusTab !== 'ALL') params.set('status', statusTab);
    clientApi<unknown>(`/admin/merchants?${params.toString()}`).then((res) => {
      if (!active) return;
      if (res.ok) {
        const parsed = extractList<AdminMerchantRow>(res.data);
        setMerchants(parsed.items);
        setTotal(parsed.total);
        setError(null);
      } else {
        setError(res.error || 'Không thể tải danh sách cửa hàng đối tác.');
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [statusTab]);

  const handleConfirmAction = async (reason: string) => {
    if (!actionTarget) return;
    setSubmitting(true);
    const { merchant, mode } = actionTarget;
    const res = await clientApi(`/admin/merchants/${merchant.id}/${mode}`, {
      method: 'POST',
      body: mode === 'suspend' ? { reason } : undefined,
    });
    setSubmitting(false);
    if (!res.ok) {
      toast.error(res.error || 'Không thể cập nhật trạng thái đối tác.');
      return;
    }
    toast.success(
      mode === 'suspend'
        ? `Đã tạm ngưng đối tác “${merchant.name}”`
        : `Đã khôi phục đối tác “${merchant.name}”`
    );
    setActionTarget(null);
    await loadMerchants();
  };

  const kpis: AdminStatItem[] = useMemo(() => {
    const activeCount = merchants.filter((m) => (m.status || m.merchantStatus) === 'ACTIVE').length;
    const suspendedCount = merchants.filter(
      (m) => (m.status || m.merchantStatus) === 'SUSPENDED'
    ).length;
    const approvedCount = merchants.filter((m) => m.moderationStatus === 'APPROVED').length;
    return [
      {
        label: 'Tổng đối tác',
        value: total.toLocaleString('vi-VN'),
        trend: 'neutral',
        hint: 'Hồ sơ nhà bán & cung cấp dịch vụ trên CoVie',
      },
      {
        label: 'Đang hoạt động',
        value: activeCount.toLocaleString('vi-VN'),
        trend: 'up',
        hint: 'Được phép nhận đơn & báo giá nhu cầu',
      },
      {
        label: 'Đã duyệt kiểm duyệt',
        value: approvedCount.toLocaleString('vi-VN'),
        trend: 'up',
        hint: 'Đạt tiêu chuẩn xác minh gian hàng',
      },
      {
        label: 'Đang tạm ngưng',
        value: suspendedCount.toLocaleString('vi-VN'),
        trend: suspendedCount > 0 ? 'down' : 'neutral',
        hint: 'Đối tác bị hạn chế hiển thị hoặc tạm khóa',
      },
    ];
  }, [merchants, total]);

  const columns: ColumnDef<AdminMerchantRow>[] = useMemo(
    () => [
      {
        accessorKey: 'name',
        header: ({ column }) => <SortableHeader column={column} title="Tên cửa hàng đối tác" />,
        cell: ({ row }) => {
          const m = row.original;
          return (
            <button
              type="button"
              onClick={() => setSelected(m)}
              className="text-left"
            >
              <div className="font-medium text-foreground hover:underline">{m.name}</div>
              {m.slug && <div className="font-mono text-xs text-muted-foreground">/{m.slug}</div>}
            </button>
          );
        },
      },
      {
        accessorKey: 'status',
        header: 'Trạng thái vận hành',
        cell: ({ row }) => (
          <AdminStatusBadge status={row.original.status || row.original.merchantStatus || 'ACTIVE'} />
        ),
      },
      {
        accessorKey: 'moderationStatus',
        header: 'Kiểm duyệt',
        cell: ({ row }) => <AdminStatusBadge status={row.original.moderationStatus || 'APPROVED'} />,
      },
      {
        accessorKey: 'createdAt',
        header: ({ column }) => <SortableHeader column={column} title="Ngày tạo" />,
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground tabular-nums">
            {formatDateTimeVi(row.original.createdAt)}
          </span>
        ),
      },
      {
        id: 'actions',
        enableHiding: false,
        cell: ({ row }) => {
          const m = row.original;
          const st = m.status || m.merchantStatus || 'ACTIVE';
          const isSuspended = st === 'SUSPENDED';
          return (
            <div className="text-right">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon-sm" aria-label="Thao tác đối tác">
                    <IconDotsVertical className="size-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => setSelected(m)}>
                    <IconEye className="size-4" /> Xem hồ sơ đối tác
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href={`/sellers/${m.id}`}>
                      <IconExternalLink className="size-4" /> Mở gian hàng công khai
                    </Link>
                  </DropdownMenuItem>
                  {isSuspended ? (
                    <DropdownMenuItem
                      onSelect={() => setActionTarget({ merchant: m, mode: 'restore' })}
                    >
                      <IconCheck className="size-4" /> Khôi phục hoạt động
                    </DropdownMenuItem>
                  ) : (
                    <DropdownMenuItem
                      variant="destructive"
                      onSelect={() => setActionTarget({ merchant: m, mode: 'suspend' })}
                    >
                      <IconBan className="size-4" /> Tạm ngưng đối tác
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        },
      },
    ],
    []
  );

  return (
    <div className="space-y-6" data-testid="admin-merchants-page">
      <PageHeader
        title="Cửa hàng đối tác"
        description="Quản lý hồ sơ doanh nghiệp, trạng thái xác minh và quyền bán hàng trên CoVie."
      >
        <Button variant="outline" size="sm" asChild>
          <Link href="/admin/shops">Xem điểm bán & chi nhánh</Link>
        </Button>
        <Button variant="outline" size="sm" onClick={() => void loadMerchants(true)}>
          <IconRefresh className="size-4" /> Làm mới
        </Button>
      </PageHeader>

      {error && <AdminErrorBanner message={error} onRetry={() => void loadMerchants(true)} />}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((stat) => (
          <StatCard key={stat.label} stat={stat} />
        ))}
      </div>

      <Tabs
        value={statusTab}
        onValueChange={(v) => setStatusTab(v as 'ALL' | 'ACTIVE' | 'SUSPENDED')}
      >
        <TabsList>
          <TabsTrigger value="ALL">Tất cả</TabsTrigger>
          <TabsTrigger value="ACTIVE">Đang hoạt động</TabsTrigger>
          <TabsTrigger value="SUSPENDED">Đang tạm ngưng</TabsTrigger>
        </TabsList>
      </Tabs>

      {loading ? (
        <AdminTableSkeleton />
      ) : (
        <DataTable
          columns={columns}
          data={merchants}
          searchKey="name"
          searchPlaceholder="Tìm theo tên cửa hàng..."
          emptyMessage="Không có cửa hàng đối tác nào phù hợp."
          columnLabels={{
            name: 'Tên cửa hàng',
            status: 'Trạng thái',
            moderationStatus: 'Kiểm duyệt',
            createdAt: 'Ngày tạo',
          }}
        />
      )}

      <Sheet open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <SheetContent side="right" className="overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{selected?.name}</SheetTitle>
            <SheetDescription>Chi tiết đối tác bán hàng CoVie.</SheetDescription>
          </SheetHeader>
          {selected && (
            <div className="space-y-4 px-4 pb-6 text-sm">
              <div className="flex flex-wrap gap-2">
                <AdminStatusBadge status={selected.status || selected.merchantStatus || 'ACTIVE'} />
                <AdminStatusBadge status={selected.moderationStatus || 'APPROVED'} />
              </div>
              <Separator />
              <dl className="space-y-3">
                <div>
                  <dt className="text-xs text-muted-foreground">ID đối tác</dt>
                  <dd className="font-mono text-xs break-all">{selected.id}</dd>
                </div>
                {selected.slug && (
                  <div>
                    <dt className="text-xs text-muted-foreground">Slug</dt>
                    <dd className="font-mono text-xs">/{selected.slug}</dd>
                  </div>
                )}
                <div>
                  <dt className="text-xs text-muted-foreground">Ngày tham gia</dt>
                  <dd className="tabular-nums">{formatDateTimeVi(selected.createdAt)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Cập nhật gần nhất</dt>
                  <dd className="tabular-nums">{formatDateTimeVi(selected.updatedAt)}</dd>
                </div>
              </dl>
              <div className="flex flex-wrap gap-2 pt-2">
                <Button variant="outline" size="sm" asChild>
                  <Link href={`/sellers/${selected.id}`}>
                    <IconExternalLink className="size-4" /> Mở gian hàng
                  </Link>
                </Button>
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>

      <ConfirmReasonDialog
        open={!!actionTarget}
        onOpenChange={(o) => !o && setActionTarget(null)}
        title={
          actionTarget?.mode === 'suspend'
            ? `Tạm ngưng cửa hàng: ${actionTarget.merchant.name}`
            : `Khôi phục cửa hàng: ${actionTarget?.merchant.name ?? ''}`
        }
        description={
          actionTarget?.mode === 'suspend'
            ? 'Cửa hàng tạm ngưng sẽ ngừng hiển thị tin đăng mới và ghi nhận lý do vào nhật ký kiểm toán.'
            : 'Khôi phục cửa hàng trở lại trạng thái hoạt động bình thường.'
        }
        confirmLabel={actionTarget?.mode === 'suspend' ? 'Xác nhận tạm ngưng' : 'Khôi phục đối tác'}
        confirmVariant={actionTarget?.mode === 'suspend' ? 'destructive' : 'default'}
        requireReason={actionTarget?.mode === 'suspend'}
        loading={submitting}
        onConfirm={handleConfirmAction}
      />
    </div>
  );
}
