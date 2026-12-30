'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  IconDeviceFloppy,
  IconExternalLink,
  IconLayout,
  IconRefresh,
  IconSearch,
  IconTag,
  IconInfoCircle,
} from '@tabler/icons-react';
import { toast } from '@/lib/notifications';

import { clientApi, formatVnd } from '@/lib/covie-api';
import { PageHeader } from '@/components/admin-core/page-header';
import { AdminErrorBanner, formatDateTimeVi } from '@/components/admin-core/admin-helpers';
import { Button } from '@/components/admin-core/ui/button';
import { Badge } from '@/components/admin-core/ui/badge';
import { Input } from '@/components/admin-core/ui/input';
import { Label } from '@/components/admin-core/ui/label';
import { Switch } from '@/components/admin-core/ui/switch';
import { Textarea } from '@/components/admin-core/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/admin-core/ui/tabs';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/admin-core/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/admin-core/ui/table';

interface CmsBlock {
  slotKey: string;
  title: string;
  subtitle?: string | null;
  ctaLabel?: string | null;
  ctaHref?: string | null;
  enabled: boolean;
  version: number;
  etag: string;
  updatedAt: string;
}

interface SeoConfig {
  configKey: string;
  siteTitle: string;
  metaDescription: string;
  ogTitle: string;
  ogDescription: string;
  canonicalBaseUrl: string;
  version: number;
  etag: string;
  updatedAt: string;
}

interface AdminCmsSnapshot {
  blocks: CmsBlock[];
  seo: SeoConfig;
}

interface MerchantPromoDraft {
  id: string;
  merchantId: string;
  merchantName: string;
  code: string;
  title: string;
  discountType: string;
  discountValue: number;
  minOrderVnd: number;
  fundingSource: string;
  platformBudgetVnd: number;
  status: string;
  checkoutApplicationEnabled: boolean;
  updatedAt: string;
}

const POLICY_LINKS = [
  { label: 'Điều khoản sử dụng', href: '/policies/terms' },
  { label: 'Chính sách bảo mật', href: '/policies/privacy' },
  { label: 'Đổi trả & Bảo vệ người mua (có FAQ thật)', href: '/policies/returns' },
  { label: 'Xác minh cửa hàng', href: '/policies/verification' },
];

/** Live Storefront CMS, SEO (If-Match ETag) and Merchant-Funded Promotion Drafts (POL-04) */
export default function AdminStorefrontCmsPage() {
  const [blocks, setBlocks] = useState<CmsBlock[]>([]);
  const [seo, setSeo] = useState<SeoConfig | null>(null);
  const [promoDrafts, setPromoDrafts] = useState<MerchantPromoDraft[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingSlot, setSavingSlot] = useState<string | null>(null);
  const [savingSeo, setSavingSeo] = useState(false);

  const loadAll = useCallback(async (manual = false) => {
    setError(null);
    const [cmsRes, promoRes] = await Promise.all([
      clientApi<AdminCmsSnapshot>('/admin/storefront-cms'),
      clientApi<MerchantPromoDraft[]>('/admin/promotion-drafts'),
    ]);
    if (cmsRes.ok && cmsRes.data) {
      setBlocks(cmsRes.data.blocks || []);
      setSeo(cmsRes.data.seo || null);
    } else {
      setError(cmsRes.error || 'Không thể tải cấu hình Storefront CMS.');
    }
    if (promoRes.ok && Array.isArray(promoRes.data)) {
      setPromoDrafts(promoRes.data);
    }
    if (manual && cmsRes.ok) toast.success('Đã làm mới dữ liệu Storefront CMS & Khuyến mãi');
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      clientApi<AdminCmsSnapshot>('/admin/storefront-cms'),
      clientApi<MerchantPromoDraft[]>('/admin/promotion-drafts'),
    ]).then(([cmsRes, promoRes]) => {
      if (!active) return;
      if (cmsRes.ok && cmsRes.data) {
        setBlocks(cmsRes.data.blocks || []);
        setSeo(cmsRes.data.seo || null);
        setError(null);
      } else {
        setError(cmsRes.error || 'Không thể tải cấu hình Storefront CMS.');
      }
      if (promoRes.ok && Array.isArray(promoRes.data)) setPromoDrafts(promoRes.data);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const updateLocalBlock = (slotKey: string, patch: Partial<CmsBlock>) => {
    setBlocks((prev) => prev.map((b) => (b.slotKey === slotKey ? { ...b, ...patch } : b)));
  };

  const saveBlock = async (block: CmsBlock) => {
    setSavingSlot(block.slotKey);
    const res = await clientApi<CmsBlock>(`/admin/storefront-cms/blocks/${block.slotKey}`, {
      method: 'PUT',
      headers: { 'If-Match': block.etag },
      body: {
        title: block.title,
        subtitle: block.subtitle,
        ctaLabel: block.ctaLabel,
        ctaHref: block.ctaHref,
        enabled: block.enabled,
      },
    });
    setSavingSlot(null);
    if (!res.ok || !res.data) {
      toast.error(
        res.status === 409
          ? 'Nội dung đã bị chỉnh sửa đồng thời (409 Conflict). Vui lòng làm mới rồi lưu lại.'
          : res.error || 'Không thể lưu khối nội dung.'
      );
      return;
    }
    toast.success(`Đã lưu khối ${block.slotKey} (v${res.data.version}, đã ghi audit)`);
    await loadAll();
  };

  const saveSeo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!seo) return;
    setSavingSeo(true);
    const res = await clientApi<SeoConfig>('/admin/storefront-cms/seo', {
      method: 'PUT',
      headers: { 'If-Match': seo.etag },
      body: {
        siteTitle: seo.siteTitle,
        metaDescription: seo.metaDescription,
        ogTitle: seo.ogTitle,
        ogDescription: seo.ogDescription,
        canonicalBaseUrl: seo.canonicalBaseUrl,
      },
    });
    setSavingSeo(false);
    if (!res.ok || !res.data) {
      toast.error(
        res.status === 409
          ? 'Cấu hình SEO đã thay đổi bởi người khác (409 Conflict). Vui lòng làm mới.'
          : res.error || 'Không thể lưu cấu hình SEO.'
      );
      return;
    }
    setSeo(res.data);
    toast.success(`Đã lưu cấu hình SEO (v${res.data.version}, đã ghi audit)`);
  };

  return (
    <div className="space-y-6" data-testid="admin-storefront-cms-page">
      <PageHeader
        title="Nội dung Storefront, SEO & Khuyến mãi"
        description="Quản trị khối nội dung trang chủ & SEO thật với kiểm soát phiên bản If-Match, và theo dõi bản nháp khuyến mãi do cửa hàng tài trợ (POL-04)."
      >
        <Button variant="outline" size="sm" onClick={() => void loadAll(true)}>
          <IconRefresh className="size-4" /> Làm mới
        </Button>
        <Button variant="outline" size="sm" asChild>
          <Link href="/" target="_blank">
            <IconExternalLink className="size-4" /> Xem Storefront
          </Link>
        </Button>
      </PageHeader>

      {error && <AdminErrorBanner message={error} onRetry={() => void loadAll(true)} />}

      <Tabs defaultValue="blocks">
        <TabsList>
          <TabsTrigger value="blocks">
            <IconLayout className="size-4" /> Khối nội dung ({blocks.length})
          </TabsTrigger>
          <TabsTrigger value="promotions">
            <IconTag className="size-4" /> Khuyến mãi đối tác (Nháp: {promoDrafts.length})
          </TabsTrigger>
          <TabsTrigger value="seo">
            <IconSearch className="size-4" /> Cấu hình SEO
          </TabsTrigger>
        </TabsList>

        <TabsContent value="blocks" className="mt-4 space-y-4">
          {loading ? (
            <p className="text-sm text-muted-foreground">Đang tải khối nội dung...</p>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {blocks.map((block) => (
                <Card key={block.slotKey} data-testid={`cms-block-${block.slotKey}`}>
                  <CardHeader>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="font-mono text-xs">
                          {block.slotKey}
                        </Badge>
                        <Badge variant="secondary" className="font-mono text-[11px]">
                          {block.etag}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-2 text-xs">
                        <span>{block.enabled ? 'Đang bật' : 'Đang ẩn'}</span>
                        <Switch
                          checked={block.enabled}
                          onCheckedChange={(checked) =>
                            updateLocalBlock(block.slotKey, { enabled: checked })
                          }
                        />
                      </div>
                    </div>
                    <CardDescription>
                      Cập nhật lúc {formatDateTimeVi(block.updatedAt)} · Dùng If-Match tránh ghi đè đồng thời
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="space-y-1">
                      <Label>Tiêu đề</Label>
                      <Input
                        value={block.title}
                        onChange={(e) =>
                          updateLocalBlock(block.slotKey, { title: e.target.value })
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Mô tả phụ</Label>
                      <Textarea
                        rows={2}
                        value={block.subtitle || ''}
                        onChange={(e) =>
                          updateLocalBlock(block.slotKey, { subtitle: e.target.value })
                        }
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label>Nhãn CTA</Label>
                        <Input
                          value={block.ctaLabel || ''}
                          onChange={(e) =>
                            updateLocalBlock(block.slotKey, { ctaLabel: e.target.value })
                          }
                        />
                      </div>
                      <div className="space-y-1">
                        <Label>Đường dẫn CTA</Label>
                        <Input
                          value={block.ctaHref || ''}
                          onChange={(e) =>
                            updateLocalBlock(block.slotKey, { ctaHref: e.target.value })
                          }
                        />
                      </div>
                    </div>
                    <Button
                      size="sm"
                      disabled={savingSlot === block.slotKey}
                      onClick={() => void saveBlock(block)}
                      data-testid={`cms-save-${block.slotKey}`}
                    >
                      <IconDeviceFloppy className="size-4" />
                      {savingSlot === block.slotKey ? 'Đang lưu...' : 'Lưu khối (If-Match)'}
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Menu điều hướng &amp; Trang chính sách thật</CardTitle>
              <CardDescription>
                Cây danh mục gốc quản lý tại /admin/categories; 4 trang chính sách đang chạy trực tiếp trên Storefront.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" asChild>
                <Link href="/admin/categories">Quản lý cây danh mục (Menu)</Link>
              </Button>
              {POLICY_LINKS.map((p) => (
                <Button key={p.href} size="sm" variant="outline" asChild>
                  <Link href={p.href} target="_blank">
                    {p.label} <IconExternalLink className="size-3.5" />
                  </Link>
                </Button>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="promotions" className="mt-4 space-y-4">
          <div className="flex items-start gap-3 rounded-lg border border-border bg-muted/40 p-3.5 text-sm">
            <IconInfoCircle className="mt-0.5 size-4 shrink-0 text-primary" />
            <div className="space-y-1 text-muted-foreground">
              <p>
                <strong className="text-foreground">Chính sách POL-04:</strong> Cửa hàng tự tạo &amp; lưu bản nháp khuyến mãi tại{' '}
                <code className="text-xs">/seller/promotions</code> (tài trợ 100% bởi cửa hàng, ngân sách sàn <strong>0 ₫</strong>).
              </p>
              <div className="flex flex-wrap gap-1.5">
                <Badge variant="outline">Áp mã tại checkout: Hoãn theo POL-04</Badge>
                <Badge variant="outline">Gửi marketing hàng loạt (H06*): Hoãn theo POL-04</Badge>
                <Badge variant="secondary">Voucher thuê bao thuộc Seller Billing</Badge>
              </div>
            </div>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Bản nháp khuyến mãi của cửa hàng ({promoDrafts.length})</CardTitle>
              <CardDescription>
                Dữ liệu thật đọc từ bảng merchant_promotion_drafts (không tự áp vào checkout).
              </CardDescription>
            </CardHeader>
            <CardContent className="px-0">
              <Table data-testid="admin-promo-drafts-table">
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-4">Mã &amp; Chương trình</TableHead>
                    <TableHead>Cửa hàng</TableHead>
                    <TableHead>Mức giảm</TableHead>
                    <TableHead>Tài trợ / Ngân sách sàn</TableHead>
                    <TableHead className="pr-4">Trạng thái</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {promoDrafts.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="py-6 text-center text-sm text-muted-foreground">
                        Chưa có cửa hàng nào lưu bản nháp khuyến mãi.
                      </TableCell>
                    </TableRow>
                  ) : (
                    promoDrafts.map((d) => (
                      <TableRow key={d.id}>
                        <TableCell className="pl-4">
                          <div className="font-mono text-xs font-semibold">{d.code}</div>
                          <div className="text-xs text-muted-foreground">{d.title}</div>
                        </TableCell>
                        <TableCell className="text-sm">{d.merchantName}</TableCell>
                        <TableCell className="text-sm font-medium tabular-nums">
                          {d.discountType === 'PERCENT'
                            ? `${d.discountValue}%`
                            : formatVnd(d.discountValue)}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          Cửa hàng tài trợ · Sàn: {formatVnd(d.platformBudgetVnd)}
                        </TableCell>
                        <TableCell className="pr-4">
                          <Badge variant="outline">Bản nháp (POL-04)</Badge>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="seo" className="mt-4">
          {seo ? (
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <CardTitle>Cấu hình SEO Storefront</CardTitle>
                    <CardDescription>
                      Lưu trong bảng storefront_seo_config với kiểm soát phiên bản {seo.etag}.
                    </CardDescription>
                  </div>
                  <Badge variant="secondary" className="font-mono">
                    {seo.etag}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent>
                <form onSubmit={saveSeo} className="space-y-3" data-testid="admin-seo-form">
                  <div className="space-y-1">
                    <Label htmlFor="seo-title">Tiêu đề trang (Site Title)</Label>
                    <Input
                      id="seo-title"
                      value={seo.siteTitle}
                      onChange={(e) => setSeo({ ...seo, siteTitle: e.target.value })}
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="seo-desc">Mô tả Meta (Meta Description)</Label>
                    <Textarea
                      id="seo-desc"
                      rows={2}
                      value={seo.metaDescription}
                      onChange={(e) => setSeo({ ...seo, metaDescription: e.target.value })}
                      required
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label htmlFor="seo-og-title">OG Title</Label>
                      <Input
                        id="seo-og-title"
                        value={seo.ogTitle}
                        onChange={(e) => setSeo({ ...seo, ogTitle: e.target.value })}
                        required
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="seo-base">Canonical Base URL</Label>
                      <Input
                        id="seo-base"
                        value={seo.canonicalBaseUrl}
                        onChange={(e) => setSeo({ ...seo, canonicalBaseUrl: e.target.value })}
                        required
                      />
                    </div>
                  </div>
                  <Button type="submit" size="sm" disabled={savingSeo} data-testid="admin-seo-save-btn">
                    <IconDeviceFloppy className="size-4" />
                    {savingSeo ? 'Đang lưu...' : 'Lưu cấu hình SEO (If-Match)'}
                  </Button>
                </form>
              </CardContent>
            </Card>
          ) : null}
        </TabsContent>
      </Tabs>
    </div>
  );
}
