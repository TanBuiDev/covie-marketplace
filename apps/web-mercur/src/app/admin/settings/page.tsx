'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { IconRefresh, IconEdit, IconTool, IconSettings } from '@tabler/icons-react';
import { toast } from '@/lib/notifications';

import Link from 'next/link';
import { PAYMENT_LOCK_KEY } from '@/lib/billing-payment-lock';
import { clientApi } from '@/lib/covie-api';
import { PageHeader } from '@/components/admin-core/page-header';
import {
  AdminErrorBanner,
  AdminTableSkeleton,
  ConfirmReasonDialog,
} from '@/components/admin-core/admin-helpers';
import { Badge } from '@/components/admin-core/ui/badge';
import { Button } from '@/components/admin-core/ui/button';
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

interface SettingDefinition {
  key: string;
  valueType: string;
  defaultValue: unknown;
  allowedScopes: string[];
  resolutionOrder?: string[];
}

interface SettingDetailPayload {
  key: string;
  effectiveValue?: unknown;
  resolvedSetting?: { version?: number; value?: unknown; scopeType?: string } | null;
}

/** Ported from OrbynAdmin src/app/(app)/settings/page.tsx (MIT) */
export default function AdminSettingsPage() {
  const [definitions, setDefinitions] = useState<SettingDefinition[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const [editDef, setEditDef] = useState<SettingDefinition | null>(null);
  const [editDetail, setEditDetail] = useState<SettingDetailPayload | null>(null);
  const [editValue, setEditValue] = useState('');
  const [editReason, setEditReason] = useState('');
  const [saving, setSaving] = useState(false);

  const [maintenanceTarget, setMaintenanceTarget] = useState<'ratings' | 'reputation' | null>(null);
  const [maintBusy, setMaintBusy] = useState(false);

  const loadSettings = useCallback(async (manual = false) => {
    setError(null);
    const res = await clientApi<SettingDefinition[]>('/admin/settings');
    if (res.ok && Array.isArray(res.data)) {
      setDefinitions(res.data);
      if (manual) toast.success('Đã làm mới danh sách cài đặt hệ thống');
    } else {
      setError(res.error || 'Không thể tải danh sách cài đặt hệ thống.');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    clientApi<SettingDefinition[]>('/admin/settings').then((res) => {
      if (!active) return;
      if (res.ok && Array.isArray(res.data)) {
        setDefinitions(res.data);
        setError(null);
      } else {
        setError(res.error || 'Không thể tải danh sách cài đặt hệ thống.');
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const openEditor = async (def: SettingDefinition) => {
    setEditDef(def);
    setEditDetail(null);
    setEditValue(String(def.defaultValue ?? ''));
    setEditReason('');
    const res = await clientApi<SettingDetailPayload>(
      `/admin/settings/${encodeURIComponent(def.key)}`
    );
    if (res.ok && res.data) {
      setEditDetail(res.data);
      const val = res.data.effectiveValue ?? def.defaultValue;
      setEditValue(typeof val === 'object' ? JSON.stringify(val) : String(val ?? ''));
    }
  };

  const handleSaveSetting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editDef) return;
    setSaving(true);
    let parsedValue: unknown = editValue;
    if (editDef.valueType === 'BOOLEAN') {
      parsedValue = editValue.trim().toLowerCase() === 'true';
    } else if (editDef.valueType === 'INTEGER' || editDef.valueType === 'NUMBER') {
      parsedValue = Number(editValue);
    }
    const version = editDetail?.resolvedSetting?.version;
    const res = await clientApi(`/admin/settings/${encodeURIComponent(editDef.key)}`, {
      method: 'PATCH',
      headers: version !== undefined ? { 'If-Match': `"v${version}"` } : undefined,
      body: {
        scopeType: editDef.allowedScopes?.[0] || 'GLOBAL',
        value: parsedValue,
        reason: editReason.trim() || 'Cập nhật từ CoVie Admin Console',
      },
    });
    setSaving(false);
    if (!res.ok) {
      toast.error(res.error || 'Không thể cập nhật cài đặt hệ thống.');
      return;
    }
    toast.success(`Đã cập nhật cài đặt ${editDef.key}`);
    setEditDef(null);
    await loadSettings();
  };

  const handleMaintenance = async (reason: string) => {
    if (!maintenanceTarget) return;
    setMaintBusy(true);
    const res = await clientApi(`/admin/maintenance/${maintenanceTarget}/rebuild`, {
      method: 'POST',
      headers: { 'X-Admin-Reason': reason },
      body: { scope: 'ALL' },
    });
    setMaintBusy(false);
    if (!res.ok) {
      toast.error(res.error || 'Không thể chạy tác vụ bảo trì.');
      return;
    }
    toast.success(
      maintenanceTarget === 'ratings'
        ? 'Đã kích hoạt tính lại điểm đánh giá toàn sàn'
        : 'Đã kích hoạt tính lại chỉ số uy tín đối tác'
    );
    setMaintenanceTarget(null);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return definitions;
    return definitions.filter((d) => d.key.toLowerCase().includes(q));
  }, [definitions, search]);

  return (
    <div className="space-y-6" data-testid="admin-settings-page">
      <PageHeader
        title="Cài đặt hệ thống & Bảo trì"
        description="Quản lý tham số vận hành toàn sàn, feature flags và tác vụ đồng bộ dữ liệu an toàn."
      >
        <Button variant="outline" size="sm" onClick={() => void loadSettings(true)}>
          <IconRefresh className="size-4" /> Làm mới
        </Button>
      </PageHeader>

      {error && <AdminErrorBanner message={error} onRetry={() => void loadSettings(true)} />}

      <Tabs defaultValue="parameters">
        <TabsList>
          <TabsTrigger value="parameters">
            <IconSettings className="size-4" /> Tham số & Feature Flags ({definitions.length})
          </TabsTrigger>
          <TabsTrigger value="maintenance">
            <IconTool className="size-4" /> Công cụ bảo trì hệ thống
          </TabsTrigger>
        </TabsList>

        <TabsContent value="parameters" className="space-y-4 pt-2">
          <div className="max-w-sm">
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Lọc theo khóa cấu hình (vd: billing., social.)..."
            />
          </div>

          {loading ? (
            <AdminTableSkeleton rows={6} />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {filtered.map((def) => (
                <Card key={def.key} size="sm">
                  <CardContent className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <p className="truncate font-mono text-xs font-semibold text-foreground">
                        {def.key}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="outline">{def.valueType}</Badge>
                        {def.allowedScopes.map((sc) => (
                          <Badge key={sc} variant="secondary">
                            {sc}
                          </Badge>
                        ))}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Mặc định:{' '}
                        <span className="font-mono text-foreground">
                          {JSON.stringify(def.defaultValue)}
                        </span>
                      </p>
                    </div>
                    {def.key === PAYMENT_LOCK_KEY ? (
                      <Button variant="outline" size="xs" asChild><Link href="/admin/billing#payment-lock">Quản lý khóa thanh toán</Link></Button>
                    ) : <Button
                      variant="outline"
                      size="xs"
                      onClick={() => void openEditor(def)}
                    >
                      <IconEdit className="size-3.5" /> Cấu hình
                    </Button>}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="maintenance" className="pt-2">
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Tính lại điểm đánh giá (Ratings Rebuild)</CardTitle>
                <CardDescription>
                  Đồng bộ hóa lại tổng hợp sao đánh giá của cửa hàng và sản phẩm từ dữ liệu gốc.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button variant="outline" onClick={() => setMaintenanceTarget('ratings')}>
                  Chạy Ratings Rebuild
                </Button>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Tính lại chỉ số uy tín (Reputation Rebuild)</CardTitle>
                <CardDescription>
                  Tính toán lại tỷ lệ hoàn tất đơn và độ tin cậy của đối tác trên toàn sàn.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button variant="outline" onClick={() => setMaintenanceTarget('reputation')}>
                  Chạy Reputation Rebuild
                </Button>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>

      <Dialog open={!!editDef} onOpenChange={(o) => !o && setEditDef(null)}>
        <DialogContent>
          <form onSubmit={handleSaveSetting} className="space-y-4">
            <DialogHeader>
              <DialogTitle className="font-mono text-sm">{editDef?.key}</DialogTitle>
              <DialogDescription>
                Kiểu dữ liệu: {editDef?.valueType} · Phạm vi: {editDef?.allowedScopes.join(', ')}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="setting-val">Giá trị hiệu lực</Label>
                <Input
                  id="setting-val"
                  value={editValue}
                  onChange={(e) => setEditValue(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="setting-reason">Lý do thay đổi</Label>
                <Input
                  id="setting-reason"
                  value={editReason}
                  onChange={(e) => setEditReason(e.target.value)}
                  placeholder="Ghi chú kiểm toán..."
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditDef(null)}>
                Hủy
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Đang lưu...' : 'Lưu cài đặt'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmReasonDialog
        open={!!maintenanceTarget}
        onOpenChange={(o) => !o && setMaintenanceTarget(null)}
        title={
          maintenanceTarget === 'ratings'
            ? 'Xác nhận chạy Ratings Rebuild'
            : 'Xác nhận chạy Reputation Rebuild'
        }
        description="Tác vụ bảo trì yêu cầu lý do quản trị (X-Admin-Reason) và sẽ được ghi vào nhật ký kiểm toán."
        confirmLabel="Thực thi bảo trì"
        confirmVariant="default"
        loading={maintBusy}
        onConfirm={handleMaintenance}
      />
    </div>
  );
}
