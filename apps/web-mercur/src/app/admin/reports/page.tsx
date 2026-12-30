'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { IconDownload, IconRefresh, IconInfoCircle } from '@tabler/icons-react';
import { toast } from '@/lib/notifications';

import { formatVnd } from '@/lib/covie-api';
import { useAdminRead } from '@/components/admin-core/use-admin-read';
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
import {
  AdminErrorBanner,
  AdminStatusBadge,
  extractList,
  formatDateTimeVi,
} from '@/components/admin-core/admin-helpers';
import { Button } from '@/components/admin-core/ui/button';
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
import { Skeleton } from '@/components/admin-core/ui/skeleton';

interface OverviewPayload {
  timezone?: string;
  rangeDays?: number;
  totalUsers?: number;
  totalMerchants?: number;
  activeMerchants?: number;
  ordersCount?: number;
  gmvVnd?: number;
  openModerationCases?: number;
  activeNeeds?: number;
  dailySeries?: Array<{ date: string; ordersCount: number; gmvVnd: number }>;
  orderStatusBreakdown?: Array<{ status: string; count: number; sharePct: number }>;
}

interface BillingOverviewPayload {
  collectedVnd?: number;
  paidInvoices?: number;
}

interface OperationalOrderRow {
  orderId: string;
  orderCode: string;
  orderType: string;
  orderStatus: string;
  paymentMethod: string;
  directPaymentStatus: string;
  merchantId: string;
  merchantName: string;
  locationAreaId?: string | null;
  locationAreaName: string;
  subtotalVnd: number;
  shippingFeeType?: string | null;
  shippingFeeVnd?: number | null;
  knownTotalVnd: number;
  totalAmountVnd?: number | null;
  createdAt: string;
}

interface OperationalReport {
  rangeDays: number;
  timezone: string;
  ordersCount: number;
  completedOrdersCount: number;
  directPaymentConfirmedCount: number;
  negotiatedShippingOrdersCount: number;
  knownSubtotalVnd: number;
  validGmvVnd: number;
  platformCommissionVnd: number;
  items: OperationalOrderRow[];
}

interface OptionItem {
  id: string;
  name: string;
}

function formatShortDay(isoDate: string): string {
  const parts = isoDate.split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}` : isoDate;
}

/** Operational Reports with synchronized filters & backend CSV export (POL-06, POL-07) */
export default function AdminReportsPage() {
  const [rangeDays, setRangeDays] = useState<'7' | '30' | '90'>('30');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [merchantFilter, setMerchantFilter] = useState<string>('ALL');
  const [areaFilter, setAreaFilter] = useState<string>('ALL');

  const [revision, setRevision] = useState(0);
  const refresh = () => setRevision((v) => v + 1);
  const params = new URLSearchParams({ days: rangeDays });
  if (statusFilter !== 'ALL') params.set('status', statusFilter);
  if (merchantFilter !== 'ALL') params.set('merchantId', merchantFilter);
  if (areaFilter !== 'ALL') params.set('locationAreaId', areaFilter);
  const opsQuery = params.toString();

  // Only the operational report depends on all filters. Directory options do not.
  const ops = useAdminRead<OperationalReport>(`/admin/reports/operations?${opsQuery}`, revision);
  const analytics = useAdminRead<OverviewPayload>(`/admin/analytics/overview?days=${rangeDays}`, revision);
  const payments = useAdminRead<BillingOverviewPayload>('/admin/billing/overview', revision);
  const merchantOptions = useAdminRead<unknown>('/admin/merchants?page=0&size=100', revision);
  const areaOptions = useAdminRead<OptionItem[]>('/admin/location-areas', revision);
  const opsReport = ops?.ok && Array.isArray(ops.data?.items) ? ops.data : null;
  const overview = analytics?.ok ? analytics.data : null;
  const billing = payments?.ok ? payments.data : null;
  const merchants = useMemo(() => merchantOptions?.ok
    ? extractList<{ id: string; name?: string }>(merchantOptions.data).items.map(m => ({
      id: m.id, name: m.name || m.id.slice(0, 8),
    })) : [], [merchantOptions]);
  const areas = areaOptions?.ok && Array.isArray(areaOptions.data) ? areaOptions.data : [];
  const error = ops && !opsReport ? (ops.error || 'Không thể tải báo cáo vận hành.') : null;

  const effectiveDays = overview?.rangeDays ?? Number(rangeDays);
  const timezone = overview?.timezone ?? 'Asia/Ho_Chi_Minh';

  const kpis: AdminStatItem[] = useMemo(
    () => [
      {
        label: `Đơn theo bộ lọc (${effectiveDays} ngày)`,
        value: (opsReport?.ordersCount ?? 0).toLocaleString('vi-VN'),
        badgeText: `${opsReport?.completedOrdersCount ?? 0} hoàn tất`,
        trend: 'neutral',
        hint: `GMV hợp lệ theo bộ lọc: ${formatVnd(opsReport?.validGmvVnd ?? 0)}`,
      },
      {
        label: 'Tiền hàng theo bộ lọc',
        value: formatVnd(opsReport?.knownSubtotalVnd ?? 0),
        badgeText: `${opsReport?.negotiatedShippingOrdersCount ?? 0} đơn phí thỏa thuận`,
        trend: 'neutral',
        hint: 'Phí giao thỏa thuận giữ nguyên null (POL-06)',
      },
      {
        label: 'Xác nhận thanh toán trực tiếp',
        value: (opsReport?.directPaymentConfirmedCount ?? 0).toLocaleString('vi-VN'),
        badgeText: 'Hoa hồng 0%',
        trend: 'up',
        hint: 'Tách biệt với trạng thái Hoàn tất đơn (POL-02)',
      },
      {
        label: 'Doanh thu gói Seller Billing',
        value: formatVnd(billing?.collectedVnd ?? 0),
        trend: (billing?.collectedVnd ?? 0) > 0 ? 'up' : 'neutral',
        hint: `${billing?.paidInvoices ?? 0} hóa đơn gói cước đã thanh toán`,
      },
    ],
    [opsReport, billing, effectiveDays]
  );

  const dailySeries: RevenueSeriesPoint[] = useMemo(
    () =>
      (overview?.dailySeries ?? []).map((b) => ({
        label: formatShortDay(b.date),
        gmv: Math.round((b.gmvVnd ?? 0) / 1000),
        orders: b.ordersCount ?? 0,
      })),
    [overview]
  );

  const hasPeriodGmv = useMemo(() => dailySeries.some((d) => d.gmv > 0), [dailySeries]);
  const hasPeriodOrders = useMemo(() => dailySeries.some((d) => d.orders > 0), [dailySeries]);

  const statusData: CategoryBarDatum[] = useMemo(
    () =>
      (overview?.orderStatusBreakdown ?? []).map((s) => ({
        category: formatOrderStatusVi(s.status),
        value: s.count,
      })),
    [overview]
  );

  const exportSynchronizedCsv = () => {
    window.open(`/api/v1/admin/reports/operations/export?${opsQuery}`, '_blank', 'noopener,noreferrer');
    toast.success('Đang tải file CSV khớp đúng bộ lọc vận hành hiện tại');
  };

  return (
    <div className="space-y-6" data-testid="admin-reports-page">
      <PageHeader
        title="Báo cáo vận hành & Thống kê (POL-07)"
        description={`Lọc theo khoảng thời gian, trạng thái đơn, cửa hàng và địa bàn (${effectiveDays} ngày · ${timezone}); CSV dùng chung đúng bộ lọc từ backend.`}
      >
        <Tabs value={rangeDays} onValueChange={(v) => setRangeDays(v as '7' | '30' | '90')}>
          <TabsList>
            <TabsTrigger value="7">7 ngày</TabsTrigger>
            <TabsTrigger value="30">30 ngày</TabsTrigger>
            <TabsTrigger value="90">90 ngày</TabsTrigger>
          </TabsList>
        </Tabs>
        <Button variant="outline" size="sm" onClick={refresh}>
          <IconRefresh className="size-4" /> Làm mới
        </Button>
        <Button
          size="sm"
          onClick={exportSynchronizedCsv}
          disabled={!opsReport}
          data-testid="reports-export-csv-btn"
        >
          <IconDownload className="size-4" /> Xuất CSV theo bộ lọc
        </Button>
      </PageHeader>

      {error && <AdminErrorBanner message={error} onRetry={refresh} />}

      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card p-3.5">
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-52" data-testid="reports-filter-status">
            <SelectValue placeholder="Trạng thái đơn" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">Tất cả trạng thái đơn</SelectItem>
            <SelectItem value="PENDING_CONFIRMATION">Chờ xác nhận</SelectItem>
            <SelectItem value="CONFIRMED">Đã xác nhận</SelectItem>
            <SelectItem value="COMPLETED">Hoàn tất</SelectItem>
            <SelectItem value="CANCELLED_BEFORE_CONFIRMATION">Đã hủy trước xác nhận</SelectItem>
            <SelectItem value="DELIVERY_ISSUE_REPORTED">Báo lỗi giao hàng</SelectItem>
          </SelectContent>
        </Select>

        <Select value={merchantFilter} onValueChange={setMerchantFilter}>
          <SelectTrigger className="w-56" data-testid="reports-filter-merchant">
            <SelectValue placeholder="Cửa hàng" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">Tất cả cửa hàng</SelectItem>
            {merchants.map((m) => (
              <SelectItem key={m.id} value={m.id}>
                {m.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={areaFilter} onValueChange={setAreaFilter}>
          <SelectTrigger className="w-52" data-testid="reports-filter-area">
            <SelectValue placeholder="Địa bàn" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">Tất cả địa bàn</SelectItem>
            {areas.map((a) => (
              <SelectItem key={a.id} value={a.id}>
                {a.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Badge variant="outline" className="ml-auto">
          Báo cáo tùy biến đa chiều: Hoãn theo POL-07
        </Badge>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((stat, i) => (i === 3 ? !payments : !ops) ? (
          <Skeleton key={stat.label} className="h-24 w-full" />
        ) : <StatCard key={stat.label} stat={(i === 3 ? billing : opsReport)
          ? stat : { ...stat, value: '—', badgeText: undefined, hint: 'Chưa có dữ liệu đã xác minh' }} />)}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>
              {hasPeriodGmv
                ? `Diễn biến GMV hợp lệ (${effectiveDays} ngày)`
                : `Diễn biến đơn tạo mới (${effectiveDays} ngày)`}
            </CardTitle>
            <CardDescription>
              {hasPeriodGmv
                ? `Chuỗi dữ liệu theo ngày (${timezone}) · Đơn vị: nghìn ₫.`
                : hasPeriodOrders
                  ? `GMV hợp lệ trong kỳ là 0 ₫; biểu đồ hiển thị số đơn tạo mới theo ngày (${timezone}).`
                  : `Chuỗi dữ liệu theo ngày trong ${effectiveDays} ngày gần nhất (${timezone}).`}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {!analytics ? (
              <Skeleton className="h-[240px] w-full" />
            ) : hasPeriodGmv || hasPeriodOrders ? (
              <RevenueAreaChart data={dailySeries} metric={hasPeriodGmv ? 'gmv' : 'orders'} />
            ) : (
              <p className="py-10 text-center text-sm text-muted-foreground">
                {analytics.ok ? `Chưa có dữ liệu giao dịch trong ${effectiveDays} ngày gần nhất.` : 'Không tải được thống kê.'}
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Cơ cấu trạng thái đơn ({effectiveDays} ngày)</CardTitle>
            <CardDescription>Số lượng đơn phát sinh trong kỳ theo trạng thái xử lý</CardDescription>
          </CardHeader>
          <CardContent>
            {!analytics ? (
              <Skeleton className="h-[240px] w-full" />
            ) : statusData.length > 0 ? (
              <CategoryBarChart data={statusData} unitSuffix=" đơn" />
            ) : (
              <p className="py-10 text-center text-sm text-muted-foreground">
                {analytics.ok ? 'Chưa có đơn hàng nào trong kỳ.' : 'Không tải được thống kê.'}
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle>Bảng đơn vận hành theo bộ lọc ({opsReport?.items.length ?? 0})</CardTitle>
              <CardDescription>
                Dữ liệu khớp 1-1 với file CSV xuất từ /api/v1/admin/reports/operations/export.
              </CardDescription>
            </div>
            <div className="hidden items-center gap-1.5 text-xs text-muted-foreground sm:flex">
              <IconInfoCircle className="size-3.5" />
              <span>Hoa hồng sàn 0% · Phí giao thỏa thuận giữ null</span>
            </div>
          </div>
        </CardHeader>
        <CardContent className="px-0">
          <Table data-testid="reports-operations-table">
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">Mã đơn</TableHead>
                <TableHead>Cửa hàng &amp; Địa bàn</TableHead>
                <TableHead>Trạng thái đơn</TableHead>
                <TableHead>Thanh toán trực tiếp</TableHead>
                <TableHead className="text-right">Tiền hàng &amp; Phí giao</TableHead>
                <TableHead className="pr-4 text-right">Thời gian tạo</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {!opsReport || opsReport.items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-6 text-center text-sm text-muted-foreground">
                    {!ops ? 'Đang tải đơn hàng…' : error ? 'Không tải được dữ liệu.' : 'Không có đơn hàng nào khớp bộ lọc hiện tại.'}
                  </TableCell>
                </TableRow>
              ) : (
                opsReport.items.map((r) => (
                  <TableRow key={r.orderId}>
                    <TableCell className="pl-4 font-mono text-xs font-medium">
                      <Link href={`/admin/orders/${r.orderId}/history`} className="hover:underline">
                        {r.orderCode}
                      </Link>
                    </TableCell>
                    <TableCell className="text-xs">
                      <div className="font-medium text-foreground">{r.merchantName}</div>
                      <div className="text-muted-foreground">{r.locationAreaName}</div>
                    </TableCell>
                    <TableCell>
                      <AdminStatusBadge
                        status={r.orderStatus}
                        label={formatOrderStatusVi(r.orderStatus)}
                      />
                    </TableCell>
                    <TableCell className="text-xs">
                      <Badge
                        variant={
                          r.directPaymentStatus === 'CONFIRMED_DIRECT' ? 'default' : 'outline'
                        }
                      >
                        {r.directPaymentStatus === 'CONFIRMED_DIRECT'
                          ? 'Đã xác nhận'
                          : 'Chưa xác nhận'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right text-xs tabular-nums">
                      <div className="font-semibold text-foreground">{formatVnd(r.subtotalVnd)}</div>
                      <div className="text-muted-foreground">
                        {r.shippingFeeType === 'NEGOTIATED'
                          ? 'Phí giao hàng đang thỏa thuận'
                          : r.shippingFeeVnd != null
                            ? `Phí giao: ${formatVnd(r.shippingFeeVnd)}`
                            : 'Không áp dụng'}
                      </div>
                    </TableCell>
                    <TableCell className="pr-4 text-right text-xs text-muted-foreground tabular-nums">
                      {formatDateTimeVi(r.createdAt)}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
