'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { ColumnDef } from '@tanstack/react-table';
import { IconRefresh, IconEye, IconExternalLink } from '@tabler/icons-react';
import { toast } from '@/lib/notifications';

import { clientApi } from '@/lib/covie-api';
import { PageHeader } from '@/components/admin-core/page-header';
import { StatCard, type AdminStatItem } from '@/components/admin-core/stat-card';
import { DataTable, SortableHeader } from '@/components/admin-core/data-table';
import {
  AdminErrorBanner,
  AdminStatusBadge,
  AdminTableSkeleton,
  extractList,
  formatDateTimeVi,
} from '@/components/admin-core/admin-helpers';
import { Button } from '@/components/admin-core/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/admin-core/ui/sheet';
import { Separator } from '@/components/admin-core/ui/separator';

interface AdminNeedRow {
  id: string;
  buyerDisplayName?: string;
  needType?: string;
  categoryName?: string;
  title: string;
  requestedQuantity?: number;
  locationAreaName?: string;
  searchRadiusMeters?: number;
  status?: string;
  createdAt?: string;
}

/** Composed with OrbynAdmin Core DataTable + Sheet for CoVie Need Marketplace */
export default function AdminNeedsPage() {
  const [needs, setNeeds] = useState<AdminNeedRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<AdminNeedRow | null>(null);

  const loadNeeds = useCallback(async (manual = false) => {
    setError(null);
    const res = await clientApi<unknown>('/admin/need-requests?page=0&size=100');
    if (res.ok) {
      const parsed = extractList<AdminNeedRow>(res.data);
      setNeeds(parsed.items);
      setTotal(parsed.total);
      if (manual) toast.success('Đã làm mới danh sách nhu cầu tìm mua');
    } else {
      setError(res.error || 'Không thể tải danh sách nhu cầu tìm mua.');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    clientApi<unknown>('/admin/need-requests?page=0&size=100').then((res) => {
      if (!active) return;
      if (res.ok) {
        const parsed = extractList<AdminNeedRow>(res.data);
        setNeeds(parsed.items);
        setTotal(parsed.total);
        setError(null);
      } else {
        setError(res.error || 'Không thể tải danh sách nhu cầu tìm mua.');
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const kpis: AdminStatItem[] = useMemo(() => {
    const open = needs.filter((n) => n.status === 'OPEN' || n.status === 'ACTIVE').length;
    const product = needs.filter((n) => n.needType === 'PRODUCT').length;
    const service = needs.filter((n) => n.needType === 'SERVICE').length;
    return [
      {
        label: 'Tổng nhu cầu đăng tải',
        value: total.toLocaleString('vi-VN'),
        trend: 'neutral',
        hint: 'Yêu cầu tìm mua & đặt dịch vụ quanh khu vực',
      },
      {
        label: 'Đang mở nhận báo giá',
        value: open.toLocaleString('vi-VN'),
        trend: 'up',
        hint: 'Đối tác địa phương có thể gửi báo giá',
      },
      {
        label: 'Nhu cầu sản phẩm',
        value: product.toLocaleString('vi-VN'),
        trend: 'neutral',
        hint: 'Tìm nguồn hàng / đặc sản / đồ dùng',
      },
      {
        label: 'Nhu cầu dịch vụ',
        value: service.toLocaleString('vi-VN'),
        trend: 'neutral',
        hint: 'Tìm thợ / dịch vụ tận nơi theo bán kính',
      },
    ];
  }, [needs, total]);

  const columns: ColumnDef<AdminNeedRow>[] = useMemo(
    () => [
      {
        accessorKey: 'title',
        header: ({ column }) => <SortableHeader column={column} title="Tiêu đề nhu cầu" />,
        cell: ({ row }) => {
          const n = row.original;
          return (
            <button type="button" onClick={() => setSelected(n)} className="text-left">
              <div className="font-medium text-foreground hover:underline">{n.title}</div>
              <div className="text-xs text-muted-foreground">
                {n.buyerDisplayName || 'Người mua'} · {n.categoryName || 'Chung'}
              </div>
            </button>
          );
        },
      },
      {
        accessorKey: 'needType',
        header: 'Loại',
        cell: ({ row }) => <AdminStatusBadge status={row.original.needType} />,
      },
      {
        accessorKey: 'locationAreaName',
        header: 'Địa bàn',
        cell: ({ row }) => (
          <span className="text-sm text-muted-foreground">
            {row.original.locationAreaName || 'Toàn khu vực'}
          </span>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Trạng thái',
        cell: ({ row }) => <AdminStatusBadge status={row.original.status || 'OPEN'} />,
      },
      {
        accessorKey: 'createdAt',
        header: ({ column }) => <SortableHeader column={column} title="Ngày đăng" />,
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground tabular-nums">
            {formatDateTimeVi(row.original.createdAt)}
          </span>
        ),
      },
      {
        id: 'actions',
        enableHiding: false,
        cell: ({ row }) => (
          <div className="text-right">
            <Button variant="ghost" size="sm" onClick={() => setSelected(row.original)}>
              <IconEye className="size-4" /> Chi tiết
            </Button>
          </div>
        ),
      },
    ],
    []
  );

  return (
    <div className="space-y-6" data-testid="admin-needs-page">
      <PageHeader
        title="Nhu cầu tìm mua (Need Marketplace)"
        description="Giám sát các yêu cầu tìm mua sản phẩm & dịch vụ theo khu vực và bán kính tìm kiếm."
      >
        <Button variant="outline" size="sm" onClick={() => void loadNeeds(true)}>
          <IconRefresh className="size-4" /> Làm mới
        </Button>
      </PageHeader>

      {error && <AdminErrorBanner message={error} onRetry={() => void loadNeeds(true)} />}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((stat) => (
          <StatCard key={stat.label} stat={stat} />
        ))}
      </div>

      {loading ? (
        <AdminTableSkeleton />
      ) : (
        <DataTable
          columns={columns}
          data={needs}
          searchKey="title"
          searchPlaceholder="Tìm theo tiêu đề nhu cầu..."
          emptyMessage="Chưa có nhu cầu tìm mua nào."
          columnLabels={{
            title: 'Tiêu đề nhu cầu',
            needType: 'Loại',
            locationAreaName: 'Địa bàn',
            status: 'Trạng thái',
            createdAt: 'Ngày đăng',
          }}
        />
      )}

      <Sheet open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <SheetContent side="right" className="overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{selected?.title}</SheetTitle>
            <SheetDescription>Chi tiết nhu cầu tìm mua từ người dùng CoVie.</SheetDescription>
          </SheetHeader>
          {selected && (
            <div className="space-y-4 px-4 pb-6 text-sm">
              <div className="flex flex-wrap gap-2">
                <AdminStatusBadge status={selected.needType} />
                <AdminStatusBadge status={selected.status || 'OPEN'} />
              </div>
              <Separator />
              <dl className="space-y-3">
                <div>
                  <dt className="text-xs text-muted-foreground">Người đăng</dt>
                  <dd className="font-medium">{selected.buyerDisplayName || '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Danh mục</dt>
                  <dd className="font-medium">{selected.categoryName || '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Địa bàn / Bán kính</dt>
                  <dd className="font-medium">
                    {selected.locationAreaName || 'Toàn khu vực'}
                    {selected.searchRadiusMeters
                      ? ` (${Math.round(selected.searchRadiusMeters / 1000)} km)`
                      : ''}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Số lượng cần</dt>
                  <dd className="font-medium tabular-nums">{selected.requestedQuantity ?? 1}</dd>
                </div>
              </dl>
              <Button variant="outline" size="sm" asChild>
                <Link href={`/needs/${selected.id}`}>
                  <IconExternalLink className="size-4" /> Mở trang nhu cầu
                </Link>
              </Button>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
