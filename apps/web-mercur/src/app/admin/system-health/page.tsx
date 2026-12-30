'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  IconActivityHeartbeat,
  IconDatabase,
  IconServer,
  IconRefresh,
  IconShieldCheck,
  IconPlugConnected,
} from '@tabler/icons-react';
import { toast } from '@/lib/notifications';

import { clientApi } from '@/lib/covie-api';
import { PageHeader } from '@/components/admin-core/page-header';
import { StatCard, type AdminStatItem } from '@/components/admin-core/stat-card';
import { Badge } from '@/components/admin-core/ui/badge';
import { Button } from '@/components/admin-core/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/admin-core/ui/card';

const TARGETS = [
  { name: 'Admin Analytics Overview', endpoint: '/admin/analytics/overview' },
  { name: 'Orders Read API', endpoint: '/admin/orders?page=0&size=1' },
  { name: 'Catalog & Listings API', endpoint: '/admin/catalog-items?page=0&size=1' },
  { name: 'Moderation Queue API', endpoint: '/admin/moderation-cases?page=0&size=1' },
  { name: 'Billing Overview API', endpoint: '/admin/billing/overview' },
  { name: 'System Settings Registry', endpoint: '/admin/settings' },
  { name: 'Audit Logs Stream', endpoint: '/admin/audit-logs?page=0&size=1' },
] as const;

interface ProbeResult {
  name: string;
  endpoint: string;
  status: number;
  latencyMs: number;
}

function statusLabel(status: number) {
  if (status === 0) return 'Không nhận được phản hồi HTTP';
  if (status === 401) return 'HTTP 401 · Cần đăng nhập';
  if (status === 403) return 'HTTP 403 · Không có quyền';
  if (status === 404) return 'HTTP 404 · Endpoint không khả dụng';
  return `HTTP ${status}`;
}

const isSuccess = (p: ProbeResult) => p.status >= 200 && p.status < 300;

export default function AdminSystemHealthPage() {
  const [run, setRun] = useState(0);
  const [scan, setScan] = useState<{ run: number; probes: ProbeResult[]; at: string } | null>(null);
  const [google, setGoogle] = useState<{ run: number; configured: boolean | null } | null>(null);
  const checking = scan?.run !== run;

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 15_000);
    const options = { signal: controller.signal, skipAuthRetry: true };
    const probesPromise = Promise.all(TARGETS.map(async ({ name, endpoint }) => {
      const start = performance.now();
      const { status } = await clientApi(endpoint, options);
      return { name, endpoint: `/api/v1${endpoint}`, status, latencyMs: Math.round(performance.now() - start) };
    })).then((probes) => {
      if (!active) return;
      setScan({ run, probes, at: new Date().toLocaleTimeString('vi-VN') });
      if (run > 0) {
        const readable = probes.filter(isSuccess).length;
        const message = `Đã kiểm tra: ${readable}/${probes.length} endpoint đọc được.`;
        if (readable === probes.length) toast.success(message);
        else toast.warning(message);
      }
    });
    const googlePromise = clientApi<{ configured?: boolean }>('/auth/google/status', options).then(({ ok, data }) => {
      if (active) setGoogle({ run, configured: ok && typeof data?.configured === 'boolean' ? data.configured : null });
    });
    void Promise.all([probesPromise, googlePromise]).finally(() => window.clearTimeout(timeout));
    return () => {
      active = false;
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [run]);

  const probes = !checking && scan ? scan.probes : [];
  const readable = probes.filter(isSuccess).length;
  const responses = probes.filter((p) => p.status > 0);
  const average = responses.length
    ? `${Math.round(responses.reduce((sum, p) => sum + p.latencyMs, 0) / responses.length)} ms`
    : '—';
  const coverage = !readable ? (responses.length ? 'Không đọc được' : 'Không có phản hồi') :
    readable < TARGETS.length ? 'Một phần' : 'Đầy đủ';

  const kpis: AdminStatItem[] = [
    {
      label: 'Endpoint Admin đọc được',
      value: checking ? '—' : `${readable}/${TARGETS.length}`,
      badgeText: checking ? undefined : readable === TARGETS.length ? `Đủ ${TARGETS.length}` : `${TARGETS.length - readable} chưa đọc được`,
      trend: checking ? 'neutral' : readable === TARGETS.length ? 'up' : 'down',
      hint: `Lần kiểm tra: ${scan?.at || '—'}. Chỉ tính phản hồi HTTP 2xx.`,
    },
    {
      label: 'Thời gian phản hồi trung bình',
      value: checking ? '—' : average,
      trend: 'neutral',
      hint: 'Đo từ trình duyệt cho các endpoint có phản hồi HTTP, kể cả phản hồi lỗi.',
    },
    {
      label: 'Truy cập Admin API',
      value: checking ? '—' : coverage,
      trend: checking || readable < TARGETS.length ? 'neutral' : 'up',
      hint: 'Theo 7 endpoint chỉ đọc; không phải trạng thái máy chủ hay container.',
    },
    {
      label: 'Cờ thanh toán và billing',
      value: 'Chưa xác minh',
      trend: 'neutral',
      hint: 'API tổng quan billing không cung cấp trạng thái bật/tắt các cờ.',
    },
  ];
  const googleStatus = google?.run !== run ? 'Đang kiểm tra' : google.configured === true ? 'Đã cấu hình' :
    google.configured === false ? 'Chưa cấu hình' : 'Chưa xác minh';
  const integrations = [
    {
      name: 'Google OAuth 2.0',
      status: googleStatus,
      scope: 'Auth',
      detail: 'Trạng thái cấu hình do API Google của CoVie cung cấp; không thử đăng nhập.',
    },
    {
      name: 'MinIO Object Storage',
      status: 'Chưa xác minh',
      scope: 'Media',
      detail: 'Trang này không kiểm tra kết nối kho ảnh và tài liệu.',
    },
    {
      name: 'payOS / Thanh toán',
      status: 'Chưa xác minh',
      scope: 'Payment',
      detail: 'Không kiểm tra kết nối payOS và không thực hiện giao dịch.',
    },
    {
      name: 'Email SMTP',
      status: 'Chưa xác minh',
      scope: 'N03 · SMTP',
      detail: 'Trang này không kiểm tra cấu hình SMTP và không gửi thư thử.',
    },
  ];

  return (
    <div className="space-y-6" data-testid="admin-system-health-page">
      <PageHeader
        title="Trạng thái hệ thống & Tích hợp"
        description="Kiểm tra các API quản trị từ trình duyệt và xem trạng thái cấu hình nào có thể xác minh."
      >
        <Button variant="outline" size="sm" asChild>
          <Link href="/admin/settings">Cài đặt hệ thống</Link>
        </Button>
        <Button variant="outline" size="sm" asChild>
          <Link href="/admin/audit">Nhật ký kiểm toán</Link>
        </Button>
        <Button size="sm" onClick={() => setRun((n) => n + 1)} disabled={checking}>
          <IconRefresh className={`size-4 ${checking ? 'animate-spin' : ''}`} /> Kiểm tra ngay
        </Button>
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((stat) => (
          <StatCard key={stat.label} stat={stat} />
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <IconActivityHeartbeat className="size-4" /> Kiểm tra trực tiếp các Admin Endpoints
            </CardTitle>
            <CardDescription>
              Đo phản hồi HTTP qua đường dẫn cùng nguồn /api/v1 bằng yêu cầu chỉ đọc.
            </CardDescription>
          </CardHeader>
          <CardContent className="divide-y divide-border" aria-busy={checking}>
            {checking && <p role="status" className="py-3 text-sm text-muted-foreground">Đang kiểm tra 7 endpoint…</p>}
            {probes.map((p) => (
              <div key={p.endpoint} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <div className="min-w-0">
                  <p className="font-medium text-foreground">{p.name}</p>
                  <p className="truncate font-mono text-xs text-muted-foreground">{p.endpoint}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="font-mono text-xs text-muted-foreground tabular-nums">
                    {p.status > 0 ? `${p.latencyMs} ms` : '—'}
                  </span>
                  <Badge
                    variant="secondary"
                    className={
                      isSuccess(p)
                        ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                        : 'bg-rose-500/10 text-rose-700 dark:text-rose-400'
                    }
                  >
                    {statusLabel(p.status)}
                  </Badge>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <IconPlugConnected className="size-4" /> Tích hợp dịch vụ (N07)
            </CardTitle>
            <CardDescription>Chỉ hiển thị những gì kiểm tra được; không hiển thị thông tin đăng nhập.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {integrations.map((item) => (
              <div
                key={item.name}
                data-testid={item.scope.startsWith('N03') ? 'n03-smtp-masked-card' : undefined}
                className="rounded-lg border border-border p-3 text-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="outline">{item.scope}</Badge>
                  <Badge variant="secondary">{item.status}</Badge>
                </div>
                <p className="mt-1.5 text-xs font-medium text-foreground">{item.name}</p>
                <p className="mt-1 text-[11px] text-muted-foreground">{item.detail}</p>
              </div>
            ))}
            <div className="flex items-center gap-2 rounded-lg bg-muted/60 p-2.5 text-xs text-muted-foreground">
              <IconShieldCheck className="size-4 shrink-0 text-emerald-600" />
              <span>Không hiển thị khóa bí mật, token hay thông tin kết nối DB thô trên giao diện.</span>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card size="sm">
          <CardContent className="flex items-center gap-3 text-sm">
            <IconServer className="size-5 text-muted-foreground" />
            <div>
              <p className="font-medium">Thành phần frontend</p>
              <p className="text-xs text-muted-foreground">
                Next.js · CoVie Web Mercur
              </p>
            </div>
          </CardContent>
        </Card>
        <Card size="sm">
          <CardContent className="flex items-center gap-3 text-sm">
            <IconDatabase className="size-5 text-muted-foreground" />
            <div>
              <p className="font-medium">Thành phần backend</p>
              <p className="text-xs text-muted-foreground">
                Spring Boot API · PostgreSQL/PostGIS · Redis. Không đo từng dịch vụ tại đây.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
