'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import {
  IconRefresh,
  IconDotsVertical,
  IconEye,
  IconBan,
  IconCheck,
} from '@tabler/icons-react';
import { toast } from 'sonner';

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
import { Avatar, AvatarFallback } from '@/components/admin-core/ui/avatar';
import { Badge } from '@/components/admin-core/ui/badge';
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

interface AdminUserRow {
  id: string;
  displayName?: string;
  email?: string;
  status?: string;
  accountStatus?: string;
  globalRoles?: string[];
  createdAt?: string;
  updatedAt?: string;
}

interface UserReputationRow {
  userId: string;
  eligibleOrderCount: number;
  completedOrderCount: number;
  completionRateBasisPoints?: number | null;
  insufficientData: boolean;
  warningFlag: boolean;
  statusLabelVi: string;
}

/** Ported from OrbynAdmin src/app/(app)/customers/page.tsx (MIT) */
export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [reputationMap, setReputationMap] = useState<Map<string, UserReputationRow>>(new Map());
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusTab, setStatusTab] = useState<'ALL' | 'ACTIVE' | 'SUSPENDED'>('ALL');

  const [selected, setSelected] = useState<AdminUserRow | null>(null);
  const [actionTarget, setActionTarget] = useState<{
    user: AdminUserRow;
    mode: 'suspend' | 'restore';
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadUsers = useCallback(async (manual = false) => {
    setError(null);
    const params = new URLSearchParams({ page: '0', size: '100' });
    if (statusTab !== 'ALL') params.set('status', statusTab);
    const [res, repRes] = await Promise.all([
      clientApi<unknown>(`/admin/users?${params.toString()}`),
      clientApi<UserReputationRow[]>('/admin/reputation/users'),
    ]);
    if (res.ok) {
      const parsed = extractList<AdminUserRow>(res.data);
      setUsers(parsed.items);
      setTotal(parsed.total);
      if (manual) toast.success('Đã làm mới danh bạ người dùng');
    } else {
      setError(res.error || 'Không thể tải danh sách người dùng.');
    }
    if (repRes.ok && Array.isArray(repRes.data)) {
      setReputationMap(new Map(repRes.data.map((r) => [r.userId, r])));
    }
    setLoading(false);
  }, [statusTab]);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ page: '0', size: '100' });
    if (statusTab !== 'ALL') params.set('status', statusTab);
    Promise.all([
      clientApi<unknown>(`/admin/users?${params.toString()}`),
      clientApi<UserReputationRow[]>('/admin/reputation/users'),
    ]).then(([res, repRes]) => {
      if (!active) return;
      if (res.ok) {
        const parsed = extractList<AdminUserRow>(res.data);
        setUsers(parsed.items);
        setTotal(parsed.total);
        setError(null);
      } else {
        setError(res.error || 'Không thể tải danh sách người dùng.');
      }
      if (repRes.ok && Array.isArray(repRes.data)) {
        setReputationMap(new Map(repRes.data.map((r) => [r.userId, r])));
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
    const { user, mode } = actionTarget;
    const res = await clientApi(`/admin/users/${user.id}/${mode}`, {
      method: 'POST',
      body: mode === 'suspend' ? { reason } : undefined,
    });
    setSubmitting(false);
    if (!res.ok) {
      toast.error(res.error || 'Không thể cập nhật trạng thái tài khoản.');
      return;
    }
    toast.success(
      mode === 'suspend'
        ? `Đã tạm khóa tài khoản ${user.displayName || user.id.slice(0, 8)}`
        : `Đã khôi phục tài khoản ${user.displayName || user.id.slice(0, 8)}`
    );
    setActionTarget(null);
    await loadUsers();
  };

  const kpis: AdminStatItem[] = useMemo(() => {
    const activeCount = users.filter((u) => (u.status || u.accountStatus) === 'ACTIVE').length;
    const suspendedCount = users.filter((u) => (u.status || u.accountStatus) === 'SUSPENDED').length;
    const adminCount = users.filter((u) => (u.globalRoles || []).includes('ADMIN')).length;
    return [
      {
        label: 'Tổng tài khoản',
        value: total.toLocaleString('vi-VN'),
        trend: 'neutral',
        hint: 'Tổng người dùng khớp bộ lọc hiện tại',
      },
      {
        label: 'Đang hoạt động',
        value: activeCount.toLocaleString('vi-VN'),
        trend: 'up',
        hint: 'Tài khoản hợp lệ có thể đăng nhập & giao dịch',
      },
      {
        label: 'Đang tạm khóa',
        value: suspendedCount.toLocaleString('vi-VN'),
        trend: suspendedCount > 0 ? 'down' : 'neutral',
        hint: 'Tài khoản bị đình chỉ bởi quản trị viên',
      },
      {
        label: 'Quản trị viên (ADMIN)',
        value: adminCount.toLocaleString('vi-VN'),
        trend: 'neutral',
        hint: 'Tài khoản có quyền truy cập CoVie Admin Console',
      },
    ];
  }, [users, total]);

  const columns: ColumnDef<AdminUserRow>[] = useMemo(
    () => [
      {
        accessorKey: 'displayName',
        header: ({ column }) => <SortableHeader column={column} title="Người dùng" />,
        cell: ({ row }) => {
          const u = row.original;
          const name = u.displayName || 'Người dùng CoVie';
          const initials = name.slice(0, 2).toUpperCase();
          return (
            <button
              type="button"
              onClick={() => setSelected(u)}
              className="flex items-center gap-2.5 text-left"
            >
              <Avatar className="size-8">
                <AvatarFallback>{initials}</AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <div className="truncate font-medium text-foreground hover:underline">{name}</div>
                <div className="truncate font-mono text-xs text-muted-foreground">
                  {u.email || `${u.id.slice(0, 12)}…`}
                </div>
              </div>
            </button>
          );
        },
      },
      {
        accessorKey: 'globalRoles',
        header: 'Vai trò',
        cell: ({ row }) => {
          const roles = row.original.globalRoles || ['USER'];
          return (
            <div className="flex flex-wrap gap-1">
              {roles.map((r) => (
                <Badge key={r} variant={r === 'ADMIN' ? 'default' : 'outline'}>
                  {r}
                </Badge>
              ))}
            </div>
          );
        },
      },
      {
        accessorKey: 'status',
        header: 'Trạng thái',
        cell: ({ row }) => (
          <AdminStatusBadge status={row.original.status || row.original.accountStatus || 'ACTIVE'} />
        ),
      },
      {
        id: 'reputation',
        header: 'Uy tín (POL-07)',
        cell: ({ row }) => {
          const rep = reputationMap.get(row.original.id);
          if (!rep || rep.insufficientData) {
            return (
              <Badge variant="outline" className="text-[11px] text-muted-foreground">
                Chưa đủ dữ liệu
              </Badge>
            );
          }
          const pct =
            rep.completionRateBasisPoints != null
              ? `${Math.round(rep.completionRateBasisPoints / 100)}%`
              : '—';
          return (
            <Badge variant={rep.warningFlag ? 'destructive' : 'secondary'} className="text-[11px]">
              {rep.warningFlag ? `Cảnh báo (${pct})` : `Ổn định (${pct})`}
            </Badge>
          );
        },
      },
      {
        accessorKey: 'createdAt',
        header: ({ column }) => <SortableHeader column={column} title="Ngày tham gia" />,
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
          const u = row.original;
          const st = u.status || u.accountStatus || 'ACTIVE';
          const isSuspended = st === 'SUSPENDED';
          const isAdminAccount = (u.globalRoles || []).includes('ADMIN');
          return (
            <div className="text-right">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon-sm" aria-label="Thao tác người dùng">
                    <IconDotsVertical className="size-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => setSelected(u)}>
                    <IconEye className="size-4" /> Xem hồ sơ
                  </DropdownMenuItem>
                  {!isAdminAccount &&
                    (isSuspended ? (
                      <DropdownMenuItem
                        onSelect={() => setActionTarget({ user: u, mode: 'restore' })}
                      >
                        <IconCheck className="size-4" /> Khôi phục tài khoản
                      </DropdownMenuItem>
                    ) : (
                      <DropdownMenuItem
                        variant="destructive"
                        onSelect={() => setActionTarget({ user: u, mode: 'suspend' })}
                      >
                        <IconBan className="size-4" /> Tạm khóa tài khoản
                      </DropdownMenuItem>
                    ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        },
      },
    ],
    [reputationMap]
  );

  return (
    <div className="space-y-6" data-testid="admin-users-page">
      <PageHeader
        title="Quản lý người dùng"
        description="Danh bạ tài khoản, phân quyền hệ thống và kiểm soát trạng thái truy cập."
      >
        <Button variant="outline" size="sm" onClick={() => void loadUsers(true)}>
          <IconRefresh className="size-4" /> Làm mới
        </Button>
      </PageHeader>

      {error && <AdminErrorBanner message={error} onRetry={() => void loadUsers(true)} />}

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
          <TabsTrigger value="SUSPENDED">Đang tạm khóa</TabsTrigger>
        </TabsList>
      </Tabs>

      {loading ? (
        <AdminTableSkeleton />
      ) : (
        <DataTable
          columns={columns}
          data={users}
          searchKey="displayName"
          searchPlaceholder="Tìm theo tên người dùng..."
          emptyMessage="Không có người dùng nào phù hợp."
          columnLabels={{
            displayName: 'Người dùng',
            globalRoles: 'Vai trò',
            status: 'Trạng thái',
            createdAt: 'Ngày tham gia',
          }}
        />
      )}

      <Sheet open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <SheetContent side="right" className="overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{selected?.displayName || 'Người dùng CoVie'}</SheetTitle>
            <SheetDescription>Thông tin tài khoản trong hệ thống xác thực CoVie.</SheetDescription>
          </SheetHeader>
          {selected && (
            <div className="space-y-4 px-4 pb-6 text-sm">
              <div className="flex flex-wrap gap-2">
                <AdminStatusBadge status={selected.status || selected.accountStatus || 'ACTIVE'} />
                {(selected.globalRoles || []).map((r) => (
                  <Badge key={r} variant={r === 'ADMIN' ? 'default' : 'outline'}>
                    {r}
                  </Badge>
                ))}
              </div>
              <Separator />
              <dl className="space-y-3">
                <div>
                  <dt className="text-xs text-muted-foreground">ID người dùng</dt>
                  <dd className="font-mono text-xs break-all">{selected.id}</dd>
                </div>
                {selected.email && (
                  <div>
                    <dt className="text-xs text-muted-foreground">Email</dt>
                    <dd className="font-medium">{selected.email}</dd>
                  </div>
                )}
                <div>
                  <dt className="text-xs text-muted-foreground">Ngày tạo</dt>
                  <dd className="tabular-nums">{formatDateTimeVi(selected.createdAt)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Cập nhật gần nhất</dt>
                  <dd className="tabular-nums">{formatDateTimeVi(selected.updatedAt)}</dd>
                </div>
              </dl>
            </div>
          )}
        </SheetContent>
      </Sheet>

      <ConfirmReasonDialog
        open={!!actionTarget}
        onOpenChange={(o) => !o && setActionTarget(null)}
        title={
          actionTarget?.mode === 'suspend'
            ? `Tạm khóa tài khoản ${actionTarget.user.displayName || ''}`
            : `Khôi phục tài khoản ${actionTarget?.user.displayName || ''}`
        }
        description={
          actionTarget?.mode === 'suspend'
            ? 'Tài khoản bị tạm khóa sẽ lập tức bị thu hồi phiên đăng nhập hiện tại và không thể giao dịch.'
            : 'Tài khoản sẽ được mở khóa trở lại trạng thái ACTIVE.'
        }
        confirmLabel={actionTarget?.mode === 'suspend' ? 'Xác nhận tạm khóa' : 'Khôi phục tài khoản'}
        confirmVariant={actionTarget?.mode === 'suspend' ? 'destructive' : 'default'}
        requireReason={actionTarget?.mode === 'suspend'}
        loading={submitting}
        onConfirm={handleConfirmAction}
      />
    </div>
  );
}
