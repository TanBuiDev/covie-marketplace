'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  IconArrowLeft,
  IconCheck,
  IconX,
  IconEyeOff,
  IconEye,
  IconLock,
} from '@tabler/icons-react';
import { toast } from '@/lib/notifications';

import { clientApi } from '@/lib/covie-api';
import { PageHeader } from '@/components/admin-core/page-header';
import {
  AdminErrorBanner,
  AdminStatusBadge,
  AdminTableSkeleton,
  ConfirmReasonDialog,
  formatDateTimeVi,
} from '@/components/admin-core/admin-helpers';
import { Button } from '@/components/admin-core/ui/button';
import { Badge } from '@/components/admin-core/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/admin-core/ui/card';
import { Separator } from '@/components/admin-core/ui/separator';

interface ModerationCaseSummary {
  id: string;
  caseType?: string;
  status?: string;
  targetType?: string;
  targetId?: string;
  reasonCode?: string;
  description?: string;
  openedAt?: string;
  resolvedAt?: string | null;
  closedAt?: string | null;
}

interface ModerationActionItem {
  id?: string;
  action?: string;
  actionType?: string;
  reasonCode?: string;
  note?: string;
  createdAt?: string;
}

interface ModerationCaseDetailResponse extends Partial<ModerationCaseSummary> {
  moderationCase?: ModerationCaseSummary;
  actions?: ModerationActionItem[];
}

interface NormalizedModerationCase extends ModerationCaseSummary {
  actions: ModerationActionItem[];
}

function normalizeModerationDetail(
  raw: ModerationCaseDetailResponse
): NormalizedModerationCase {
  const base = raw.moderationCase ?? raw;
  return {
    id: base.id || '',
    caseType: base.caseType,
    status: base.status,
    targetType: base.targetType,
    targetId: base.targetId,
    reasonCode: base.reasonCode,
    description: base.description,
    openedAt: base.openedAt,
    resolvedAt: base.resolvedAt ?? base.closedAt ?? null,
    actions: Array.isArray(raw.actions) ? raw.actions : [],
  };
}

type CaseAction = 'approve' | 'reject' | 'hide-content' | 'restore-content' | 'close';

/** Ported from OrbynAdmin src/app/(app)/support/[id]/page.tsx (MIT) */
export default function AdminModerationCaseDetailPage() {
  const params = useParams<{ caseId: string }>();
  const caseId = params?.caseId;

  const [detail, setDetail] = useState<NormalizedModerationCase | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionModal, setActionModal] = useState<CaseAction | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!caseId) return;
    const res = await clientApi<ModerationCaseDetailResponse>(`/admin/moderation-cases/${caseId}`);
    if (res.ok && res.data) {
      setDetail(normalizeModerationDetail(res.data));
      setError(null);
    } else {
      setError(res.error || 'Không thể tải chi tiết hồ sơ kiểm duyệt.');
    }
    setLoading(false);
  }, [caseId]);

  useEffect(() => {
    if (!caseId) return;
    let active = true;
    clientApi<ModerationCaseDetailResponse>(`/admin/moderation-cases/${caseId}`).then((res) => {
      if (!active) return;
      if (res.ok && res.data) {
        setDetail(normalizeModerationDetail(res.data));
        setError(null);
      } else {
        setError(res.error || 'Không thể tải chi tiết hồ sơ kiểm duyệt.');
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [caseId]);

  const executeAction = async (reason: string) => {
    if (!caseId || !actionModal) return;
    setSubmitting(true);
    const res = await clientApi(`/admin/moderation-cases/${caseId}/${actionModal}`, {
      method: 'POST',
      headers: { 'Idempotency-Key': crypto.randomUUID() },
      body: reason
        ? { reasonCode: 'ADMIN_ACTION', note: reason }
        : { reasonCode: 'ADMIN_ACTION', note: 'Xử lý từ trang chi tiết kiểm duyệt' },
    });
    setSubmitting(false);
    if (!res.ok) {
      toast.error(res.error || 'Không thể xử lý hồ sơ.');
      return;
    }
    toast.success('Đã ghi nhận quyết định kiểm duyệt');
    setActionModal(null);
    await loadDetail();
  };

  return (
    <div className="space-y-6" data-testid="admin-moderation-detail-page">
      <PageHeader
        title={`Hồ sơ kiểm duyệt #${caseId?.slice(0, 8) || ''}`}
        description="Chi tiết bằng chứng, đối tượng báo cáo và lịch sử xử lý kiểm duyệt."
      >
        <Button variant="outline" size="sm" asChild>
          <Link href="/admin/moderation">
            <IconArrowLeft className="size-4" /> Quay lại hàng đợi
          </Link>
        </Button>
      </PageHeader>

      {error && <AdminErrorBanner message={error} onRetry={() => void loadDetail()} />}

      {loading ? (
        <AdminTableSkeleton rows={4} />
      ) : detail ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle>{detail.reasonCode || detail.caseType || 'Hồ sơ kiểm duyệt'}</CardTitle>
                <AdminStatusBadge status={detail.status || 'OPEN'} />
                {detail.targetType && <Badge variant="outline">{detail.targetType}</Badge>}
              </div>
              <CardDescription>
                Mở lúc {formatDateTimeVi(detail.openedAt)} · ID đầy đủ: {detail.id}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {detail.description && (
                <div className="rounded-lg border border-border bg-muted/40 p-3 text-sm">
                  {detail.description}
                </div>
              )}

              <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-muted-foreground">Loại hồ sơ</dt>
                  <dd className="font-medium">{detail.caseType || '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">ID đối tượng</dt>
                  <dd
                    data-testid="moderation-case-target-id"
                    className="font-mono text-xs break-all"
                  >
                    {detail.targetId || '—'}
                  </dd>
                </div>
              </dl>

              <Separator />

              <div className="space-y-2">
                <p className="text-sm font-medium">Thao tác quyết định</p>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => setActionModal('approve')}>
                    <IconCheck className="size-4" /> Phê duyệt
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => setActionModal('hide-content')}
                  >
                    <IconEyeOff className="size-4" /> Ẩn nội dung
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setActionModal('restore-content')}
                  >
                    <IconEye className="size-4" /> Khôi phục nội dung
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => setActionModal('reject')}
                  >
                    <IconX className="size-4" /> Từ chối
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setActionModal('close')}>
                    <IconLock className="size-4" /> Đóng hồ sơ
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Lịch sử xử lý</CardTitle>
              <CardDescription>Các hành động đã thực hiện trên hồ sơ</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {detail.actions && detail.actions.length > 0 ? (
                detail.actions.map((a, idx) => (
                  <div
                    key={a.id ?? idx}
                    className="rounded-lg border border-border p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-foreground">
                        {a.action || a.actionType || 'ACTION'}
                      </span>
                      <span className="text-muted-foreground tabular-nums">
                        {formatDateTimeVi(a.createdAt)}
                      </span>
                    </div>
                    {a.note && <p className="text-muted-foreground">{a.note}</p>}
                  </div>
                ))
              ) : (
                <p className="text-sm text-muted-foreground">Chưa có hành động nào được ghi nhận.</p>
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}

      <ConfirmReasonDialog
        open={!!actionModal}
        onOpenChange={(o) => !o && setActionModal(null)}
        title={`Xác nhận thao tác: ${actionModal ?? ''}`}
        description="Quyết định kiểm duyệt sẽ cập nhật trạng thái hồ sơ và lưu vào nhật ký kiểm toán."
        confirmLabel="Xác nhận"
        confirmVariant={
          actionModal === 'reject' || actionModal === 'hide-content' ? 'destructive' : 'default'
        }
        requireReason={actionModal !== 'approve' && actionModal !== 'restore-content'}
        loading={submitting}
        onConfirm={executeAction}
      />
    </div>
  );
}
