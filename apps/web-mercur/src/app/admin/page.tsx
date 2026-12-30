'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { toast } from '@/lib/notifications';
import {
  IconArrowUpRight,
  IconRefresh,
  IconShieldCheck,
  IconAlertCircle,
  IconDotsVertical,
  IconDownload,
} from '@tabler/icons-react';

import { clientApi, formatVnd } from '@/lib/covie-api';
import { formatOrderStatusVi } from '@/lib/order-status';
import { PageHeader } from '@/components/admin-core/page-header';
import { StatCard, type AdminStatItem } from '@/components/admin-core/stat-card';
import {
  RevenueAreaChart,
  type RevenueSeriesPoint,
} from '@/components/admin-core/charts/revenue-area-chart';
import {
  CategoryBarChart,
  type CategoryBarDatum,
} from '@/components/admin-core/charts/category-bar-chart';
import { Button } from '@/components/admin-core/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/admin-core/ui/card';
import { Badge } from '@/components/admin-core/ui/badge';
import { Progress } from '@/components/admin-core/ui/progress';
import { Skeleton } from '@/components/admin-core/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/admin-core/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/admin-core/ui/table';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/admin-core/ui/dropdown-menu';

interface RecentOrderRow {
  id: string;
  orderCode?: string;
  orderType?: string;
  status?: string;
  amountVnd?: number;
  merchantName?: string;
  createdAt?: string;
}

interface DailyMetricBucket {
  date: string;
  ordersCount: number;
  gmvVnd: number;
  platformBillingRevenueVnd: number;
}

interface StatusBreakdownItem {
  status: string;
  count: number;
  sharePct: number;
}

interface OverviewStats {
  timezone?: string;
  rangeDays?: number;
  ordersCount?: number;
  previousOrdersCount?: number;
  ordersDeltaPct?: number | null;
  gmvVnd?: number;
  previousGmvVnd?: number;
  gmvDeltaPct?: number | null;
  platformBillingRevenueVnd?: number;
  totalUsers?: number;
  totalMerchants?: number;
  activeMerchants?: number;
  openModerationCases?: number;
  activeNeeds?: number;
  dailySeries?: DailyMetricBucket[];
  orderStatusBreakdown?: StatusBreakdownItem[];
  recentOrders?: RecentOrderRow[];
}

function formatShortDay(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}`;
  }
  return isoDate;
}

function AdminOrderStatusBadge({ status }: { status?: string }) {
  const normalized = (status || '').toUpperCase();
  const tone =
    normalized === 'COMPLETED' || normalized === 'DELIVERED' || normalized === 'PAID'
      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
      : normalized.includes('CANCELLED') || normalized === 'REJECTED_BY_SELLER' || normalized === 'EXPIRED'
        ? 'bg-rose-500/10 text-rose-700 dark:text-rose-400'
        : normalized === 'PENDING_CONFIRMATION' || normalized === 'CONFIRMED' || normalized === 'PREPARING'
          ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400'
          : 'bg-slate-500/10 text-slate-700 dark:text-slate-300';

  return (
    <Badge variant="secondary" className={tone}>
      {formatOrderStatusVi(status)}
    </Badge>
  );
}

/**
 * Ported composition from OrbynAdmin src/app/(app)/dashboard/ecommerce/page.tsx (MIT),
 * wired directly to CoVie's real /api/v1/admin/analytics/overview API.
 */
export default function AdminDashboardPage() {
  const [rangeDays, setRangeDays] = useState<'7' | '30' | '90'>('30');
  const [stats, setStats] = useState<OverviewStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const loadOverview = useCallback(async () => {
    setRefreshing(true);
    setError(null);
    const res = await clientApi<OverviewStats>(`/admin/analytics/overview?days=${rangeDays}`);
    if (res.ok && res.data) {
      setStats(res.data);
      toast.success('Đã làm mới số liệu vận hành');
    } else {
      const msg = res.error || 'Không thể tải dữ liệu tổng quan từ hệ thống.';
      setError(msg);
      toast.error(msg);
    }
    setLoading(false);
    setRefreshing(false);
  }, [rangeDays]);

  useEffect(() => {
    let active = true;
    clientApi<OverviewStats>(`/admin/analytics/overview?days=${rangeDays}`).then((res) => {
      if (!active) return;
      if (res.ok && res.data) {
        setStats(res.data);
        setError(null);
      } else {
        setError(res.error || 'Không thể tải dữ liệu tổng quan từ hệ thống.');
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [rangeDays]);

  const effectiveDays = stats?.rangeDays ?? Number(rangeDays);
  const timezone = stats?.timezone ?? 'Asia/Ho_Chi_Minh';

  const kpis: AdminStatItem[] = useMemo(() => {
    const totalUsers = stats?.totalUsers ?? 0;
    const totalMerchants = stats?.totalMerchants ?? 0;
    const activeMerchants = stats?.activeMerchants ?? 0;
    const ordersCount = stats?.ordersCount ?? 0;
    const gmvVnd = stats?.gmvVnd ?? 0;
    const openCases = stats?.openModerationCases ?? 0;

    return [
      {
        label: `Tổng GMV (${effectiveDays} ngày)`,
        value: formatVnd(gmvVnd),
        badgeText: `${ordersCount.toLocaleString('vi-VN')} đơn`,
        trend: gmvVnd > 0 ? 'up' : 'neutral',
        hint: 'Giá trị đơn hợp lệ trong kỳ (loại trừ đơn hủy/từ chối/hết hạn)',
        href: '/admin/orders',
      },
      {
        label: 'Cửa hàng đối tác',
        value: totalMerchants.toLocaleString('vi-VN'),
        badgeText:
          totalMerchants > 0 ? `${activeMerchants} hoạt động` : 'Chưa có cửa hàng',
        trend: activeMerchants > 0 ? 'up' : 'neutral',
        hint:
          totalMerchants > 0
            ? `${Math.max(0, totalMerchants - activeMerchants)} cửa hàng chờ duyệt hoặc tạm ngưng`
            : 'Chưa ghi nhận hồ sơ cửa hàng nào trên hệ thống',
        href: '/admin/merchants',
      },
      {
        label: 'Người dùng hệ thống',
        value: totalUsers.toLocaleString('vi-VN'),
        badgeText: `${(stats?.activeNeeds ?? 0).toLocaleString('vi-VN')} nhu cầu mở`,
        trend: totalUsers > 0 ? 'up' : 'neutral',
        hint: 'Tổng tài khoản đã đăng ký trên chợ CoVie',
        href: '/admin/users',
      },
      {
        label: 'Hồ sơ chờ kiểm duyệt',
        value: openCases.toLocaleString('vi-VN'),
        badgeText: openCases > 0 ? 'Cần xử lý' : 'Không tồn đọng',
        trend: openCases > 0 ? 'down' : 'up',
        hint: 'Báo cáo nội dung và gian hàng đang ở trạng thái OPEN',
        href: '/admin/moderation',
      },
    ];
  }, [stats, effectiveDays]);

  // Authoritative daily series from backend AdminAnalyticsOverviewResponse.dailySeries
  // Matches the exact same rangeDays window & exclusion rules as the GMV KPI.
  const dailyChartData: RevenueSeriesPoint[] = useMemo(() => {
    const series = stats?.dailySeries ?? [];
    return series.map((bucket) => ({
      label: formatShortDay(bucket.date),
      gmv: Math.round((bucket.gmvVnd ?? 0) / 1000),
      orders: bucket.ordersCount ?? 0,
    }));
  }, [stats]);

  const hasPeriodGmv = useMemo(
    () => dailyChartData.some((d) => d.gmv > 0),
    [dailyChartData]
  );
  const hasPeriodOrders = useMemo(
    () => dailyChartData.some((d) => d.orders > 0),
    [dailyChartData]
  );

  // Authoritative period status breakdown from backend orderStatusBreakdown (same rangeDays window)
  const statusBreakdown: CategoryBarDatum[] = useMemo(() => {
    const list = stats?.orderStatusBreakdown ?? [];
    return list.map((item) => ({
      category: formatOrderStatusVi(item.status),
      value: item.count,
    }));
  }, [stats]);

  // Sample summary from latest 10 recent orders (explicitly labeled as sample, not full 30-day GMV)
  const merchantSampleSummary = useMemo(() => {
    const list = stats?.recentOrders ?? [];
    const byShop = new Map<string, { orders: number; totalAmount: number }>();
    for (const o of list) {
      const name = o.merchantName || 'Cửa hàng CoVie';
      const prev = byShop.get(name) ?? { orders: 0, totalAmount: 0 };
      prev.orders += 1;
      prev.totalAmount += o.amountVnd ?? 0;
      byShop.set(name, prev);
    }
    return Array.from(byShop.entries())
      .map(([name, v]) => ({ name, ...v }))
      .sort((a, b) => b.totalAmount - a.totalAmount)
      .slice(0, 5);
  }, [stats]);

  const totalMerchants = stats?.totalMerchants ?? 0;
  const activeMerchants = stats?.activeMerchants ?? 0;
  const activeMerchantPct =
    totalMerchants > 0
      ? Math.min(100, Math.round((activeMerchants / totalMerchants) * 100))
      : null;

  const exportOverviewCsv = () => {
    if (!stats) return;
    const rows = [
      ['Chi so', 'Gia tri'],
      ['Khung thoi gian (ngay)', String(effectiveDays)],
      ['Mui gio', timezone],
      ['Tong nguoi dung', String(stats.totalUsers ?? 0)],
      ['Tong cua hang', String(stats.totalMerchants ?? 0)],
      ['Cua hang hoat dong', String(stats.activeMerchants ?? 0)],
      [`Don hang ${effectiveDays} ngay`, String(stats.ordersCount ?? 0)],
      [`GMV hop le ${effectiveDays} ngay (VND)`, String(stats.gmvVnd ?? 0)],
      ['Ho so cho kiem duyet', String(stats.openModerationCases ?? 0)],
      ['Nhu cau dang mo', String(stats.activeNeeds ?? 0)],
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `covie-admin-overview-${effectiveDays}d-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Đã xuất báo cáo tổng quan CSV');
  };

  return (
    <div className="space-y-6" data-testid="admin-dashboard-overview">
      <PageHeader
        title="Tổng quan vận hành"
        description={`Hiệu suất giao dịch, gian hàng và hàng đợi kiểm duyệt trực tiếp từ hệ thống CoVie (${effectiveDays} ngày · ${timezone}).`}
      >
        <Tabs value={rangeDays} onValueChange={(v) => setRangeDays(v as '7' | '30' | '90')}>
          <TabsList>
            <TabsTrigger value="7">7 ngày</TabsTrigger>
            <TabsTrigger value="30">30 ngày</TabsTrigger>
            <TabsTrigger value="90">90 ngày</TabsTrigger>
          </TabsList>
        </Tabs>
        <Button
          variant="outline"
          size="sm"
          onClick={exportOverviewCsv}
          disabled={!stats || loading}
        >
          <IconDownload className="size-4" /> Xuất CSV
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void loadOverview()}
          disabled={refreshing}
        >
          <IconRefresh className={`size-4 ${refreshing ? 'animate-spin' : ''}`} /> Làm mới
        </Button>
        <Button size="sm" asChild>
          <Link href="/admin/moderation">
            <IconShieldCheck className="size-4" /> Xử lý kiểm duyệt
          </Link>
        </Button>
      </PageHeader>

      {error && (
        <Card className="border-destructive/40 bg-destructive/5">
          <CardContent className="flex flex-col gap-3 py-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5 text-sm text-destructive">
              <IconAlertCircle className="size-5 shrink-0" />
              <span>{error}</span>
            </div>
            <Button variant="outline" size="sm" onClick={() => void loadOverview()}>
              Thử lại
            </Button>
          </CardContent>
        </Card>
      )}

      {/* 4 KPI StatCards (OrbynAdmin Ecommerce grid) */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {loading
          ? Array.from({ length: 4 }).map((_, i) => (
              <Card key={i}>
                <CardContent className="space-y-3">
                  <Skeleton className="h-4 w-28" />
                  <Skeleton className="h-8 w-32" />
                  <Skeleton className="h-3 w-40" />
                </CardContent>
              </Card>
            ))
          : kpis.map((stat) => <StatCard key={stat.label} stat={stat} />)}
      </div>

      {/* Charts Row: Authoritative Period Daily Series + Authoritative Period Status Breakdown */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2" data-testid="dashboard-daily-chart-card">
          <CardHeader>
            <CardTitle>
              {hasPeriodGmv
                ? `GMV hợp lệ theo ngày (${effectiveDays} ngày)`
                : `Đơn hàng tạo mới theo ngày (${effectiveDays} ngày)`}
            </CardTitle>
            <CardDescription>
              {hasPeriodGmv
                ? `Chuỗi dữ liệu theo ngày (${timezone}) · Đơn vị: nghìn ₫ · Khớp KPI Tổng GMV ${effectiveDays} ngày (loại trừ đơn hủy/từ chối/hết hạn).`
                : hasPeriodOrders
                  ? `GMV hợp lệ ${effectiveDays} ngày là 0 ₫ (các đơn trong kỳ đã hủy/từ chối/hết hạn). Biểu đồ hiển thị số đơn tạo mới theo ngày (${timezone}).`
                  : `Chuỗi dữ liệu ${effectiveDays} ngày gần nhất (${timezone}) khớp với KPI Tổng GMV.`}
            </CardDescription>
            <CardAction>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon-sm" aria-label="Tùy chọn biểu đồ">
                    <IconDotsVertical className="size-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => void loadOverview()}>
                    <IconRefresh className="size-4" /> Làm mới dữ liệu
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/admin/orders">
                      <IconArrowUpRight className="size-4" /> Mở trang Đơn hàng
                    </Link>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </CardAction>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-[260px] w-full" />
            ) : hasPeriodGmv || hasPeriodOrders ? (
              <RevenueAreaChart
                data={dailyChartData}
                metric={hasPeriodGmv ? 'gmv' : 'orders'}
              />
            ) : (
              <div
                data-testid="dashboard-daily-chart-empty"
                className="flex h-[260px] flex-col items-center justify-center rounded-lg border border-dashed border-border text-center"
              >
                <p className="text-sm font-medium text-foreground">
                  Chưa có đơn hàng trong {effectiveDays} ngày gần nhất
                </p>
                <p className="mt-1 max-w-xs text-xs text-muted-foreground">
                  Biểu đồ theo ngày ({timezone}) sẽ hiển thị ngay khi phát sinh đơn hàng mới.
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card data-testid="dashboard-status-chart-card">
          <CardHeader>
            <CardTitle>Phân bổ trạng thái đơn ({effectiveDays} ngày)</CardTitle>
            <CardDescription>
              Đếm toàn bộ đơn tạo trong {effectiveDays} ngày gần nhất theo trạng thái
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-[260px] w-full" />
            ) : statusBreakdown.length > 0 ? (
              <CategoryBarChart data={statusBreakdown} unitSuffix=" đơn" />
            ) : (
              <div className="flex h-[260px] flex-col items-center justify-center rounded-lg border border-dashed border-border text-center">
                <p className="text-sm font-medium text-foreground">Chưa có phân bổ đơn hàng</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Không có đơn hàng nào trong {effectiveDays} ngày gần nhất.
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Orders Table + Merchant Sample Summary (Explicitly scoped to latest 10 recentOrders) */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Đơn hàng gần đây</CardTitle>
            <CardDescription>
              Tối đa 10 đơn mới nhất toàn thời gian (gồm mọi trạng thái; nhấp mã đơn để mở lịch sử
              trong Quản trị)
            </CardDescription>
            <CardAction>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/admin/orders">
                  Xem tất cả <IconArrowUpRight className="size-4" />
                </Link>
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent className="px-0">
            {loading ? (
              <div className="space-y-3 px-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-10 w-full" />
                ))}
              </div>
            ) : stats?.recentOrders && stats.recentOrders.length > 0 ? (
              <Table data-testid="admin-recent-orders">
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-4">Mã đơn</TableHead>
                    <TableHead>Cửa hàng</TableHead>
                    <TableHead>Trạng thái</TableHead>
                    <TableHead className="pr-4 text-right">Giá trị đơn</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {stats.recentOrders.slice(0, 7).map((o) => (
                    <TableRow key={o.id}>
                      <TableCell className="pl-4 font-medium tabular-nums">
                        <Link
                          href={`/admin/orders/${o.id}/history`}
                          data-testid={`dashboard-order-link-${o.id}`}
                          className="hover:underline"
                        >
                          {o.orderCode || o.id.slice(0, 8)}
                        </Link>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {o.merchantName || 'Cửa hàng CoVie'}
                      </TableCell>
                      <TableCell>
                        <AdminOrderStatusBadge status={o.status} />
                      </TableCell>
                      <TableCell className="pr-4 text-right font-medium tabular-nums">
                        {formatVnd(o.amountVnd ?? 0)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <div className="px-4 py-8 text-center text-sm text-muted-foreground">
                Chưa có đơn hàng gần đây.
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Cửa hàng phát sinh đơn</CardTitle>
            <CardDescription>
              Tổng hợp theo mẫu {stats?.recentOrders?.length ?? 0} đơn mới nhất (gồm mọi trạng thái)
            </CardDescription>
            <CardAction>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/admin/merchants">
                  Quản lý <IconArrowUpRight className="size-4" />
                </Link>
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent className="space-y-1">
            {loading ? (
              <div className="space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
            ) : merchantSampleSummary.length > 0 ? (
              merchantSampleSummary.map((m, idx) => (
                <div
                  key={m.name}
                  className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-muted/50"
                >
                  <span className="w-5 shrink-0 text-center text-sm font-medium text-muted-foreground tabular-nums">
                    {idx + 1}
                  </span>
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-muted text-xs font-semibold text-foreground">
                    {m.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">{m.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {m.orders.toLocaleString('vi-VN')} đơn trong mẫu gần đây
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-medium tabular-nums text-foreground">
                      {formatVnd(m.totalAmount)}
                    </p>
                  </div>
                </div>
              ))
            ) : (
              <div className="py-8 text-center text-sm text-muted-foreground">
                Chưa có cửa hàng phát sinh đơn.
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Ecosystem Health Row: Counts for counts; percentage ONLY for active/total merchants with valid denominator */}
      <Card data-testid="admin-ecosystem-health">
        <CardHeader>
          <CardTitle>Chỉ số sức khỏe hệ sinh thái</CardTitle>
          <CardDescription>
            Số đếm trực tiếp người dùng, đơn hàng, nhu cầu mở, hồ sơ chờ và tỷ lệ cửa hàng đang
            hoạt động
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {/* 1. Users (Count only) */}
          <div
            data-testid="health-card-users"
            className="rounded-lg border border-border bg-card p-4"
          >
            <p className="text-xs font-medium text-muted-foreground">Người dùng hệ thống</p>
            <p className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-foreground">
              {loading ? '—' : (stats?.totalUsers ?? 0).toLocaleString('vi-VN')}
            </p>
            <p className="mt-2 text-xs text-muted-foreground">Tài khoản đăng ký hiện có</p>
          </div>

          {/* 2. Active Merchant Ratio (True numerator/denominator; explicit empty state when totalMerchants === 0) */}
          <div
            data-testid="health-card-merchants"
            className="rounded-lg border border-border bg-card p-4"
          >
            <p className="text-xs font-medium text-muted-foreground">
              Tỷ lệ cửa hàng đang hoạt động
            </p>
            {loading ? (
              <p className="mt-1.5 text-2xl font-semibold tabular-nums text-foreground">—</p>
            ) : activeMerchantPct !== null ? (
              <>
                <p className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-foreground">
                  {activeMerchants.toLocaleString('vi-VN')}/{totalMerchants.toLocaleString('vi-VN')}
                </p>
                <div className="mt-3 flex items-center gap-2">
                  <Progress value={activeMerchantPct} className="h-1.5" />
                  <span
                    data-testid="merchant-ratio-pct"
                    className="text-xs text-muted-foreground tabular-nums"
                  >
                    {activeMerchantPct}%
                  </span>
                </div>
              </>
            ) : (
              <>
                <p
                  data-testid="merchant-ratio-empty"
                  className="mt-1.5 text-base font-semibold text-muted-foreground"
                >
                  Chưa có dữ liệu
                </p>
                <p className="mt-2 text-xs text-muted-foreground">
                  Chưa có cửa hàng nào (0/0) để tính tỷ lệ
                </p>
              </>
            )}
          </div>

          {/* 3. Period Orders (Count only) */}
          <div
            data-testid="health-card-orders"
            className="rounded-lg border border-border bg-card p-4"
          >
            <p className="text-xs font-medium text-muted-foreground">
              Đơn hàng ({effectiveDays} ngày)
            </p>
            <p className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-foreground">
              {loading ? '—' : (stats?.ordersCount ?? 0).toLocaleString('vi-VN')}
            </p>
            <p className="mt-2 text-xs text-muted-foreground">
              Tổng đơn tạo trong {effectiveDays} ngày qua
            </p>
          </div>

          {/* 4. Active Needs (Count only) */}
          <div
            data-testid="health-card-needs"
            className="rounded-lg border border-border bg-card p-4"
          >
            <p className="text-xs font-medium text-muted-foreground">Nhu cầu tìm mua đang mở</p>
            <p className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-foreground">
              {loading ? '—' : (stats?.activeNeeds ?? 0).toLocaleString('vi-VN')}
            </p>
            <p className="mt-2 text-xs text-muted-foreground">Tin nhu cầu đang nhận báo giá</p>
          </div>

          {/* 5. Open Moderation Cases (Count only) */}
          <div
            data-testid="health-card-moderation"
            className="rounded-lg border border-border bg-card p-4"
          >
            <p className="text-xs font-medium text-muted-foreground">Hồ sơ chờ kiểm duyệt</p>
            <p className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-foreground">
              {loading ? '—' : (stats?.openModerationCases ?? 0).toLocaleString('vi-VN')}
            </p>
            <p className="mt-2 text-xs text-muted-foreground">
              {(stats?.openModerationCases ?? 0) > 0
                ? 'Hồ sơ trạng thái OPEN cần xử lý'
                : 'Không có hồ sơ tồn đọng'}
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
