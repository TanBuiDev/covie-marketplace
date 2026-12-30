'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { ColumnDef } from '@tanstack/react-table';
import {
  IconRefresh,
  IconDotsVertical,
  IconEye,
  IconShieldExclamation,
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

interface AdminCatalogItemRow {
  id: string;
  name: string;
  type?: string;
  listingKind?: string;
  merchantId?: string;
  merchantName?: string;
  categoryName?: string;
  listingStatus?: string;
  moderationStatus?: string;
  createdAt?: string;
}

type ListingFilter = 'ALL' | 'PRODUCT' | 'SERVICE';
type CatalogPage = { items: AdminCatalogItemRow[]; total: number };
type Query = { type: ListingFilter; manual: boolean };
type CatalogResult = { query: Query } & (
  | { kind: 'success'; page: CatalogPage }
  | { kind: 'error'; message: string }
);
const EMPTY_ITEMS: AdminCatalogItemRow[] = [];

/** Ported from OrbynAdmin src/app/(app)/products/page.tsx (MIT) */
export default function AdminListingsPage() {
  const [query, setQuery] = useState<Query>({ type: 'ALL', manual: false });
  const [result, setResult] = useState<CatalogResult | null>(null);
  const current = result?.query === query ? result : null;
  const page = current?.kind === 'success' ? current.page : null;
  const items = page?.items ?? EMPTY_ITEMS;
  const total = page?.total ?? 0;
  const error = current?.kind === 'error' ? current.message : null;

  const [selected, setSelected] = useState<AdminCatalogItemRow | null>(null);
  const [flagTarget, setFlagTarget] = useState<AdminCatalogItemRow | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const reload = (manual = false) => setQuery((previous) => ({ ...previous, manual }));

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ page: '0', size: '100' });
    if (query.type !== 'ALL') params.set('type', query.type);
    clientApi<CatalogPage>(`/admin/catalog-items?${params}`, { signal: controller.signal }).then((res) => {
      if (controller.signal.aborted) return;
      if (!res.ok || !Array.isArray(res.data?.items) || typeof res.data.total !== 'number') {
        const message = res.status === 404
          ? 'Danh mục quản trị chưa khả dụng. Không thể xác định số tin đăng.'
          : res.error || 'Không thể tải danh sách tin đăng.';
        setResult({ query, kind: 'error', message });
        return;
      }
      setResult({ query, kind: 'success', page: res.data });
      if (query.manual) toast.success('Đã làm mới danh sách tin đăng');
    });
    return () => controller.abort();
  }, [query]);

  const handleOpenModerationCase = async (reason: string) => {
    if (!flagTarget) return;
    setSubmitting(true);
    const res = await clientApi(`/admin/catalog-items/${flagTarget.id}/moderation-cases`, {
      method: 'POST',
      body: { reasonCode: 'ADMIN_REVIEW', note: reason },
    });
    setSubmitting(false);
    if (!res.ok) {
      toast.error(res.error || 'Không thể mở hồ sơ kiểm duyệt cho tin đăng này.');
      return;
    }
    toast.success(`Đã mở hồ sơ kiểm duyệt cho “${flagTarget.name}”`);
    setFlagTarget(null);
    reload();
  };

  const kpis: AdminStatItem[] = useMemo(() => {
    const activeCount = items.filter((i) => i.listingStatus === 'ACTIVE').length;
    const productCount = items.filter((i) => i.type === 'PRODUCT').length;
    const serviceCount = items.filter((i) => i.type === 'SERVICE').length;
    return [
      {
        label: 'Tổng tin đăng',
        value: total.toLocaleString('vi-VN'),
        trend: 'neutral',
        hint: 'Tổng mặt hàng & dịch vụ trên sàn',
      },
      {
        label: 'Đang hiển thị',
        value: activeCount.toLocaleString('vi-VN'),
        trend: 'up',
        hint: 'Tin đăng đạt chuẩn hiển thị công khai',
      },
      {
        label: 'Sản phẩm / Thanh lý',
        value: productCount.toLocaleString('vi-VN'),
        trend: 'neutral',
        hint: 'Mặt hàng vật lý & đồ thanh lý',
      },
      {
        label: 'Dịch vụ địa phương',
        value: serviceCount.toLocaleString('vi-VN'),
        trend: 'neutral',
        hint: 'Dịch vụ đặt lịch tại khu vực',
      },
    ];
  }, [items, total]);

  const columns: ColumnDef<AdminCatalogItemRow>[] = useMemo(
    () => [
      {
        accessorKey: 'name',
        header: ({ column }) => <SortableHeader column={column} title="Tên tin đăng" />,
        cell: ({ row }) => {
          const item = row.original;
          return (
            <button
              type="button"
              onClick={() => setSelected(item)}
              className="text-left font-medium text-foreground hover:underline"
            >
              <div>{item.name}</div>
              <div className="text-xs font-normal text-muted-foreground">
                {item.categoryName || 'Chưa phân loại'}
              </div>
            </button>
          );
        },
      },
      {
        accessorKey: 'merchantName',
        header: 'Cửa hàng',
        cell: ({ row }) => (
          <span className="text-muted-foreground">{row.original.merchantName || '—'}</span>
        ),
      },
      {
        accessorKey: 'type',
        header: 'Phân loại',
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5">
            <AdminStatusBadge status={row.original.type} />
            {row.original.listingKind === 'RESALE' && (
              <AdminStatusBadge status="RESALE" />
            )}
          </div>
        ),
      },
      {
        accessorKey: 'listingStatus',
        header: 'Hiển thị',
        cell: ({ row }) => <AdminStatusBadge status={row.original.listingStatus} />,
      },
      {
        accessorKey: 'moderationStatus',
        header: 'Kiểm duyệt',
        cell: ({ row }) => <AdminStatusBadge status={row.original.moderationStatus} />,
      },
      {
        id: 'actions',
        enableHiding: false,
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="text-right">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon-sm" aria-label="Thao tác tin đăng">
                    <IconDotsVertical className="size-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => setSelected(item)}>
                    <IconEye className="size-4" /> Xem chi tiết
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href={`/items/${item.id}`}>
                      <IconExternalLink className="size-4" /> Xem ngoài chợ
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() => setFlagTarget(item)}
                  >
                    <IconShieldExclamation className="size-4" /> Mở hồ sơ kiểm duyệt
                  </DropdownMenuItem>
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
    <div className="space-y-6" data-testid="admin-listings-page">
      <PageHeader
        title="Tin đăng & Sản phẩm"
        description="Giám sát danh mục sản phẩm, dịch vụ và đồ thanh lý đang lưu hành trên toàn sàn."
      >
        <Button variant="outline" size="sm" onClick={() => reload(true)}>
          <IconRefresh className="size-4" /> Làm mới
        </Button>
      </PageHeader>

      {error && <AdminErrorBanner message={error} onRetry={() => reload(true)} />}

      {page && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" data-testid="catalog-stats">
          {kpis.map((stat) => (
            <StatCard key={stat.label} stat={stat} />
          ))}
        </div>
      )}

      <Tabs
        value={query.type}
        onValueChange={(v) => setQuery({ type: v as ListingFilter, manual: false })}
      >
        <TabsList>
          <TabsTrigger value="ALL">Tất cả tin đăng</TabsTrigger>
          <TabsTrigger value="PRODUCT">Sản phẩm</TabsTrigger>
          <TabsTrigger value="SERVICE">Dịch vụ</TabsTrigger>
        </TabsList>
      </Tabs>

      {!current ? (
        <AdminTableSkeleton />
      ) : page ? (
        <DataTable
          columns={columns}
          data={items}
          searchKey="name"
          searchPlaceholder="Tìm theo tên sản phẩm / dịch vụ..."
          emptyMessage="Chưa có tin đăng nào phù hợp."
          columnLabels={{
            name: 'Tên tin đăng',
            merchantName: 'Cửa hàng',
            type: 'Phân loại',
            listingStatus: 'Hiển thị',
            moderationStatus: 'Kiểm duyệt',
          }}
        />
      ) : null}

      <Sheet open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <SheetContent side="right" className="overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{selected?.name}</SheetTitle>
            <SheetDescription>Chi tiết tin đăng trong danh mục quản trị.</SheetDescription>
          </SheetHeader>
          {selected && (
            <div className="space-y-4 px-4 pb-6 text-sm">
              <div className="flex flex-wrap gap-2">
                <AdminStatusBadge status={selected.type} />
                <AdminStatusBadge status={selected.listingStatus} />
                <AdminStatusBadge status={selected.moderationStatus} />
              </div>
              <Separator />
              <dl className="space-y-3">
                <div>
                  <dt className="text-xs text-muted-foreground">Cửa hàng</dt>
                  <dd className="font-medium">{selected.merchantName || '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Danh mục</dt>
                  <dd className="font-medium">{selected.categoryName || '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Hình thức</dt>
                  <dd className="font-medium">{selected.listingKind || 'STANDARD'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Tạo lúc</dt>
                  <dd className="tabular-nums">{formatDateTimeVi(selected.createdAt)}</dd>
                </div>
              </dl>
              <div className="flex flex-wrap gap-2 pt-2">
                <Button asChild size="sm" variant="outline">
                  <Link href={`/items/${selected.id}`}>
                    <IconExternalLink className="size-4" /> Xem ngoài chợ
                  </Link>
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => {
                    setFlagTarget(selected);
                    setSelected(null);
                  }}
                >
                  <IconShieldExclamation className="size-4" /> Mở hồ sơ kiểm duyệt
                </Button>
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>

      <ConfirmReasonDialog
        open={!!flagTarget}
        onOpenChange={(o) => !o && setFlagTarget(null)}
        title={`Mở hồ sơ kiểm duyệt: ${flagTarget?.name ?? ''}`}
        description="Hành động này sẽ tạo một hồ sơ kiểm duyệt mới trên backend và ghi nhận vào nhật ký kiểm toán."
        confirmLabel="Mở hồ sơ kiểm duyệt"
        loading={submitting}
        onConfirm={handleOpenModerationCase}
      />
    </div>
  );
}
