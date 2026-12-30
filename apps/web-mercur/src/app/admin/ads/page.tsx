'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { IconRefresh, IconCheck, IconX } from '@tabler/icons-react';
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
  ConfirmReasonDialog,
  formatDateTimeVi,
} from '@/components/admin-core/admin-helpers';
import { Button } from '@/components/admin-core/ui/button';
import { Badge } from '@/components/admin-core/ui/badge';

interface AdminAdRow {
  id: string;
  title?: string;
  name?: string;
  placement?: string;
  status?: string;
  budgetVnd?: number;
  version?: number;
  startsAt?: string;
  endsAt?: string;
}

/** Ported from OrbynAdmin src/app/(app)/discounts/page.tsx (MIT) */
export default function AdminAdsPage() {
  const [ads, setAds] = useState<AdminAdRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reviewTarget, setReviewTarget] = useState<{ ad: AdminAdRow; approved: boolean } | null>(
    null
  );
  const [submitting, setSubmitting] = useState(false);

  const loadAds = useCallback(async (manual = false) => {
    setError(null);
    const res = await clientApi<AdminAdRow[]>('/admin/ads?offset=0');
    if (res.ok && Array.isArray(res.data)) {
      setAds(res.data);
      if (manual) toast.success('Đã làm mới danh sách quảng cáo');
    } else {
      setError(res.error || 'Không thể tải danh sách chiến dịch quảng cáo.');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    clientApi<AdminAdRow[]>('/admin/ads?offset=0').then((res) => {
      if (!active) return;
      if (res.ok && Array.isArray(res.data)) {
        setAds(res.data);
        setError(null);
      } else {
        setError(res.error || 'Không thể tải danh sách chiến dịch quảng cáo.');
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleReview = async (reason: string) => {
    if (!reviewTarget) return;
    setSubmitting(true);
    const { ad, approved } = reviewTarget;
    const res = await clientApi(`/admin/ads/${ad.id}/review`, {
      method: 'POST',
      headers: ad.version !== undefined ? { 'If-Match': `"v${ad.version}"` } : undefined,
      body: { approved, reason: reason || (approved ? 'Duyệt chiến dịch' : 'Từ chối chiến dịch') },
    });
    setSubmitting(false);
    if (!res.ok) {
      toast.error(res.error || 'Không thể xét duyệt chiến dịch.');
      return;
    }
    toast.success(approved ? 'Đã phê duyệt chiến dịch quảng cáo' : 'Đã từ chối chiến dịch');
    setReviewTarget(null);
    await loadAds();
  };

  const kpis: AdminStatItem[] = useMemo(() => {
    const active = ads.filter((a) => a.status === 'ACTIVE' || a.status === 'APPROVED').length;
    const pending = ads.filter((a) => a.status === 'PENDING' || a.status === 'PENDING_REVIEW').length;
    return [
      {
        label: 'Tổng chiến dịch',
        value: ads.length.toLocaleString('vi-VN'),
        trend: 'neutral',
        hint: 'Chiến dịch tài trợ vị trí hiển thị trên sàn',
      },
      {
        label: 'Đang chạy',
        value: active.toLocaleString('vi-VN'),
        trend: 'up',
        hint: 'Đang phân phối hiển thị công khai',
      },
      {
        label: 'Chờ xét duyệt',
        value: pending.toLocaleString('vi-VN'),
        trend: pending > 0 ? 'down' : 'neutral',
        hint: 'Cần quản trị viên kiểm tra nội dung quảng cáo',
      },
      {
        label: 'Tổng ngân sách',
        value: formatVnd(ads.reduce((s, a) => s + (a.budgetVnd ?? 0), 0)),
        trend: 'neutral',
        hint: 'Tổng ngân sách khai báo của các chiến dịch',
      },
    ];
  }, [ads]);

  const columns: ColumnDef<AdminAdRow>[] = useMemo(
    () => [
      {
        accessorKey: 'title',
        header: ({ column }) => <SortableHeader column={column} title="Chiến dịch" />,
        cell: ({ row }) => (
          <span className="font-medium text-foreground">
            {row.original.title || row.original.name || row.original.id.slice(0, 8)}
          </span>
        ),
      },
      {
        accessorKey: 'placement',
        header: 'Vị trí hiển thị',
        cell: ({ row }) => <Badge variant="outline">{row.original.placement || 'DEFAULT'}</Badge>,
      },
      {
        accessorKey: 'status',
        header: 'Trạng thái',
        cell: ({ row }) => <AdminStatusBadge status={row.original.status} />,
      },
      {
        accessorKey: 'budgetVnd',
        header: 'Ngân sách',
        cell: ({ row }) => (
          <span className="font-medium tabular-nums">{formatVnd(row.original.budgetVnd ?? 0)}</span>
        ),
      },
      {
        accessorKey: 'startsAt',
        header: 'Thời gian chạy',
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground tabular-nums">
            {formatDateTimeVi(row.original.startsAt)}
          </span>
        ),
      },
      {
        id: 'actions',
        enableHiding: false,
        cell: ({ row }) => (
          <div className="flex justify-end gap-1">
            <Button
              size="xs"
              variant="outline"
              onClick={() => setReviewTarget({ ad: row.original, approved: true })}
            >
              <IconCheck className="size-3.5" /> Duyệt
            </Button>
            <Button
              size="xs"
              variant="destructive"
              onClick={() => setReviewTarget({ ad: row.original, approved: false })}
            >
              <IconX className="size-3.5" /> Từ chối
            </Button>
          </div>
        ),
      },
    ],
    []
  );

  return (
    <div className="space-y-6" data-testid="admin-ads-page">
      <PageHeader
        title="Quảng cáo tài trợ"
        description="Xét duyệt chiến dịch hiển thị nổi bật, ngân sách và tuân thủ nội dung quảng cáo."
      >
        <Button variant="outline" size="sm" onClick={() => void loadAds(true)}>
          <IconRefresh className="size-4" /> Làm mới
        </Button>
      </PageHeader>

      {error && <AdminErrorBanner message={error} onRetry={() => void loadAds(true)} />}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((stat) => (
          <StatCard key={stat.label} stat={stat} />
        ))}
      </div>

      {loading ? (
        <AdminTableSkeleton />
      ) : ads.length > 0 ? (
        <DataTable
          columns={columns}
          data={ads}
          searchKey="title"
          searchPlaceholder="Tìm chiến dịch quảng cáo..."
        />
      ) : (
        <AdminEmptyState
          title="Chưa có chiến dịch quảng cáo nào"
          description="Khi đối tác gửi yêu cầu chạy quảng cáo tài trợ, danh sách xét duyệt sẽ hiển thị tại đây."
        />
      )}

      <ConfirmReasonDialog
        open={!!reviewTarget}
        onOpenChange={(o) => !o && setReviewTarget(null)}
        title={reviewTarget?.approved ? 'Phê duyệt chiến dịch quảng cáo' : 'Từ chối chiến dịch'}
        description="Trạng thái chiến dịch sẽ được cập nhật trực tiếp lên máy chủ CoVie."
        confirmLabel={reviewTarget?.approved ? 'Phê duyệt' : 'Từ chối'}
        confirmVariant={reviewTarget?.approved ? 'default' : 'destructive'}
        requireReason={!reviewTarget?.approved}
        loading={submitting}
        onConfirm={handleReview}
      />
    </div>
  );
}
