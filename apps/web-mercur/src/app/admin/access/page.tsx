'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  IconRefresh,
  IconShieldLock,
  IconUsers,
  IconKey,
  IconEdit,
  IconInfoCircle,
} from '@tabler/icons-react';
import { toast } from '@/lib/notifications';

import { clientApi } from '@/lib/covie-api';
import { PageHeader } from '@/components/admin-core/page-header';
import { StatCard, type AdminStatItem } from '@/components/admin-core/stat-card';
import { AdminErrorBanner, AdminStatusBadge } from '@/components/admin-core/admin-helpers';
import { Button } from '@/components/admin-core/ui/button';
import { Badge } from '@/components/admin-core/ui/badge';
import { Input } from '@/components/admin-core/ui/input';
import { Label } from '@/components/admin-core/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/admin-core/ui/tabs';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/admin-core/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/admin-core/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/admin-core/ui/table';

interface AdminGroupMember {
  userId: string;
  displayName: string;
  email?: string | null;
  accountStatus: string;
  globalAdmin: boolean;
  implicitLegacySystemAdmin: boolean;
  assignedGroups: string[];
  effectiveGroups: string[];
  financeRole?: string | null;
}

interface FixedGroupDefinition {
  code: string;
  nameVi: string;
  scopeVi: string;
  allowedCapabilities: string[];
}

interface MyAdminAccess {
  userId: string;
  globalRoles: string[];
  adminGroups: string[];
  systemAdmin: boolean;
  financeRole?: string | null;
}

const FIXED_GROUPS = [
  { code: 'SYSTEM_ADMIN', label: 'Quản trị hệ thống (SYSTEM_ADMIN)' },
  { code: 'MODERATION', label: 'Kiểm duyệt (MODERATION)' },
  { code: 'FINANCE', label: 'Tài chính (FINANCE)' },
  { code: 'SUPPORT', label: 'Chăm sóc khách hàng (SUPPORT)' },
];

const GROUP_SHORT_VI: Record<string, string> = {
  SYSTEM_ADMIN: 'Quản trị hệ thống',
  MODERATION: 'Kiểm duyệt',
  FINANCE: 'Tài chính',
  SUPPORT: 'CSKH',
};

/** Fixed 4-group RBAC management wired to live Phase 05 backend APIs (POL-05) */
export default function AdminAccessPage() {
  const [members, setMembers] = useState<AdminGroupMember[]>([]);
  const [definitions, setDefinitions] = useState<FixedGroupDefinition[]>([]);
  const [myAccess, setMyAccess] = useState<MyAdminAccess | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editing, setEditing] = useState<AdminGroupMember | null>(null);
  const [selectedGroups, setSelectedGroups] = useState<string[]>([]);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async (manual = false) => {
    setError(null);
    const [memRes, defRes, meRes] = await Promise.all([
      clientApi<AdminGroupMember[]>('/admin/access/groups'),
      clientApi<FixedGroupDefinition[]>('/admin/access/definitions'),
      clientApi<MyAdminAccess>('/admin/access/me'),
    ]);
    if (memRes.ok && Array.isArray(memRes.data)) {
      setMembers(memRes.data);
    } else {
      setError(memRes.error || 'Không thể tải danh sách nhân sự quản trị.');
    }
    if (defRes.ok && Array.isArray(defRes.data)) {
      setDefinitions(defRes.data);
    }
    if (meRes.ok && meRes.data) {
      setMyAccess(meRes.data);
    }
    if (manual && memRes.ok) {
      toast.success('Đã làm mới danh sách phân quyền quản trị');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      clientApi<AdminGroupMember[]>('/admin/access/groups'),
      clientApi<FixedGroupDefinition[]>('/admin/access/definitions'),
      clientApi<MyAdminAccess>('/admin/access/me'),
    ]).then(([memRes, defRes, meRes]) => {
      if (!active) return;
      if (memRes.ok && Array.isArray(memRes.data)) {
        setMembers(memRes.data);
        setError(null);
      } else {
        setError(memRes.error || 'Không thể tải danh sách nhân sự quản trị.');
      }
      if (defRes.ok && Array.isArray(defRes.data)) setDefinitions(defRes.data);
      if (meRes.ok && meRes.data) setMyAccess(meRes.data);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const openEditGroups = (member: AdminGroupMember) => {
    setEditing(member);
    setSelectedGroups(member.assignedGroups.length > 0 ? [...member.assignedGroups] : [...member.effectiveGroups]);
    setReason('');
  };

  const toggleGroup = (code: string) => {
    setSelectedGroups((prev) =>
      prev.includes(code) ? prev.filter((g) => g !== code) : [...prev, code]
    );
  };

  const handleSaveGroups = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (selectedGroups.length === 0) {
      toast.error('Cần chọn ít nhất một nhóm quyền cố định.');
      return;
    }
    setSaving(true);
    const res = await clientApi<AdminGroupMember>(`/admin/access/groups/${editing.userId}`, {
      method: 'PUT',
      body: { groups: selectedGroups, reason: reason.trim() || 'Cập nhật nhóm quyền cố định (POL-05)' },
    });
    setSaving(false);
    if (!res.ok) {
      toast.error(res.error || 'Không thể cập nhật nhóm quyền.');
      return;
    }
    toast.success(`Đã cập nhật nhóm quyền cho ${editing.displayName} (đã ghi nhật ký kiểm toán)`);
    setEditing(null);
    await loadData();
  };

  const kpis: AdminStatItem[] = [
    {
      label: 'Nhân sự quản trị / vận hành',
      value: members.length.toLocaleString('vi-VN'),
      trend: 'neutral',
      hint: 'Bao gồm Admin hệ thống và tài khoản được gán nhóm cố định',
    },
    {
      label: 'Nhóm quyền cố định (POL-05)',
      value: '4',
      badgeText: 'Thực thi backend',
      trend: 'up',
      hint: 'SYSTEM_ADMIN · MODERATION · FINANCE · SUPPORT',
    },
    {
      label: 'Nhóm hiện tại của bạn',
      value: String(myAccess?.adminGroups?.length ?? 0),
      badgeText: myAccess?.systemAdmin ? 'SYSTEM_ADMIN' : 'Scoped',
      trend: 'neutral',
      hint: (myAccess?.adminGroups || []).map((g) => GROUP_SHORT_VI[g] || g).join(', ') || '—',
    },
    {
      label: 'Phân quyền Billing',
      value: 'finance-access',
      badgeText: 'Tái sử dụng',
      trend: 'up',
      hint: 'Gắn với bảng billing_finance_permissions hiện hữu',
    },
  ];

  return (
    <div className="space-y-6" data-testid="admin-access-page">
      <PageHeader
        title="Nhân sự & Phân quyền (POL-05)"
        description="Thực thi 4 nhóm quyền cố định tại backend, tái sử dụng finance-access cho Billing và ghi nhận nhật ký kiểm toán mọi thay đổi."
      >
        <Button variant="outline" size="sm" onClick={() => void loadData(true)}>
          <IconRefresh className="size-4" /> Làm mới
        </Button>
        <Button variant="outline" size="sm" asChild>
          <Link href="/admin/audit">Nhật ký kiểm toán</Link>
        </Button>
      </PageHeader>

      {error && <AdminErrorBanner message={error} onRetry={() => void loadData(true)} />}

      <div className="flex items-start gap-3 rounded-lg border border-border bg-muted/40 p-3.5 text-sm">
        <IconInfoCircle className="mt-0.5 size-4 shrink-0 text-primary" />
        <p className="text-muted-foreground">
          <strong className="text-foreground">Quyết định POL-05:</strong> Hệ thống áp dụng đúng 4 nhóm quyền cố định
          (Quản trị hệ thống, Kiểm duyệt, Tài chính, CSKH) và thực thi theo từng thao tác trên API.{' '}
          <Badge variant="outline" className="ml-1">
            Trình tạo vai trò tùy ý: Hoãn theo POL-05
          </Badge>
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((stat) => (
          <StatCard key={stat.label} stat={stat} />
        ))}
      </div>

      <Tabs defaultValue="members">
        <TabsList>
          <TabsTrigger value="members">
            <IconUsers className="size-4" /> Nhân sự & Nhóm quyền ({members.length})
          </TabsTrigger>
          <TabsTrigger value="matrix">
            <IconShieldLock className="size-4" /> 4 nhóm quyền cố định
          </TabsTrigger>
          <TabsTrigger value="sessions">
            <IconKey className="size-4" /> Chính sách phiên & Billing
          </TabsTrigger>
        </TabsList>

        <TabsContent value="members" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>Tài khoản có quyền truy cập Admin Console</CardTitle>
              <CardDescription>
                Quản trị viên hệ thống (SYSTEM_ADMIN) có thể gán 1 hoặc nhiều nhóm cố định. Tài khoản ADMIN cũ chưa gán nhóm riêng được bảo toàn toàn quyền SYSTEM_ADMIN.
              </CardDescription>
            </CardHeader>
            <CardContent className="px-0">
              <Table data-testid="admin-access-members-table">
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-4">Nhân sự</TableHead>
                    <TableHead>Nhóm quyền hiệu lực</TableHead>
                    <TableHead>Billing finance-access</TableHead>
                    <TableHead>Trạng thái</TableHead>
                    <TableHead className="pr-4 text-right">Thao tác</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={5} className="py-6 text-center text-sm text-muted-foreground">
                        Đang tải danh sách nhân sự...
                      </TableCell>
                    </TableRow>
                  ) : members.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="py-6 text-center text-sm text-muted-foreground">
                        Chưa có tài khoản quản trị nào.
                      </TableCell>
                    </TableRow>
                  ) : (
                    members.map((m) => (
                      <TableRow key={m.userId}>
                        <TableCell className="pl-4">
                          <div className="font-medium text-foreground">{m.displayName}</div>
                          <div className="text-xs text-muted-foreground">
                            {m.email || m.userId.slice(0, 8)}
                            {m.implicitLegacySystemAdmin && ' · Global ADMIN mặc định'}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {m.effectiveGroups.map((g) => (
                              <Badge key={g} variant={g === 'SYSTEM_ADMIN' ? 'default' : 'secondary'}>
                                {GROUP_SHORT_VI[g] || g}
                              </Badge>
                            ))}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {m.financeRole ? <Badge variant="outline">{m.financeRole}</Badge> : 'Chưa gán riêng'}
                        </TableCell>
                        <TableCell>
                          <AdminStatusBadge status={m.accountStatus} />
                        </TableCell>
                        <TableCell className="pr-4 text-right">
                          {myAccess?.systemAdmin ? (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => openEditGroups(m)}
                              data-testid={`edit-groups-${m.userId}`}
                            >
                              <IconEdit className="size-3.5" /> Gán nhóm
                            </Button>
                          ) : (
                            <span className="text-xs text-muted-foreground">Chỉ đọc</span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="matrix" className="mt-4">
          <div className="grid gap-4 md:grid-cols-2">
            {definitions.map((def) => (
              <Card key={def.code}>
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="text-base">{def.nameVi}</CardTitle>
                    <Badge variant={def.code === 'SYSTEM_ADMIN' ? 'default' : 'secondary'}>
                      {def.code}
                    </Badge>
                  </div>
                  <CardDescription>{def.scopeVi}</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex flex-wrap gap-1.5">
                    {def.allowedCapabilities.map((cap) => (
                      <Badge key={cap} variant="outline" className="font-mono text-[11px]">
                        {cap}
                      </Badge>
                    ))}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="sessions" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>Chính sách phiên & Ranh giới quyền Tài chính</CardTitle>
              <CardDescription>Bảo mật phiên đăng nhập hiện hành trên CoVie</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-muted-foreground">
              <div className="rounded-lg border border-border p-3">
                <p className="font-medium text-foreground">Phiên HttpOnly JWT + CSRF Token</p>
                <p className="mt-1">
                  Toàn bộ thao tác ghi trong Admin Console yêu cầu cookie phiên HttpOnly, xác thực X-CSRF-Token và kiểm tra nhóm quyền trực tiếp tại tầng backend.
                </p>
              </div>
              <div className="rounded-lg border border-border p-3">
                <p className="font-medium text-foreground">Tái sử dụng finance-access cho Seller Billing</p>
                <p className="mt-1">
                  Nhân viên CSKH hoặc Kiểm duyệt không thể tự cấp quyền tài chính (`POST /api/v1/admin/billing/finance-access` trả về HTTP 403). Mọi thay đổi nhóm quyền đều được lưu vào Nhật ký kiểm toán.
                </p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <form onSubmit={handleSaveGroups} className="space-y-4">
            <DialogHeader>
              <DialogTitle>Cập nhật nhóm quyền cố định</DialogTitle>
              <DialogDescription>
                Tài khoản: <strong className="text-foreground">{editing?.displayName}</strong>. Mọi thay đổi được ghi vào nhật ký kiểm toán.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2">
              <Label>Chọn nhóm quyền áp dụng (POL-05)</Label>
              <div className="space-y-2 rounded-lg border border-border p-3">
                {FIXED_GROUPS.map((g) => (
                  <label key={g.code} className="flex cursor-pointer items-center gap-2.5 text-sm">
                    <input
                      type="checkbox"
                      checked={selectedGroups.includes(g.code)}
                      onChange={() => toggleGroup(g.code)}
                      className="size-4 rounded border-border"
                    />
                    <span>{g.label}</span>
                  </label>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="access-reason">Lý do thay đổi (ghi audit)</Label>
              <Input
                id="access-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Ví dụ: Phân công nhân sự CSKH xử lý khiếu nại đơn hàng"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditing(null)}>
                Hủy
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Đang lưu...' : 'Lưu nhóm quyền'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
