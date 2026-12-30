'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import {
  IconRefresh,
  IconPlus,
  IconDotsVertical,
  IconEdit,
  IconTrash,
  IconListDetails,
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
} from '@/components/admin-core/admin-helpers';
import { Button } from '@/components/admin-core/ui/button';
import { Input } from '@/components/admin-core/ui/input';
import { Label } from '@/components/admin-core/ui/label';
import { Badge } from '@/components/admin-core/ui/badge';
import { Tabs, TabsList, TabsTrigger } from '@/components/admin-core/ui/tabs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/admin-core/ui/select';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/admin-core/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/admin-core/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/admin-core/ui/alert-dialog';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/admin-core/ui/sheet';

interface AdminCategoryRow {
  id: string;
  parentId?: string | null;
  name: string;
  slug: string;
  catalogType: 'PRODUCT' | 'SERVICE';
  status: string;
  sortOrder: number;
  attributeCount?: number;
}

interface CategoryDetailPayload extends AdminCategoryRow {
  attributes?: Array<{
    id: string;
    name: string;
    code: string;
    dataType: string;
    required?: boolean;
    options?: Array<{ id: string; label: string; value?: string }>;
  }>;
}

function slugifyVi(str: string) {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

/** Ported from OrbynAdmin src/app/(app)/categories/page.tsx (MIT) */
export default function AdminCategoriesPage() {
  const [categories, setCategories] = useState<AdminCategoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [typeTab, setTypeTab] = useState<'ALL' | 'PRODUCT' | 'SERVICE'>('ALL');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<AdminCategoryRow | null>(null);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [catalogType, setCatalogType] = useState<'PRODUCT' | 'SERVICE'>('PRODUCT');
  const [parentId, setParentId] = useState<string>('NONE');
  const [sortOrder, setSortOrder] = useState('0');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<AdminCategoryRow | null>(null);
  const [detailCat, setDetailCat] = useState<CategoryDetailPayload | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);

  const loadCategories = useCallback(async (manual = false) => {
    setError(null);
    const res = await clientApi<AdminCategoryRow[]>('/admin/categories');
    if (res.ok && Array.isArray(res.data)) {
      setCategories(res.data);
      if (manual) toast.success('Đã làm mới danh mục hệ thống');
    } else {
      setError(res.error || 'Không thể tải danh mục hệ thống.');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    clientApi<AdminCategoryRow[]>('/admin/categories').then((res) => {
      if (!active) return;
      if (res.ok && Array.isArray(res.data)) {
        setCategories(res.data);
        setError(null);
      } else {
        setError(res.error || 'Không thể tải danh mục hệ thống.');
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setSlug('');
    setCatalogType('PRODUCT');
    setParentId('NONE');
    setSortOrder('0');
    setFormOpen(true);
  };

  const openEdit = (cat: AdminCategoryRow) => {
    setEditing(cat);
    setName(cat.name);
    setSlug(cat.slug);
    setCatalogType(cat.catalogType);
    setParentId(cat.parentId || 'NONE');
    setSortOrder(String(cat.sortOrder ?? 0));
    setFormOpen(true);
  };

  const openAttributes = async (cat: AdminCategoryRow) => {
    setDetailOpen(true);
    setDetailCat(cat);
    const res = await clientApi<CategoryDetailPayload>(`/admin/categories/${cat.id}`);
    if (res.ok && res.data) {
      setDetailCat(res.data);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Vui lòng nhập tên danh mục');
      return;
    }
    setSaving(true);
    const payload = {
      name: name.trim(),
      slug: (slug.trim() || slugifyVi(name)).trim(),
      catalogType,
      parentId: parentId === 'NONE' ? null : parentId,
      sortOrder: Number(sortOrder) || 0,
      status: editing?.status || 'ACTIVE',
    };
    const res = editing
      ? await clientApi(`/admin/categories/${editing.id}`, { method: 'PUT', body: payload })
      : await clientApi('/admin/categories', { method: 'POST', body: payload });
    setSaving(false);
    if (!res.ok) {
      toast.error(res.error || 'Không thể lưu danh mục.');
      return;
    }
    toast.success(editing ? 'Đã cập nhật danh mục' : 'Đã tạo danh mục mới');
    setFormOpen(false);
    await loadCategories();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const res = await clientApi(`/admin/categories/${deleteTarget.id}`, { method: 'DELETE' });
    if (!res.ok) {
      toast.error(res.error || 'Không thể xóa danh mục đang được sử dụng.');
      setDeleteTarget(null);
      return;
    }
    toast.success(`Đã xóa danh mục “${deleteTarget.name}”`);
    setDeleteTarget(null);
    await loadCategories();
  };

  const filtered = useMemo(
    () => (typeTab === 'ALL' ? categories : categories.filter((c) => c.catalogType === typeTab)),
    [categories, typeTab]
  );

  const parentNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) map.set(c.id, c.name);
    return map;
  }, [categories]);

  const kpis: AdminStatItem[] = useMemo(() => {
    const roots = categories.filter((c) => !c.parentId).length;
    const product = categories.filter((c) => c.catalogType === 'PRODUCT').length;
    const service = categories.filter((c) => c.catalogType === 'SERVICE').length;
    return [
      {
        label: 'Tổng danh mục',
        value: categories.length.toLocaleString('vi-VN'),
        trend: 'neutral',
        hint: 'Toàn bộ nút trong cây danh mục CoVie',
      },
      {
        label: 'Nhóm cấp 1 (gốc)',
        value: roots.toLocaleString('vi-VN'),
        trend: 'up',
        hint: 'Hiển thị trên thanh điều hướng chợ',
      },
      {
        label: 'Danh mục sản phẩm',
        value: product.toLocaleString('vi-VN'),
        trend: 'neutral',
        hint: 'Dùng cho hàng hóa & đồ thanh lý',
      },
      {
        label: 'Danh mục dịch vụ',
        value: service.toLocaleString('vi-VN'),
        trend: 'neutral',
        hint: 'Dùng cho dịch vụ đặt lịch địa phương',
      },
    ];
  }, [categories]);

  const columns: ColumnDef<AdminCategoryRow>[] = useMemo(
    () => [
      {
        accessorKey: 'name',
        header: ({ column }) => <SortableHeader column={column} title="Tên danh mục" />,
        cell: ({ row }) => {
          const c = row.original;
          const parentName = c.parentId ? parentNameMap.get(c.parentId) : null;
          return (
            <div>
              <div className="font-medium text-foreground">{c.name}</div>
              <div className="text-xs text-muted-foreground">
                {parentName ? `Thuộc: ${parentName}` : 'Danh mục gốc'}
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: 'slug',
        header: 'Slug',
        cell: ({ row }) => (
          <span className="font-mono text-xs text-muted-foreground">{row.original.slug}</span>
        ),
      },
      {
        accessorKey: 'catalogType',
        header: 'Loại',
        cell: ({ row }) => <AdminStatusBadge status={row.original.catalogType} />,
      },
      {
        accessorKey: 'attributeCount',
        header: 'Thuộc tính',
        cell: ({ row }) => (
          <Badge variant="outline" className="tabular-nums">
            {row.original.attributeCount ?? 0} thuộc tính
          </Badge>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Trạng thái',
        cell: ({ row }) => <AdminStatusBadge status={row.original.status} />,
      },
      {
        id: 'actions',
        enableHiding: false,
        cell: ({ row }) => {
          const c = row.original;
          return (
            <div className="text-right">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon-sm" aria-label="Thao tác danh mục">
                    <IconDotsVertical className="size-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => void openAttributes(c)}>
                    <IconListDetails className="size-4" /> Xem thuộc tính
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => openEdit(c)}>
                    <IconEdit className="size-4" /> Chỉnh sửa
                  </DropdownMenuItem>
                  <DropdownMenuItem variant="destructive" onSelect={() => setDeleteTarget(c)}>
                    <IconTrash className="size-4" /> Xóa danh mục
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        },
      },
    ],
    [parentNameMap]
  );

  return (
    <div className="space-y-6" data-testid="admin-categories-page">
      <PageHeader
        title="Danh mục & Thuộc tính"
        description="Quản lý cây danh mục sản phẩm, dịch vụ và bộ thuộc tính động trên CoVie."
      >
        <Button variant="outline" size="sm" onClick={() => void loadCategories(true)}>
          <IconRefresh className="size-4" /> Làm mới
        </Button>
        <Button size="sm" onClick={openCreate}>
          <IconPlus className="size-4" /> Tạo danh mục
        </Button>
      </PageHeader>

      {error && <AdminErrorBanner message={error} onRetry={() => void loadCategories(true)} />}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((stat) => (
          <StatCard key={stat.label} stat={stat} />
        ))}
      </div>

      <Tabs
        value={typeTab}
        onValueChange={(v) => setTypeTab(v as 'ALL' | 'PRODUCT' | 'SERVICE')}
      >
        <TabsList>
          <TabsTrigger value="ALL">Tất cả ({categories.length})</TabsTrigger>
          <TabsTrigger value="PRODUCT">Sản phẩm</TabsTrigger>
          <TabsTrigger value="SERVICE">Dịch vụ</TabsTrigger>
        </TabsList>
      </Tabs>

      {loading ? (
        <AdminTableSkeleton />
      ) : (
        <DataTable
          columns={columns}
          data={filtered}
          searchKey="name"
          searchPlaceholder="Tìm theo tên danh mục..."
          emptyMessage="Chưa có danh mục nào."
          columnLabels={{
            name: 'Tên danh mục',
            slug: 'Slug',
            catalogType: 'Loại',
            attributeCount: 'Thuộc tính',
            status: 'Trạng thái',
          }}
        />
      )}

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent>
          <form onSubmit={handleSave} className="space-y-4">
            <DialogHeader>
              <DialogTitle>{editing ? 'Chỉnh sửa danh mục' : 'Tạo danh mục mới'}</DialogTitle>
              <DialogDescription>
                Cập nhật tên, đường dẫn slug và vị trí trong cây danh mục CoVie.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="cat-name">Tên danh mục</Label>
                <Input
                  id="cat-name"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (!editing) setSlug(slugifyVi(e.target.value));
                  }}
                  placeholder="Ví dụ: Thực phẩm tươi sống"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cat-slug">Slug</Label>
                <Input
                  id="cat-slug"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="thuc-pham-tuoi-song"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Loại danh mục</Label>
                  <Select
                    value={catalogType}
                    onValueChange={(v) => setCatalogType(v as 'PRODUCT' | 'SERVICE')}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="PRODUCT">Sản phẩm</SelectItem>
                      <SelectItem value="SERVICE">Dịch vụ</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cat-sort">Thứ tự sắp xếp</Label>
                  <Input
                    id="cat-sort"
                    type="number"
                    value={sortOrder}
                    onChange={(e) => setSortOrder(e.target.value)}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Danh mục cha</Label>
                <Select value={parentId} onValueChange={setParentId}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Không có (danh mục gốc)" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">Không có (danh mục gốc)</SelectItem>
                    {categories
                      .filter((c) => c.id !== editing?.id)
                      .map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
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
                {saving ? 'Đang lưu...' : editing ? 'Lưu thay đổi' : 'Tạo danh mục'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xóa danh mục “{deleteTarget?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              Hành động này không thể hoàn tác nếu danh mục không có tin đăng phụ thuộc.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => void handleDelete()}>
              Xóa danh mục
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Sheet open={detailOpen} onOpenChange={setDetailOpen}>
        <SheetContent side="right" className="overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{detailCat?.name}</SheetTitle>
            <SheetDescription>Thuộc tính cấu hình cho danh mục này.</SheetDescription>
          </SheetHeader>
          <div className="space-y-3 px-4 pb-6">
            {detailCat?.attributes && detailCat.attributes.length > 0 ? (
              detailCat.attributes.map((attr) => (
                <div key={attr.id} className="rounded-lg border border-border p-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{attr.name}</span>
                    <Badge variant="outline">{attr.dataType}</Badge>
                  </div>
                  <p className="mt-1 font-mono text-xs text-muted-foreground">{attr.code}</p>
                  {attr.options && attr.options.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {attr.options.map((opt) => (
                        <Badge key={opt.id} variant="secondary">
                          {opt.label}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
              ))
            ) : (
              <p className="text-sm text-muted-foreground">
                Danh mục này chưa có thuộc tính động nào.
              </p>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
