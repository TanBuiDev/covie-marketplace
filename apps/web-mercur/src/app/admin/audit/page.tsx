'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { IconRefresh, IconEye } from '@tabler/icons-react';
import { toast } from '@/lib/notifications';

import { clientApi } from '@/lib/covie-api';
import { PageHeader } from '@/components/admin-core/page-header';
import { StatCard, type AdminStatItem } from '@/components/admin-core/stat-card';
import { DataTable, SortableHeader } from '@/components/admin-core/data-table';
import {
  AdminErrorBanner,
  AdminTableSkeleton,
  extractList,
  formatDateTimeVi,
} from '@/components/admin-core/admin-helpers';
import { Badge } from '@/components/admin-core/ui/badge';
import { Button } from '@/components/admin-core/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/admin-core/ui/tabs';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/admin-core/ui/sheet';
import { Separator } from '@/components/admin-core/ui/separator';

interface AuditLogRow {
  id: string;
  actorUserId?: string;
  actorType?: string;
  eventCategory?: string;
  action?: string;
  entityType?: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
  requestId?: string;
  createdAt?: string;
}

/** Ported from OrbynAdmin src/app/(app)/activity/page.tsx + DataTable (MIT) */
export default function AdminAuditPage() {
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [categoryTab, setCategoryTab] = useState<string>('ALL');
  const [selected, setSelected] = useState<AuditLogRow | null>(null);

  const loadLogs = useCallback(async (manual = false) => {
    setError(null);
    const res = await clientApi<unknown>('/admin/audit-logs?page=0&size=100');
    if (res.ok) {
      const parsed = extractList<AuditLogRow>(res.data);
      setLogs(parsed.items);
      setTotal(parsed.total);
      if (manual) toast.success('Đã làm mới nhật ký kiểm toán');
    } else {
      setError(res.error || 'Không thể tải nhật ký kiểm toán.');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    clientApi<unknown>('/admin/audit-logs?page=0&size=100').then((res) => {
      if (!active) return;
      if (res.ok) {
        const parsed = extractList<AuditLogRow>(res.data);
        setLogs(parsed.items);
        setTotal(parsed.total);
        setError(null);
      } else {
        setError(res.error || 'Không thể tải nhật ký kiểm toán.');
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const l of logs) if (l.eventCategory) set.add(l.eventCategory);
    return ['ALL', ...Array.from(set)];
  }, [logs]);

  const filtered = useMemo(
    () => (categoryTab === 'ALL' ? logs : logs.filter((l) => l.eventCategory === categoryTab)),
    [logs, categoryTab]
  );

  const kpis: AdminStatItem[] = useMemo(() => {
    const security = logs.filter((l) => l.eventCategory === 'SECURITY').length;
    const adminOps = logs.filter((l) => l.eventCategory === 'ADMIN' || l.eventCategory === 'MODERATION').length;
    return [
      {
        label: 'Tổng bản ghi kiểm toán',
        value: total.toLocaleString('vi-VN'),
        trend: 'neutral',
        hint: 'Toàn bộ sự kiện bất biến trong hệ thống',
      },
      {
        label: 'Hiển thị gần nhất',
        value: logs.length.toLocaleString('vi-VN'),
        trend: 'neutral',
        hint: 'Tối đa 100 bản ghi mới nhất',
      },
      {
        label: 'Sự kiện bảo mật',
        value: security.toLocaleString('vi-VN'),
        trend: 'neutral',
        hint: 'Đăng nhập, đăng xuất, xác thực phiên',
      },
      {
        label: 'Thao tác quản trị',
        value: adminOps.toLocaleString('vi-VN'),
        trend: 'up',
        hint: 'Kiểm duyệt, khóa/mở khóa, cài đặt hệ thống',
      },
    ];
  }, [logs, total]);

  const columns: ColumnDef<AuditLogRow>[] = useMemo(
    () => [
      {
        accessorKey: 'action',
        header: ({ column }) => <SortableHeader column={column} title="Hành động" />,
        cell: ({ row }) => (
          <button
            type="button"
            onClick={() => setSelected(row.original)}
            className="font-mono text-xs font-semibold text-foreground hover:underline"
          >
            {row.original.action || 'EVENT'}
          </button>
        ),
      },
      {
        accessorKey: 'eventCategory',
        header: 'Nhóm sự kiện',
        cell: ({ row }) => (
          <Badge variant="outline">{row.original.eventCategory || 'SYSTEM'}</Badge>
        ),
      },
      {
        accessorKey: 'entityType',
        header: 'Đối tượng',
        cell: ({ row }) => (
          <span className="text-sm text-muted-foreground">
            {row.original.entityType || '—'}
          </span>
        ),
      },
      {
        accessorKey: 'actorType',
        header: 'Tác nhân',
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground">{row.original.actorType || 'USER'}</span>
        ),
      },
      {
        accessorKey: 'createdAt',
        header: ({ column }) => <SortableHeader column={column} title="Thời điểm" />,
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
    <div className="space-y-6" data-testid="admin-audit-page">
      <PageHeader
        title="Nhật ký kiểm toán"
        description="Truy vết đầy đủ mọi hành động quản trị, bảo mật và biến động trạng thái hệ thống."
      >
        <Button variant="outline" size="sm" onClick={() => void loadLogs(true)}>
          <IconRefresh className="size-4" /> Làm mới
        </Button>
      </PageHeader>

      {error && <AdminErrorBanner message={error} onRetry={() => void loadLogs(true)} />}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((stat) => (
          <StatCard key={stat.label} stat={stat} />
        ))}
      </div>

      <Tabs value={categoryTab} onValueChange={setCategoryTab}>
        <TabsList>
          {categories.map((cat) => (
            <TabsTrigger key={cat} value={cat}>
              {cat === 'ALL' ? 'Tất cả nhóm' : cat}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {loading ? (
        <AdminTableSkeleton />
      ) : (
        <DataTable
          columns={columns}
          data={filtered}
          searchKey="action"
          searchPlaceholder="Lọc theo mã hành động (vd: LOGIN_SUCCESS)..."
          emptyMessage="Chưa có bản ghi kiểm toán nào."
          columnLabels={{
            action: 'Hành động',
            eventCategory: 'Nhóm sự kiện',
            entityType: 'Đối tượng',
            actorType: 'Tác nhân',
            createdAt: 'Thời điểm',
          }}
        />
      )}

      <Sheet open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <SheetContent side="right" className="overflow-y-auto sm:max-w-lg">
          <SheetHeader>
            <SheetTitle className="font-mono text-sm">{selected?.action}</SheetTitle>
            <SheetDescription>Chi tiết sự kiện kiểm toán và metadata kỹ thuật.</SheetDescription>
          </SheetHeader>
          {selected && (
            <div className="space-y-4 px-4 pb-6 text-sm">
              <div className="flex flex-wrap gap-2">
                <Badge variant="outline">{selected.eventCategory || 'SYSTEM'}</Badge>
                <Badge variant="secondary">{selected.actorType || 'USER'}</Badge>
              </div>
              <Separator />
              <dl className="space-y-3">
                <div>
                  <dt className="text-xs text-muted-foreground">Thời điểm</dt>
                  <dd className="tabular-nums">{formatDateTimeVi(selected.createdAt)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Request ID</dt>
                  <dd className="font-mono text-xs break-all">{selected.requestId || '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Actor User ID</dt>
                  <dd className="font-mono text-xs break-all">{selected.actorUserId || '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Entity</dt>
                  <dd className="font-mono text-xs break-all">
                    {selected.entityType} · {selected.entityId || '—'}
                  </dd>
                </div>
              </dl>
              <Separator />
              <div>
                <p className="mb-2 text-xs font-medium text-muted-foreground">Metadata JSON</p>
                <pre className="max-h-64 overflow-auto rounded-lg border border-border bg-muted p-3 font-mono text-xs">
                  {JSON.stringify(selected.metadata ?? {}, null, 2)}
                </pre>
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
