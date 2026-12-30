'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  IconArrowUpRight,
  IconInfoCircle,
  IconRefresh,
  IconScale,
  IconShieldCheck,
} from '@tabler/icons-react';
import { toast } from '@/lib/notifications';

import { clientApi, formatVnd } from '@/lib/covie-api';
import { formatOrderStatusVi } from '@/lib/order-status';
import { PageHeader } from '@/components/admin-core/page-header';
import { StatCard, type AdminStatItem } from '@/components/admin-core/stat-card';
import { AdminErrorBanner, AdminStatusBadge, formatDateTimeVi } from '@/components/admin-core/admin-helpers';
import { Button } from '@/components/admin-core/ui/button';
import { Badge } from '@/components/admin-core/ui/badge';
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

interface OperationalOrderRow {
  orderId: string;
  orderCode: string;
  orderType: string;
  orderStatus: string;
  paymentMethod: string;
  directPaymentStatus: string;
  merchantName: string;
  subtotalVnd: number;
  shippingFeeType?: string | null;
  shippingFeeVnd?: number | null;
  knownTotalVnd: number;
  totalAmountVnd?: number | null;
  createdAt: string;
}

interface OperationalReport {
  ordersCount: number;
  completedOrdersCount: number;
  directPaymentConfirmedCount: number;
  negotiatedShippingOrdersCount: number;
  validGmvVnd: number;
  platformCommissionVnd: number;
  platformProcessingFeeVnd: number;
  items: OperationalOrderRow[];
}

interface SupportCaseRow {
  id: string;
  caseCode: string;
  orderId: string;
  orderCode: string;
  buyerName: string;
  merchantName: string;
  status: string;
  resolutionType?: string | null;
  refundAgreedAmountVnd?: number | null;
  refundAgreedAt?: string | null;
  refundAgreedByName?: string | null;
  refundConfirmedAt?: string | null;
  refundConfirmedByName?: string | null;
}

const DIRECT_PAYMENT_VI: Record<string, string> = {
  UNCONFIRMED: 'Chưa xác nhận riêng',
  CONFIRMED_DIRECT: 'Đã xác nhận thanh toán trực tiếp',
  DISPUTED: 'Đang đối chiếu',
};

/** Reconciled POL-01 / POL-02 / POL-03 Finance & Direct Reconciliation View (zero fake payout/commission) */
export default function AdminMarketplaceFinancePage() {
  const [report, setReport] = useState<OperationalReport | null>(null);
  const [cases, setCases] = useState<SupportCaseRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async (manual = false) => {
    setError(null);
    const [repRes, caseRes] = await Promise.all([
      clientApi<OperationalReport>('/admin/reports/operations?days=30'),
      clientApi<SupportCaseRow[]>('/admin/support-cases'),
    ]);
    if (repRes.ok && repRes.data) {
      setReport(repRes.data);
    } else if (repRes.status !== 403) {
      setError(repRes.error || 'Không thể tải dữ liệu đối chiếu giao dịch.');
    }
    if (caseRes.ok && Array.isArray(caseRes.data)) {
      setCases(caseRes.data);
    }
    if (manual) toast.success('Đã làm mới dữ liệu đối chiếu tài chính');
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      clientApi<OperationalReport>('/admin/reports/operations?days=30'),
      clientApi<SupportCaseRow[]>('/admin/support-cases'),
    ]).then(([repRes, caseRes]) => {
      if (!active) return;
      if (repRes.ok && repRes.data) setReport(repRes.data);
      if (caseRes.ok && Array.isArray(caseRes.data)) setCases(caseRes.data);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const kpis: AdminStatItem[] = [
    {
      label: 'Hoa hồng & Phí xử lý sàn (POL-01)',
      value: '0% · 0 ₫',
      badgeText: 'Đã chốt',
      trend: 'neutral',
      hint: 'Mọi ngành hàng 0%; gói thuê bao thuộc Seller Billing',
    },
    {
      label: 'Đơn hoàn tất (30 ngày)',
      value: String(report?.completedOrdersCount ?? 0),
      badgeText: `/${report?.ordersCount ?? 0} đơn`,
      trend: 'neutral',
      hint: 'Trạng thái đơn tách biệt với trạng thái thanh toán trực tiếp',
    },
    {
      label: 'Đơn xác nhận thanh toán trực tiếp',
      value: String(report?.directPaymentConfirmedCount ?? 0),
      badgeText: 'POL-02',
      trend: 'up',
      hint: 'Người mua thanh toán trực tiếp cho cửa hàng (COD / CK)',
    },
    {
      label: 'Hồ sơ khiếu nại hoàn trực tiếp',
      value: String(cases.filter((c) => c.refundAgreedAt != null).length),
      badgeText: `/${cases.length} hồ sơ`,
      trend: 'neutral',
      hint: 'Theo dõi riêng Đã đồng ý hoàn & Đã xác nhận hoàn (POL-03)',
    },
  ];

  return (
    <div className="space-y-6" data-testid="admin-marketplace-finance-page">
      <PageHeader
        title="Chính sách 0% & Đối chiếu thanh toán trực tiếp"
        description="Hiển thị minh bạch mô hình không thu hoa hồng (POL-01), tách bạch Hoàn tất đơn với Thanh toán trực tiếp (POL-02) và theo dõi hoàn tiền trực tiếp (POL-03)."
      >
        <Button variant="outline" size="sm" onClick={() => void loadAll(true)}>
          <IconRefresh className="size-4" /> Làm mới
        </Button>
        <Button variant="outline" size="sm" asChild>
          <Link href="/admin/billing">
            Seller Billing (Gói thuê bao) <IconArrowUpRight className="size-4" />
          </Link>
        </Button>
      </PageHeader>

      {error && <AdminErrorBanner message={error} onRetry={() => void loadAll(true)} />}

      <div className="rounded-lg border border-border bg-muted/40 p-4 text-sm space-y-2">
        <div className="flex items-center gap-2 font-semibold text-foreground">
          <IconInfoCircle className="size-4 text-primary" />
          <span>Phạm vi đã chốt theo quyết định chủ dự án (POL-01, POL-02, POL-03)</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge variant="outline">Khấu trừ hoa hồng / phí xử lý (G03*, G09*): Hoãn theo POL-01 (0%)</Badge>
          <Badge variant="outline">Kỳ chi trả / ngưỡng / cổng payout (G05*): Hoãn theo POL-02</Badge>
          <Badge variant="outline">Lệnh chuyển tiền hoàn qua sàn (G06*): Hoãn theo POL-03</Badge>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((stat) => (
          <StatCard key={stat.label} stat={stat} />
        ))}
      </div>

      <Tabs defaultValue="orders">
        <TabsList>
          <TabsTrigger value="orders">
            <IconScale className="size-4" /> Đối chiếu đơn &amp; Thanh toán trực tiếp ({report?.items.length ?? 0})
          </TabsTrigger>
          <TabsTrigger value="refunds">
            <IconShieldCheck className="size-4" /> Hồ sơ khiếu nại &amp; Hoàn trực tiếp ({cases.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="orders" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>Tách bạch Trạng thái đơn vs Thanh toán trực tiếp (POL-02)</CardTitle>
              <CardDescription>
                Người mua thanh toán trực tiếp cho cửa hàng qua COD hoặc chuyển khoản thỏa thuận. Nhấp mã đơn để ghi nhận xác nhận thanh toán trực tiếp.
              </CardDescription>
            </CardHeader>
            <CardContent className="px-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-4">Mã đơn</TableHead>
                    <TableHead>Cửa hàng</TableHead>
                    <TableHead>Trạng thái đơn</TableHead>
                    <TableHead>Thanh toán trực tiếp (POL-02)</TableHead>
                    <TableHead className="pr-4 text-right">Tiền hàng / Phí giao</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={5} className="py-6 text-center text-sm text-muted-foreground">
                        Đang tải...
                      </TableCell>
                    </TableRow>
                  ) : !report || report.items.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="py-6 text-center text-sm text-muted-foreground">
                        Chưa có đơn hàng trong 30 ngày gần nhất.
                      </TableCell>
                    </TableRow>
                  ) : (
                    report.items.map((row) => (
                      <TableRow key={row.orderId}>
                        <TableCell className="pl-4 font-mono text-xs font-medium">
                          <Link
                            href={`/admin/orders/${row.orderId}/history`}
                            className="hover:underline"
                          >
                            {row.orderCode}
                          </Link>
                        </TableCell>
                        <TableCell className="text-sm">{row.merchantName}</TableCell>
                        <TableCell>
                          <AdminStatusBadge
                            status={row.orderStatus}
                            label={formatOrderStatusVi(row.orderStatus)}
                          />
                        </TableCell>
                        <TableCell className="text-xs">
                          <Badge
                            variant={
                              row.directPaymentStatus === 'CONFIRMED_DIRECT' ? 'default' : 'outline'
                            }
                          >
                            {DIRECT_PAYMENT_VI[row.directPaymentStatus] || row.directPaymentStatus}
                          </Badge>
                          <span className="ml-1.5 text-muted-foreground">{row.paymentMethod}</span>
                        </TableCell>
                        <TableCell className="pr-4 text-right text-xs tabular-nums">
                          <div className="font-semibold text-foreground">
                            {formatVnd(row.subtotalVnd)}
                          </div>
                          <div className="text-muted-foreground">
                            {row.shippingFeeType === 'NEGOTIATED'
                              ? 'Phí giao hàng đang thỏa thuận'
                              : row.shippingFeeVnd != null
                                ? `Phí giao: ${formatVnd(row.shippingFeeVnd)}`
                                : 'Không áp dụng phí giao'}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="refunds" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>Theo dõi thỏa thuận &amp; xác nhận hoàn tiền trực tiếp (POL-03)</CardTitle>
              <CardDescription>
                Cửa hàng hoàn trực tiếp cho người mua; hệ thống chỉ ghi nhận 2 mốc độc lập, không tạo lệnh chuyển tiền.
              </CardDescription>
            </CardHeader>
            <CardContent className="px-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-4">Mã hồ sơ / Đơn</TableHead>
                    <TableHead>Khách / Cửa hàng</TableHead>
                    <TableHead>Mốc 1: Đã đồng ý hoàn</TableHead>
                    <TableHead>Mốc 2: Đã xác nhận hoàn</TableHead>
                    <TableHead className="pr-4 text-right">Xử lý</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {cases.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="py-6 text-center text-sm text-muted-foreground">
                        Chưa có hồ sơ khiếu nại nào.
                      </TableCell>
                    </TableRow>
                  ) : (
                    cases.map((c) => (
                      <TableRow key={c.id}>
                        <TableCell className="pl-4 font-mono text-xs">
                          <div className="font-semibold">{c.caseCode}</div>
                          <div className="text-muted-foreground">{c.orderCode}</div>
                        </TableCell>
                        <TableCell className="text-xs">
                          <div>{c.buyerName}</div>
                          <div className="text-muted-foreground">{c.merchantName}</div>
                        </TableCell>
                        <TableCell className="text-xs">
                          {c.refundAgreedAt ? (
                            <div>
                              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                {formatVnd(c.refundAgreedAmountVnd ?? 0)}
                              </span>
                              <div className="text-muted-foreground">
                                {c.refundAgreedByName} · {formatDateTimeVi(c.refundAgreedAt)}
                              </div>
                            </div>
                          ) : (
                            <span className="text-muted-foreground">Chưa đồng ý</span>
                          )}
                        </TableCell>
                        <TableCell className="text-xs">
                          {c.refundConfirmedAt ? (
                            <div>
                              <Badge variant="default">Đã xác nhận hoàn</Badge>
                              <div className="mt-0.5 text-muted-foreground">
                                {c.refundConfirmedByName} · {formatDateTimeVi(c.refundConfirmedAt)}
                              </div>
                            </div>
                          ) : (
                            <span className="text-muted-foreground">Chưa xác nhận</span>
                          )}
                        </TableCell>
                        <TableCell className="pr-4 text-right">
                          <Button size="sm" variant="outline" asChild>
                            <Link href="/admin/support">Mở CSKH</Link>
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
