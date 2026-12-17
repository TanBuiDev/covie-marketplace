'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  IconActivityHeartbeat,
  IconDatabase,
  IconServer,
  IconRefresh,
  IconShieldCheck,
  IconPlugConnected,
} from '@tabler/icons-react';
import { toast } from 'sonner';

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

interface ProbeResult {
  name: string;
  endpoint: string;
  ok: boolean;
  status: number;
  latencyMs: number;
}

/**
 * Covers Phase 03 Domain N (N07 Integrations, N09 System Health & Status — readonly).
 * Probes live read-only CoVie admin endpoints to display real latency and availability.
 */
export default function AdminSystemHealthPage() {
  const [probes, setProbes] = useState<ProbeResult[]>([]);
  const [checking, setChecking] = useState(true);
  const [lastChecked, setLastChecked] = useState<string>('');

  const runProbes = useCallback(async (manual = false) => {
    setChecking(true);
    const targets = [
      { name: 'Admin Analytics Overview', endpoint: '/admin/analytics/overview' },
      { name: 'Orders Read API', endpoint: '/admin/orders?page=0&size=1' },
      { name: 'Catalog & Listings API', endpoint: '/admin/catalog-items?page=0&size=1' },
      { name: 'Moderation Queue API', endpoint: '/admin/moderation-cases?page=0&size=1' },
      { name: 'Billing Overview API', endpoint: '/admin/billing/overview' },
      { name: 'System Settings Registry', endpoint: '/admin/settings' },
      { name: 'Audit Logs Stream', endpoint: '/admin/audit-logs?page=0&size=1' },
    ];
    const results = await Promise.all(
      targets.map(async (t) => {
        const start = performance.now();
        const res = await clientApi(t.endpoint);
        const latencyMs = Math.round(performance.now() - start);
        return {
          name: t.name,
          endpoint: `/api/v1${t.endpoint}`,
          ok: res.ok,
          status: res.status,
          latencyMs,
        };
      })
    );
    setProbes(results);
    setLastChecked(new Date().toLocaleTimeString('vi-VN'));
    setChecking(false);
    if (manual) toast.success('Đã kiểm tra trạng thái kết nối toàn bộ dịch vụ Admin API');
  }, []);

  useEffect(() => {
    let active = true;
    const targets = [
      { name: 'Admin Analytics Overview', endpoint: '/admin/analytics/overview' },
      { name: 'Orders Read API', endpoint: '/admin/orders?page=0&size=1' },
      { name: 'Catalog & Listings API', endpoint: '/admin/catalog-items?page=0&size=1' },
      { name: 'Moderation Queue API', endpoint: '/admin/moderation-cases?page=0&size=1' },
      { name: 'Billing Overview API', endpoint: '/admin/billing/overview' },
      { name: 'System Settings Registry', endpoint: '/admin/settings' },
      { name: 'Audit Logs Stream', endpoint: '/admin/audit-logs?page=0&size=1' },
    ];
    Promise.all(
      targets.map(async (t) => {
        const start = performance.now();
        const res = await clientApi(t.endpoint);
        const latencyMs = Math.round(performance.now() - start);
        return {
          name: t.name,
          endpoint: `/api/v1${t.endpoint}`,
          ok: res.ok,
          status: res.status,
          latencyMs,
        };
      })
    ).then((results) => {
      if (!active) return;
      setProbes(results);
      setLastChecked(new Date().toLocaleTimeString('vi-VN'));
      setChecking(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const healthyCount = probes.filter((p) => p.ok).length;
  const failedCount = probes.filter((p) => !p.ok).length;
  const avgLatency =
    probes.length > 0
      ? Math.round(probes.reduce((s, p) => s + p.latencyMs, 0) / probes.length)
      : 0;

  const kpis: AdminStatItem[] = [
    {
      label: 'Dịch vụ API sẵn sàng',
      value: checking ? '—' : `${healthyCount}/${probes.length}`,
      badgeText:
        !checking && probes.length > 0
          ? failedCount === 0
            ? 'Ổn định'
            : `${failedCount} lỗi`
          : undefined,
      trend: failedCount === 0 ? 'up' : 'down',
      hint: `Kiểm tra lúc ${lastChecked || '—'} · không dùng fallback mô phỏng`,
    },
    {
      label: 'Độ trễ trung bình',
      value: checking ? '—' : `${avgLatency} ms`,
      trend: avgLatency < 300 ? 'up' : 'neutral',
      hint: 'Đo trực tiếp qua proxy same-origin /api/v1',
    },
    {
      label: 'Hạ tầng kết nối API',
      value: checking ? '—' : healthyCount > 0 ? 'API trực tuyến' : 'Mất kết nối API',
      trend: healthyCount > 0 ? 'up' : 'down',
      hint: 'Kiểm chứng gián tiếp qua phản hồi thực tế của Spring Boot API',
    },
    {
      label: 'Chế độ bảo vệ tài chính',
      value: 'Flags OFF (mặc định)',
      trend: 'up',
      hint: 'Chưa kích hoạt thanh toán thật, payout hay giải phóng billing',
    },
  ];

  const integrations = [
    {
      name: 'Google OAuth 2.0 (Đăng nhập / Quên mật khẩu)',
      status: 'Quản lý qua Env (Read-only)',
      scope: 'Auth',
      detail: 'Client ID/Secret ẩn theo chính sách bảo mật bí mật hạ tầng.',
    },
    {
      name: 'MinIO Object Storage (Ảnh sản phẩm & tài liệu)',
      status: 'Quản lý qua Env (Read-only)',
      scope: 'Media',
      detail: 'Bucket & khóa truy cập chỉ cấp ở backend, không trả về trình duyệt.',
    },
    {
      name: 'PayOS / Thanh toán đối tác (Billing)',
      status: 'An toàn (Flags OFF)',
      scope: 'Payment',
      detail: 'PAYOS_PAYMENT_ENABLED=false; không thực hiện giao dịch tiền thật.',
    },
    {
      name: 'Cấu hình Email SMTP (N03 · Masked Read-only)',
      status: 'MOCK_DEV · Read-only',
      scope: 'N03 · SMTP',
      detail:
        'Host: •••• · Auth: Managed via Ops Env · Không mở API ghi SMTP trực tuyến để bảo vệ bí mật hạ tầng (AGENTS.md).',
    },
  ];

  return (
    <div className="space-y-6" data-testid="admin-system-health-page">
      <PageHeader
        title="Trạng thái hệ thống & Tích hợp"
        description="Theo dõi sức khỏe dịch vụ backend, độ trễ API quản trị và trạng thái kết nối dịch vụ bên ngoài (N07, N09)."
      >
        <Button variant="outline" size="sm" asChild>
          <Link href="/admin/settings">Cài đặt hệ thống</Link>
        </Button>
        <Button variant="outline" size="sm" asChild>
          <Link href="/admin/audit">Nhật ký kiểm toán</Link>
        </Button>
        <Button size="sm" onClick={() => void runProbes(true)} disabled={checking}>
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
              Đo trạng thái HTTP và thời gian phản hồi thực tế từ Spring Boot API (chỉ đọc)
            </CardDescription>
          </CardHeader>
          <CardContent className="divide-y divide-border">
            {probes.map((p) => (
              <div key={p.endpoint} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <div className="min-w-0">
                  <p className="font-medium text-foreground">{p.name}</p>
                  <p className="truncate font-mono text-xs text-muted-foreground">{p.endpoint}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="font-mono text-xs text-muted-foreground tabular-nums">
                    {p.latencyMs} ms
                  </span>
                  <Badge
                    variant="secondary"
                    className={
                      p.ok
                        ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                        : 'bg-rose-500/10 text-rose-700 dark:text-rose-400'
                    }
                  >
                    HTTP {p.status}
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
            <CardDescription>Trạng thái kết nối hạ tầng & nhà cung cấp (bí mật đã ẩn)</CardDescription>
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
              <p className="font-medium">Runtime Frontend</p>
              <p className="text-xs text-muted-foreground">
                Next.js 16.4.5 · CoVie Web Mercur (`localhost:3001`) · OrbynAdmin Scoped Shell
              </p>
            </div>
          </CardContent>
        </Card>
        <Card size="sm">
          <CardContent className="flex items-center gap-3 text-sm">
            <IconDatabase className="size-5 text-muted-foreground" />
            <div>
              <p className="font-medium">Hạ tầng Backend cô lập</p>
              <p className="text-xs text-muted-foreground">
                Spring Boot API (`localhost:8081`) · PostgreSQL/PostGIS (`5433`) · Redis (`6380`)
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
