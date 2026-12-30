'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { ColumnDef } from '@tanstack/react-table';
import {
  IconRefresh,
  IconDotsVertical,
  IconEye,
  IconHistory,
  IconExternalLink,
} from '@tabler/icons-react';
import { toast } from '@/lib/notifications';

import { clientApi, formatVnd } from '@/lib/covie-api';
import { formatOrderStatusVi } from '@/lib/order-status';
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
import { Skeleton } from '@/components/admin-core/ui/skeleton';

interface AdminOrderRow {
  id: string;
  orderCode?: string;
  type?: string;
  status?: string;
  buyerUserId?: string;
  merchantId?: string;
  createdAt?: string;
  updatedAt?: string;
  pricing?: { total?: number | null; knownTotal?: number; subtotal?: number };
}

interface OrderDetailPayload {
  id: string;
  orderCode?: string;
  type?: string;
  status?: string;
  fulfillmentMethod?: string;
  merchant?: { id?: string; merchantId?: string; name?: string };
  buyer?: { id?: string; userId?: string; displayName?: string };
  pricing?: {
    subtotal?: number | null;
    deliveryFee?: number | null;
    knownTotal?: number | null;
    total?: number | null;
  };
  items?: Array<{ id?: string; title?: string; itemName?: string; quantity?: number; unitPrice?: number }>;
  createdAt?: string;
}

const STATUS_TABS = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'PENDING_CONFIRMATION', label: 'Chờ xác nhận' },
  { value: 'CONFIRMED', label: 'Đã xác nhận' },
  { value: 'COMPLETED', label: 'Hoàn tất' },
  { value: 'CANCELLED_BEFORE_CONFIRMATION', label: 'Đã hủy' },
];

/** Ported from OrbynAdmin src/app/(app)/orders/page.tsx (MIT) */
export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<AdminOrderRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'PRODUCT' | 'SERVICE'>('ALL');

  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [orderDetail, setOrderDetail] = useState<OrderDetailPayload | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const loadOrders = useCallback(async (manual = false) => {
    setError(null);
    const params = new URLSearchParams({ page: '0', size: '100' });
    if (statusFilter !== 'ALL') params.set('status', statusFilter);
    if (typeFilter !== 'ALL') params.set('type', typeFilter);

    const res = await clientApi<unknown>(`/admin/orders?${params.toString()}`);
    if (res.ok) {
      const parsed = extractList<AdminOrderRow>(res.data);
      setOrders(parsed.items);
      setTotal(parsed.total);
      if (manual) toast.success('Đã làm mới danh sách đơn hàng');
    } else {
      setError(res.error || 'Không thể tải danh sách đơn hàng.');
    }
    setLoading(false);
  }, [statusFilter, typeFilter]);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ page: '0', size: '100' });
    if (statusFilter !== 'ALL') params.set('status', statusFilter);
    if (typeFilter !== 'ALL') params.set('type', typeFilter);

    clientApi<unknown>(`/admin/orders?${params.toString()}`).then((res) => {
      if (!active) return;
      if (res.ok) {
        const parsed = extractList<AdminOrderRow>(res.data);
        setOrders(parsed.items);
        setTotal(parsed.total);
        setError(null);
      } else {
        setError(res.error || 'Không thể tải danh sách đơn hàng.');
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [statusFilter, typeFilter]);

  const openDetail = useCallback(async (orderId: string) => {
    setSelectedOrderId(orderId);
    setOrderDetail(null);
    setDetailLoading(true);
    const res = await clientApi<OrderDetailPayload>(`/admin/orders/${orderId}`);
    if (res.ok && res.data) {
      setOrderDetail(res.data);
    } else {
      toast.error(res.error || 'Không thể tải chi tiết đơn hàng.');
    }
    setDetailLoading(false);
  }, []);

  const kpis: AdminStatItem[] = useMemo(() => {
    const completed = orders.filter((o) => o.status === 'COMPLETED').length;
    const active = orders.filter(
      (o) =>
        o.status === 'PENDING_CONFIRMATION' ||
        o.status === 'CONFIRMED' ||
        o.status === 'PREPARING'
    ).length;
    const cancelled = orders.filter((o) => (o.status || '').includes('CANCELLED')).length;
    return [
      {
        label: 'Tổng đơn theo bộ lọc',
        value: total.toLocaleString('vi-VN'),
        trend: 'neutral',
        hint: 'Tổng số đơn khớp điều kiện hiện tại',
      },
      {
        label: 'Đang xử lý',
        value: active.toLocaleString('vi-VN'),
        badgeText: active > 0 ? 'Đang vận hành' : undefined,
        trend: active > 0 ? 'up' : 'neutral',
        hint: 'Chờ xác nhận, đã xác nhận hoặc đang chuẩn bị',
      },
      {
        label: 'Đã hoàn tất',
        value: completed.toLocaleString('vi-VN'),
        trend: completed > 0 ? 'up' : 'neutral',
        hint: 'Giao dịch hoàn thành thành công',
      },
      {
        label: 'Đã hủy',
        value: cancelled.toLocaleString('vi-VN'),
        trend: cancelled > 0 ? 'down' : 'neutral',
        hint: 'Đơn hủy trước hoặc sau xác nhận',
      },
    ];
  }, [orders, total]);

  const columns: ColumnDef<AdminOrderRow>[] = useMemo(
    () => [
      {
        accessorKey: 'orderCode',
        header: ({ column }) => <SortableHeader column={column} title="Mã đơn hàng" />,
        cell: ({ row }) => {
          const o = row.original;
          return (
            <button
              type="button"
              onClick={() => void openDetail(o.id)}
              className="font-medium tabular-nums text-foreground hover:underline"
            >
              {o.orderCode || o.id.slice(0, 8)}
            </button>
          );
        },
      },
      {
        accessorKey: 'type',
        header: 'Loại',
        cell: ({ row }) => <AdminStatusBadge status={row.original.type} />,
      },
      {
        accessorKey: 'status',
        header: ({ column }) => <SortableHeader column={column} title="Trạng thái" />,
        cell: ({ row }) => (
          <AdminStatusBadge
            status={row.original.status}
            label={formatOrderStatusVi(row.original.status)}
          />
        ),
      },
      {
        accessorKey: 'merchantId',
        header: 'Cửa hàng (ID)',
        cell: ({ row }) => (
          <span className="font-mono text-xs text-muted-foreground">
            {row.original.merchantId ? `${row.original.merchantId.slice(0, 8)}…` : '—'}
          </span>
        ),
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
          const o = row.original;
          return (
            <div className="text-right">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon-sm" aria-label="Thao tác đơn hàng">
                    <IconDotsVertical className="size-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => void openDetail(o.id)}>
                    <IconEye className="size-4" /> Xem nhanh chi tiết
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href={`/admin/orders/${o.id}/history`}>
                      <IconHistory className="size-4" /> Lịch sử trạng thái
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href={`/orders/${o.id}`}>
                      <IconExternalLink className="size-4" /> Mở trang đơn hàng
                    </Link>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        },
      },
    ],
    [openDetail]
  );

  return (
    <div className="space-y-6" data-testid="admin-orders-page">
      <PageHeader
        title="Đơn hàng toàn sàn"
        description="Theo dõi trạng thái, loại giao dịch và lịch sử vận hành của mọi đơn hàng trên CoVie."
      >
        <Button variant="outline" size="sm" onClick={() => void loadOrders(true)}>
          <IconRefresh className="size-4" /> Làm mới
        </Button>
      </PageHeader>

      {error && <AdminErrorBanner message={error} onRetry={() => void loadOrders(true)} />}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((stat) => (
          <StatCard key={stat.label} stat={stat} />
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs value={statusFilter} onValueChange={setStatusFilter}>
          <TabsList>
            {STATUS_TABS.map((t) => (
              <TabsTrigger key={t.value} value={t.value}>
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <Tabs
          value={typeFilter}
          onValueChange={(v) => setTypeFilter(v as 'ALL' | 'PRODUCT' | 'SERVICE')}
        >
          <TabsList>
            <TabsTrigger value="ALL">Mọi loại</TabsTrigger>
            <TabsTrigger value="PRODUCT">Sản phẩm</TabsTrigger>
            <TabsTrigger value="SERVICE">Dịch vụ</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {loading ? (
        <AdminTableSkeleton />
      ) : (
        <DataTable
          columns={columns}
          data={orders}
          searchKey="orderCode"
          searchPlaceholder="Lọc theo mã đơn hàng..."
          emptyMessage="Không có đơn hàng nào khớp bộ lọc."
          columnLabels={{
            orderCode: 'Mã đơn hàng',
            type: 'Loại',
            status: 'Trạng thái',
            merchantId: 'Cửa hàng',
            createdAt: 'Ngày tạo',
          }}
        />
      )}

      <Sheet open={!!selectedOrderId} onOpenChange={(o) => !o && setSelectedOrderId(null)}>
        <SheetContent side="right" className="overflow-y-auto sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>
              Đơn hàng {orderDetail?.orderCode || selectedOrderId?.slice(0, 8)}
            </SheetTitle>
            <SheetDescription>Chi tiết giao dịch từ máy chủ quản trị CoVie.</SheetDescription>
          </SheetHeader>
          <div className="space-y-4 px-4 pb-6">
            {detailLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-6 w-32" />
                <Skeleton className="h-20 w-full" />
                <Skeleton className="h-24 w-full" />
              </div>
            ) : orderDetail ? (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <AdminStatusBadge
                    status={orderDetail.status}
                    label={formatOrderStatusVi(orderDetail.status)}
                  />
                  {orderDetail.type && <AdminStatusBadge status={orderDetail.type} />}
                  {orderDetail.fulfillmentMethod && (
                    <span className="text-xs text-muted-foreground">
                      · {orderDetail.fulfillmentMethod}
                    </span>
                  )}
                </div>

                <Separator />

                <dl className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <dt className="text-xs text-muted-foreground">Cửa hàng</dt>
                    <dd className="font-medium text-foreground">
                      {orderDetail.merchant?.name ||
                        (orderDetail.merchant?.merchantId
                          ? `${orderDetail.merchant.merchantId.slice(0, 8)}…`
                          : '—')}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Khách hàng</dt>
                    <dd className="font-medium text-foreground">
                      {orderDetail.buyer?.displayName ||
                        (orderDetail.buyer?.userId
                          ? `${orderDetail.buyer.userId.slice(0, 8)}…`
                          : '—')}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Tạo lúc</dt>
                    <dd className="tabular-nums text-foreground">
                      {formatDateTimeVi(orderDetail.createdAt)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Tổng thanh toán</dt>
                    <dd className="font-semibold tabular-nums text-foreground">
                      {formatVnd(
                        orderDetail.pricing?.total ??
                          orderDetail.pricing?.knownTotal ??
                          orderDetail.pricing?.subtotal ??
                          0
                      )}
                    </dd>
                  </div>
                </dl>

                {orderDetail.items && orderDetail.items.length > 0 && (
                  <>
                    <Separator />
                    <div className="space-y-2">
                      <p className="text-xs font-medium text-muted-foreground">
                        Mặt hàng ({orderDetail.items.length})
                      </p>
                      <div className="divide-y divide-border rounded-lg border border-border">
                        {orderDetail.items.map((item, idx) => (
                          <div
                            key={item.id ?? idx}
                            className="flex items-center justify-between gap-2 px-3 py-2 text-sm"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-medium">{item.title || 'Mặt hàng'}</p>
                              <p className="text-xs text-muted-foreground">
                                SL: {item.quantity ?? 1}
                              </p>
                            </div>
                            <span className="shrink-0 font-medium tabular-nums">
                              {formatVnd(item.unitPrice ?? 0)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                )}

                <div className="flex flex-wrap gap-2 pt-2">
                  <Button asChild size="sm">
                    <Link href={`/admin/orders/${orderDetail.id}/history`}>
                      <IconHistory className="size-4" /> Xem lịch sử trạng thái
                    </Link>
                  </Button>
                  <Button variant="outline" asChild size="sm">
                    <Link href={`/orders/${orderDetail.id}`}>
                      <IconExternalLink className="size-4" /> Mở trang đơn hàng
                    </Link>
                  </Button>
                </div>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Không tìm thấy thông tin chi tiết.</p>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
