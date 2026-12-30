'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { IconRefresh, IconPlus, IconEdit } from '@tabler/icons-react';
import { toast } from '@/lib/notifications';

import { clientApi } from '@/lib/covie-api';
import { PageHeader } from '@/components/admin-core/page-header';
import { StatCard, type AdminStatItem } from '@/components/admin-core/stat-card';
import { DataTable, SortableHeader } from '@/components/admin-core/data-table';
import {
  AdminErrorBanner,
  AdminStatusBadge,
  AdminTableSkeleton,
  formatDateTimeVi,
} from '@/components/admin-core/admin-helpers';
import { Button } from '@/components/admin-core/ui/button';
import { Input } from '@/components/admin-core/ui/input';
import { Label } from '@/components/admin-core/ui/label';
import { Switch } from '@/components/admin-core/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/admin-core/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/admin-core/ui/dialog';

interface AdminZoneRow {
  id: string;
  parentId?: string | null;
  areaType: string;
  name: string;
  slug: string;
  status: string;
  sortOrder: number;
  createdAt?: string;
}

const AREA_TYPES = ['CITY', 'DISTRICT', 'WARD', 'ZONE', 'BUILDING'];

function slugifyZone(s: string) {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

/** Shared OrbynAdmin Zones / Location Areas Manager used by both /admin/zones and /admin/locations */
export function AdminZonesManager() {
  const [zones, setZones] = useState<AdminZoneRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<AdminZoneRow | null>(null);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [areaType, setAreaType] = useState('WARD');
  const [parentId, setParentId] = useState('NONE');
  const [sortOrder, setSortOrder] = useState('0');
  const [saving, setSaving] = useState(false);

  const loadZones = useCallback(async (manual = false) => {
    setError(null);
    const res = await clientApi<AdminZoneRow[]>('/admin/location-areas');
    if (res.ok && Array.isArray(res.data)) {
      setZones(res.data);
      if (manual) toast.success('Đã làm mới cây địa bàn');
    } else {
      setError(res.error || 'Không thể tải danh sách địa bàn.');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    clientApi<AdminZoneRow[]>('/admin/location-areas').then((res) => {
      if (!active) return;
      if (res.ok && Array.isArray(res.data)) {
        setZones(res.data);
        setError(null);
      } else {
        setError(res.error || 'Không thể tải danh sách địa bàn.');
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const parentMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const z of zones) m.set(z.id, z.name);
    return m;
  }, [zones]);

  const toggleStatus = useCallback(
    async (z: AdminZoneRow) => {
      setBusyId(z.id);
      const nextStatus = z.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
      const res = await clientApi(`/admin/location-areas/${z.id}/status`, {
        method: 'PATCH',
        body: { status: nextStatus },
      });
      setBusyId(null);
      if (!res.ok) {
        toast.error(res.error || 'Không thể cập nhật trạng thái khu vực.');
        return;
      }
      toast.success(
        `Đã chuyển “${z.name}” sang ${nextStatus === 'ACTIVE' ? 'Hoạt động' : 'Tạm ngưng'}`
      );
      await loadZones();
    },
    [loadZones]
  );

  const openCreate = () => {
    setEditing(null);
    setName('');
    setSlug('');
    setAreaType('WARD');
    setParentId('NONE');
    setSortOrder('0');
    setFormOpen(true);
  };

  const openEdit = (z: AdminZoneRow) => {
    setEditing(z);
    setName(z.name);
    setSlug(z.slug);
    setAreaType(z.areaType);
    setParentId(z.parentId || 'NONE');
    setSortOrder(String(z.sortOrder ?? 0));
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    const body = {
      name: name.trim(),
      slug: (slug.trim() || slugifyZone(name)).trim(),
      areaType,
      parentId: parentId === 'NONE' ? null : parentId,
      sortOrder: Number(sortOrder) || 0,
    };
    const res = editing
      ? await clientApi(`/admin/location-areas/${editing.id}`, { method: 'PUT', body })
      : await clientApi('/admin/location-areas', { method: 'POST', body });
    setSaving(false);
    if (!res.ok) {
      toast.error(res.error || 'Không thể lưu khu vực.');
      return;
    }
    toast.success(editing ? 'Đã cập nhật khu vực' : 'Đã tạo khu vực mới');
    setFormOpen(false);
    await loadZones();
  };

  const kpis: AdminStatItem[] = useMemo(() => {
    const active = zones.filter((z) => z.status === 'ACTIVE').length;
    const roots = zones.filter((z) => !z.parentId).length;
    return [
      {
        label: 'Tổng địa bàn',
        value: zones.length.toLocaleString('vi-VN'),
        trend: 'neutral',
        hint: 'Thành phố, quận/huyện, phường/xã & khu dân cư',
      },
      {
        label: 'Đang phủ sóng',
        value: active.toLocaleString('vi-VN'),
        trend: 'up',
        hint: 'Địa bàn cho phép chọn trên chợ CoVie',
      },
      {
        label: 'Địa bàn gốc',
        value: roots.toLocaleString('vi-VN'),
        trend: 'neutral',
        hint: 'Cấp vùng lớn nhất trong cây địa lý',
      },
      {
        label: 'Ngừng phủ sóng',
        value: (zones.length - active).toLocaleString('vi-VN'),
        trend: 'neutral',
        hint: 'Khu vực tạm ẩn khỏi bộ lọc mua sắm',
      },
    ];
  }, [zones]);

  const columns: ColumnDef<AdminZoneRow>[] = useMemo(
    () => [
      {
        accessorKey: 'name',
        header: ({ column }) => <SortableHeader column={column} title="Tên khu vực" />,
        cell: ({ row }) => {
          const z = row.original;
          const pName = z.parentId ? parentMap.get(z.parentId) : null;
          return (
            <div>
              <div className="font-medium text-foreground">{z.name}</div>
              <div className="text-xs text-muted-foreground">
                {pName ? `Thuộc: ${pName}` : 'Khu vực gốc'}
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: 'areaType',
        header: 'Cấp địa bàn',
        cell: ({ row }) => <AdminStatusBadge status={row.original.areaType} />,
      },
      {
        accessorKey: 'slug',
        header: 'Slug',
        cell: ({ row }) => (
          <span className="font-mono text-xs text-muted-foreground">{row.original.slug}</span>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Kích hoạt',
        cell: ({ row }) => {
          const z = row.original;
          return (
            <div className="flex items-center gap-2">
              <Switch
                checked={z.status === 'ACTIVE'}
                disabled={busyId === z.id}
                onCheckedChange={() => void toggleStatus(z)}
                aria-label={`Bật tắt khu vực ${z.name}`}
              />
              <AdminStatusBadge status={z.status} />
            </div>
          );
        },
      },
      {
        accessorKey: 'createdAt',
        header: 'Ngày tạo',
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
            <Button variant="ghost" size="sm" onClick={() => openEdit(row.original)}>
              <IconEdit className="size-4" /> Sửa
            </Button>
          </div>
        ),
      },
    ],
    [busyId, parentMap, toggleStatus]
  );

  return (
    <div className="space-y-6" data-testid="admin-zones-page">
      <PageHeader
        title="Địa bàn & Khu vực phủ sóng"
        description="Quản lý cây khu vực giao hàng, phân khu, tòa nhà và trạng thái hoạt động địa phương."
      >
        <Button variant="outline" size="sm" onClick={() => void loadZones(true)}>
          <IconRefresh className="size-4" /> Làm mới
        </Button>
        <Button size="sm" onClick={openCreate}>
          <IconPlus className="size-4" /> Thêm khu vực
        </Button>
      </PageHeader>

      {error && <AdminErrorBanner message={error} onRetry={() => void loadZones(true)} />}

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
          data={zones}
          searchKey="name"
          searchPlaceholder="Tìm theo tên khu vực, phường/xã..."
          emptyMessage="Chưa có khu vực địa bàn nào."
          columnLabels={{
            name: 'Tên khu vực',
            areaType: 'Cấp địa bàn',
            slug: 'Slug',
            status: 'Kích hoạt',
            createdAt: 'Ngày tạo',
          }}
        />
      )}

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent>
          <form onSubmit={handleSave} className="space-y-4">
            <DialogHeader>
              <DialogTitle>{editing ? 'Chỉnh sửa khu vực' : 'Thêm khu vực mới'}</DialogTitle>
              <DialogDescription>
                Thiết lập khu vực địa lý dùng cho lọc gian hàng và định vị địa phương.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="zone-name">Tên khu vực</Label>
                <Input
                  id="zone-name"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (!editing) setSlug(slugifyZone(e.target.value));
                  }}
                  placeholder="Ví dụ: Vinhomes Grand Park"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="zone-slug">Slug</Label>
                <Input
                  id="zone-slug"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Cấp địa bàn</Label>
                  <Select value={areaType} onValueChange={setAreaType}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {AREA_TYPES.map((t) => (
                        <SelectItem key={t} value={t}>
                          {t}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="zone-sort">Thứ tự</Label>
                  <Input
                    id="zone-sort"
                    type="number"
                    value={sortOrder}
                    onChange={(e) => setSortOrder(e.target.value)}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Khu vực cha</Label>
                <Select value={parentId} onValueChange={setParentId}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">Không có (khu vực gốc)</SelectItem>
                    {zones
                      .filter((z) => z.id !== editing?.id)
                      .map((z) => (
                        <SelectItem key={z.id} value={z.id}>
                          {z.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                Hủy
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Đang lưu...' : editing ? 'Lưu thay đổi' : 'Thêm khu vực'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
