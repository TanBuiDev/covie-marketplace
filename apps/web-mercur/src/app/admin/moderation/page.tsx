'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ChatReports } from '@/components/chat/reports';
import type { ColumnDef } from '@tanstack/react-table';
import {
  IconRefresh,
  IconDotsVertical,
  IconEye,
  IconCheck,
  IconX,
  IconEyeOff,
  IconLock,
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
import { Badge } from '@/components/admin-core/ui/badge';
import { Button } from '@/components/admin-core/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/admin-core/ui/tabs';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/admin-core/ui/dropdown-menu';

interface ModerationCaseRow {
  id: string;
  caseType?: string;
  status?: string;
  caseStatus?: string;
  targetType?: string;
  targetId?: string;
  reasonCode?: string;
  openedAt?: string;
}

type ModerationAction = 'approve' | 'reject' | 'hide-content' | 'restore-content' | 'close';

const ACTION_META: Record<
  ModerationAction,
  { title: string; label: string; requireReason: boolean; variant: 'default' | 'destructive' }
> = {
  approve: {
    title: 'Phê duyệt nội dung',
    label: 'Phê duyệt',
    requireReason: false,
    variant: 'default',
  },
  reject: {
    title: 'Từ chối hồ sơ',
    label: 'Từ chối',
    requireReason: true,
    variant: 'destructive',
  },
  'hide-content': {
    title: 'Ẩn nội dung vi phạm',
    label: 'Ẩn nội dung',
    requireReason: true,
    variant: 'destructive',
  },
  'restore-content': {
    title: 'Khôi phục nội dung',
    label: 'Khôi phục',
    requireReason: false,
    variant: 'default',
  },
  close: {
    title: 'Đóng hồ sơ kiểm duyệt',
    label: 'Đóng hồ sơ',
    requireReason: true,
    variant: 'default',
  },
};

/** Ported from OrbynAdmin src/app/(app)/support/page.tsx (MIT) */
export default function AdminModerationPage() {
  const [cases, setCases] = useState<ModerationCaseRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusTab, setStatusTab] = useState<'ALL' | 'OPEN' | 'RESOLVED' | 'CLOSED'>('ALL');

  const [pendingAction, setPendingAction] = useState<{
    row: ModerationCaseRow;
    action: ModerationAction;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadCases = useCallback(async (manual = false) => {
    setError(null);
    const params = new URLSearchParams({ page: '0', size: '50' });
    if (statusTab !== 'ALL') params.set('status', statusTab);
    const res = await clientApi<unknown>(`/admin/moderation-cases?${params.toString()}`);
    if (res.ok) {
      const parsed = extractList<ModerationCaseRow>(res.data);
      setCases(parsed.items);
      setTotal(parsed.total);
      if (manual) toast.success('Đã làm mới hàng đợi kiểm duyệt');
    } else {
      setError(res.error || 'Không thể tải danh sách hồ sơ kiểm duyệt.');
    }
    setLoading(false);
  }, [statusTab]);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ page: '0', size: '50' });
    if (statusTab !== 'ALL') params.set('status', statusTab);
    clientApi<unknown>(`/admin/moderation-cases?${params.toString()}`).then((res) => {
      if (!active) return;
      if (res.ok) {
        const parsed = extractList<ModerationCaseRow>(res.data);
        setCases(parsed.items);
        setTotal(parsed.total);
        setError(null);
      } else {
        setError(res.error || 'Không thể tải danh sách hồ sơ kiểm duyệt.');
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [statusTab]);

  const handleAction = async (reason: string) => {
    if (!pendingAction) return;
    setSubmitting(true);
    const { row, action } = pendingAction;
    const res = await clientApi(`/admin/moderation-cases/${row.id}/${action}`, {
      method: 'POST',
      body: reason ? { reason, note: reason } : { note: 'Xử lý từ CoVie Admin Console' },
    });
    setSubmitting(false);
    if (!res.ok) {
      toast.error(res.error || 'Không thể thực hiện thao tác kiểm duyệt.');
      return;
    }
    toast.success(`Đã cập nhật hồ sơ #${row.id.slice(0, 8)}`);
    setPendingAction(null);
    await loadCases();
  };

  const kpis: AdminStatItem[] = useMemo(() => {
    const open = cases.filter((c) => (c.status || c.caseStatus) === 'OPEN').length;
    const resolved = cases.filter((c) => (c.status || c.caseStatus) === 'RESOLVED').length;
    const closed = cases.filter((c) => (c.status || c.caseStatus) === 'CLOSED').length;
    return [
      {
        label: 'Tổng hồ sơ',
        value: total.toLocaleString('vi-VN'),
        trend: 'neutral',
        hint: 'Tổng hồ sơ kiểm duyệt theo bộ lọc',
      },
      {
        label: 'Đang mở (OPEN)',
        value: open.toLocaleString('vi-VN'),
        badgeText: open > 0 ? 'Cần xử lý' : 'Sạch',
        trend: open > 0 ? 'down' : 'up',
        hint: 'Hồ sơ chờ Quản trị viên quyết định',
      },
      {
        label: 'Đã xử lý',
        value: resolved.toLocaleString('vi-VN'),
        trend: 'up',
        hint: 'Đã phê duyệt / ẩn nội dung theo quy định',
      },
      {
        label: 'Đã đóng',
        value: closed.toLocaleString('vi-VN'),
        trend: 'neutral',
        hint: 'Hồ sơ đã khép lại và lưu nhật ký',
      },
    ];
  }, [cases, total]);

  const columns: ColumnDef<ModerationCaseRow>[] = useMemo(
    () => [
      {
        accessorKey: 'reasonCode',
        header: ({ column }) => <SortableHeader column={column} title="Hồ sơ / Lý do" />,
        cell: ({ row }) => {
          const c = row.original;
          return (
            <Link href={`/admin/moderation/${c.id}`} className="block hover:underline">
              <div className="font-medium text-foreground">
                {c.reasonCode || c.caseType || 'Báo cáo kiểm duyệt'}
              </div>
              <div className="font-mono text-xs text-muted-foreground">#{c.id.slice(0, 8)}</div>
            </Link>
          );
        },
      },
      {
        accessorKey: 'targetType',
        header: 'Đối tượng',
        cell: ({ row }) => (
          <Badge variant="outline">{row.original.targetType || 'CONTENT'}</Badge>
        ),
      },
      {
        accessorKey: 'caseType',
        header: 'Nguồn báo cáo',
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground">{row.original.caseType || '—'}</span>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Trạng thái',
        cell: ({ row }) => (
          <AdminStatusBadge status={row.original.status || row.original.caseStatus || 'OPEN'} />
        ),
      },
      {
        accessorKey: 'openedAt',
        header: ({ column }) => <SortableHeader column={column} title="Mở lúc" />,
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground tabular-nums">
            {formatDateTimeVi(row.original.openedAt)}
          </span>
        ),
      },
      {
        id: 'actions',
        enableHiding: false,
        cell: ({ row }) => {
          const c = row.original;
          const isOpen = (c.status || c.caseStatus || 'OPEN') === 'OPEN';
          return (
            <div className="text-right">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon-sm" aria-label="Thao tác kiểm duyệt">
                    <IconDotsVertical className="size-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem asChild>
                    <Link href={`/admin/moderation/${c.id}`}>
                      <IconEye className="size-4" /> Xem chi tiết hồ sơ
                    </Link>
                  </DropdownMenuItem>
                  {isOpen && (
                    <>
                      <DropdownMenuItem
                        onSelect={() => setPendingAction({ row: c, action: 'approve' })}
                      >
                        <IconCheck className="size-4" /> Phê duyệt
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        variant="destructive"
                        onSelect={() => setPendingAction({ row: c, action: 'hide-content' })}
                      >
                        <IconEyeOff className="size-4" /> Ẩn nội dung vi phạm
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        variant="destructive"
                        onSelect={() => setPendingAction({ row: c, action: 'reject' })}
                      >
                        <IconX className="size-4" /> Từ chối
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() => setPendingAction({ row: c, action: 'close' })}
                      >
                        <IconLock className="size-4" /> Đóng hồ sơ
                      </DropdownMenuItem>
                    </>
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

  const meta = pendingAction ? ACTION_META[pendingAction.action] : null;

  return (
    <div className="space-y-6" data-testid="admin-moderation-page">
      <PageHeader
        title="Hàng đợi kiểm duyệt"
        description="Xem xét báo cáo người dùng, kiểm duyệt tin đăng, cửa hàng và bình luận vi phạm."
      >
        <Button variant="outline" size="sm" onClick={() => void loadCases(true)}>
          <IconRefresh className="size-4" /> Làm mới
        </Button>
      </PageHeader>
      <ChatReports />

      {error && <AdminErrorBanner message={error} onRetry={() => void loadCases(true)} />}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((stat) => (
          <StatCard key={stat.label} stat={stat} />
        ))}
      </div>

      <Tabs
        value={statusTab}
        onValueChange={(v) => setStatusTab(v as 'ALL' | 'OPEN' | 'RESOLVED' | 'CLOSED')}
      >
        <TabsList>
          <TabsTrigger value="ALL">Tất cả</TabsTrigger>
          <TabsTrigger value="OPEN">Đang mở</TabsTrigger>
          <TabsTrigger value="RESOLVED">Đã xử lý</TabsTrigger>
          <TabsTrigger value="CLOSED">Đã đóng</TabsTrigger>
        </TabsList>
      </Tabs>

      {loading ? (
        <AdminTableSkeleton />
      ) : (
        <div data-testid="admin-moderation-list">
          <DataTable
            columns={columns}
            data={cases}
            searchKey="reasonCode"
            searchPlaceholder="Tìm theo mã lý do..."
            emptyMessage="Không có hồ sơ kiểm duyệt nào trong trạng thái này."
            columnLabels={{
              reasonCode: 'Hồ sơ / Lý do',
              targetType: 'Đối tượng',
              caseType: 'Nguồn báo cáo',
              status: 'Trạng thái',
              openedAt: 'Mở lúc',
            }}
          />
        </div>
      )}

      {pendingAction && meta && (
        <ConfirmReasonDialog
          open={!!pendingAction}
          onOpenChange={(o) => !o && setPendingAction(null)}
          title={`${meta.title} (#${pendingAction.row.id.slice(0, 8)})`}
          description="Quyết định kiểm duyệt sẽ được áp dụng ngay trên hệ thống và ghi nhật ký kiểm toán."
          confirmLabel={meta.label}
          confirmVariant={meta.variant}
          requireReason={meta.requireReason}
          loading={submitting}
          onConfirm={handleAction}
        />
      )}
    </div>
  );
}
