'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { ColumnDef } from '@tanstack/react-table';
import { IconRefresh, IconEye, IconMapPin } from '@tabler/icons-react';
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
} from '@/components/admin-core/admin-helpers';
import { Badge } from '@/components/admin-core/ui/badge';
import { Button } from '@/components/admin-core/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/admin-core/ui/sheet';
import { Separator } from '@/components/admin-core/ui/separator';

interface AdminShopRow {
  id: string;
  merchantProfileId?: string;
  merchantName?: string;
  name: string;
  addressText?: string;
  locationAreaName?: string;
  locationStatus?: string;
  pickupEnabled?: boolean;
  sellerDeliveryEnabled?: boolean;
  serviceEnabled?: boolean;
}

/** Composed with OrbynAdmin Core DataTable + Sheet for CoVie multi-branch shops */
export default function AdminShopsPage() {
  const [shops, setShops] = useState<AdminShopRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<AdminShopRow | null>(null);

  const loadShops = useCallback(async (manual = false) => {
    setError(null);
    const res = await clientApi<unknown>('/admin/shops?page=0&size=100');
    if (res.ok) {
      const parsed = extractList<AdminShopRow>(res.data);
      setShops(parsed.items);
      setTotal(parsed.total);
      if (manual) toast.success('Đã làm mới danh sách điểm bán');
    } else {
      setError(res.error || 'Không thể tải danh sách điểm bán & chi nhánh.');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    clientApi<unknown>('/admin/shops?page=0&size=100').then((res) => {
      if (!active) return;
      if (res.ok) {
        const parsed = extractList<AdminShopRow>(res.data);
        setShops(parsed.items);
        setTotal(parsed.total);
        setError(null);
      } else {
        setError(res.error || 'Không thể tải danh sách điểm bán & chi nhánh.');
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const kpis: AdminStatItem[] = useMemo(() => {
    const active = shops.filter((s) => s.locationStatus === 'ACTIVE').length;
    const delivery = shops.filter((s) => s.sellerDeliveryEnabled).length;
    const service = shops.filter((s) => s.serviceEnabled).length;
    return [
      {
        label: 'Tổng điểm bán',
        value: total.toLocaleString('vi-VN'),
        trend: 'neutral',
        hint: 'Tổng chi nhánh / điểm phục vụ đã đăng ký',
      },
      {
        label: 'Đang mở cửa',
        value: active.toLocaleString('vi-VN'),
        trend: 'up',
        hint: 'Điểm bán đang hoạt động theo địa bàn',
      },
      {
        label: 'Hỗ trợ giao hàng',
        value: delivery.toLocaleString('vi-VN'),
        trend: 'neutral',
        hint: 'Điểm bán có bật giao hàng khu vực',
      },
      {
        label: 'Cung cấp dịch vụ',
        value: service.toLocaleString('vi-VN'),
        trend: 'neutral',
        hint: 'Điểm bán nhận lịch dịch vụ tại chỗ/tận nơi',
      },
    ];
  }, [shops, total]);

  const columns: ColumnDef<AdminShopRow>[] = useMemo(
    () => [
      {
        accessorKey: 'name',
        header: ({ column }) => <SortableHeader column={column} title="Điểm bán / Chi nhánh" />,
        cell: ({ row }) => {
          const s = row.original;
          return (
            <button type="button" onClick={() => setSelected(s)} className="text-left">
              <div className="font-medium text-foreground hover:underline">{s.name}</div>
              <div className="text-xs text-muted-foreground">{s.merchantName || '—'}</div>
            </button>
          );
        },
      },
      {
        accessorKey: 'locationAreaName',
        header: 'Địa bàn',
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5 text-sm">
            <IconMapPin className="size-3.5 text-muted-foreground" />
            <span>{row.original.locationAreaName || '—'}</span>
          </div>
        ),
      },
      {
        id: 'capabilities',
        header: 'Năng lực phục vụ',
        cell: ({ row }) => {
          const s = row.original;
          return (
            <div className="flex flex-wrap gap-1">
              {s.pickupEnabled && <Badge variant="outline">Nhận tại chỗ</Badge>}
              {s.sellerDeliveryEnabled && <Badge variant="outline">Giao hàng</Badge>}
              {s.serviceEnabled && <Badge variant="outline">Dịch vụ</Badge>}
            </div>
          );
        },
      },
      {
        accessorKey: 'locationStatus',
        header: 'Trạng thái',
        cell: ({ row }) => <AdminStatusBadge status={row.original.locationStatus || 'ACTIVE'} />,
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
    <div className="space-y-6" data-testid="admin-shops-page">
      <PageHeader
        title="Điểm bán & Chi nhánh"
        description="Theo dõi địa chỉ thực tế, địa bàn phủ sóng và cấu hình giao nhận của từng chi nhánh."
      >
        <Button variant="outline" size="sm" asChild>
          <Link href="/admin/merchants">Quản lý đối tác</Link>
        </Button>
        <Button variant="outline" size="sm" onClick={() => void loadShops(true)}>
          <IconRefresh className="size-4" /> Làm mới
        </Button>
      </PageHeader>

      {error && <AdminErrorBanner message={error} onRetry={() => void loadShops(true)} />}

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
          data={shops}
          searchKey="name"
          searchPlaceholder="Tìm theo tên điểm bán..."
          emptyMessage="Chưa có điểm bán nào được đăng ký."
          columnLabels={{
            name: 'Điểm bán',
            locationAreaName: 'Địa bàn',
            capabilities: 'Năng lực phục vụ',
            locationStatus: 'Trạng thái',
          }}
        />
      )}

      <Sheet open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <SheetContent side="right" className="overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{selected?.name}</SheetTitle>
            <SheetDescription>{selected?.merchantName || 'Chi nhánh đối tác CoVie'}</SheetDescription>
          </SheetHeader>
          {selected && (
            <div className="space-y-4 px-4 pb-6 text-sm">
              <AdminStatusBadge status={selected.locationStatus || 'ACTIVE'} />
              <Separator />
              <dl className="space-y-3">
                <div>
                  <dt className="text-xs text-muted-foreground">Địa chỉ thực tế</dt>
                  <dd className="font-medium">{selected.addressText || '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Khu vực phủ sóng</dt>
                  <dd className="font-medium">{selected.locationAreaName || '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Chế độ phục vụ</dt>
                  <dd className="mt-1 flex flex-wrap gap-1.5">
                    {selected.pickupEnabled && <Badge variant="secondary">Nhận tại chỗ</Badge>}
                    {selected.sellerDeliveryEnabled && (
                      <Badge variant="secondary">Cửa hàng tự giao</Badge>
                    )}
                    {selected.serviceEnabled && <Badge variant="secondary">Đặt lịch dịch vụ</Badge>}
                  </dd>
                </div>
              </dl>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
