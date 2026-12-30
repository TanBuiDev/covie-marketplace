'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowPath, CheckCircleSolid, Clock } from '@medusajs/icons';
import { LifeBuoy, MessageSquare, Send } from 'lucide-react';
import { toast } from '@/lib/notifications';
import { clientApi, formatVnd } from '@/lib/covie-api';
import { useSeller } from '@/components/seller-core/seller-context';
import {
  MercurBadge,
  MercurContainer,
  MercurPageHeader,
  SingleColumnPage,
} from '@/components/seller-core/page-layouts';

interface SupportCaseSummary {
  id: string;
  caseCode: string;
  orderId: string;
  orderCode: string;
  orderStatus: string;
  orderSubtotalVnd: number;
  shippingFeeType?: string | null;
  shippingFeeVnd?: number | null;
  orderTotalVnd?: number | null;
  buyerName: string;
  policyGroupLabelVi: string;
  windowStatus: string;
  manualReviewRequired: boolean;
  subject: string;
  description: string;
  requestedRemedy: string;
  status: string;
  resolutionType?: string | null;
  resolutionSummary?: string | null;
  refundAgreedAmountVnd?: number | null;
  refundAgreedByName?: string | null;
  refundAgreedAt?: string | null;
  refundAgreedBasis?: string | null;
  refundConfirmedByName?: string | null;
  refundConfirmedAt?: string | null;
  refundConfirmedBasis?: string | null;
  updatedAt: string;
}

interface SupportCaseDetail {
  supportCase: SupportCaseSummary;
  messages: Array<{
    id: string;
    senderName: string;
    senderRole: string;
    body: string;
    createdAt: string;
  }>;
  events: Array<{
    id: string;
    actorName?: string | null;
    actorRole: string;
    summary: string;
    createdAt: string;
  }>;
}

const STATUS_VI: Record<string, string> = {
  OPEN: 'Mới mở',
  WAITING_SELLER: 'Chờ cửa hàng phản hồi',
  SELLER_RESPONDED: 'Cửa hàng đã phản hồi',
  IN_REVIEW: 'CSKH đang xem xét',
  RESOLVED: 'Đã chốt kết quả',
  CLOSED: 'Đã đóng',
};

export default function SellerSupportPage() {
  const { activeMerchant, scopeVersion } = useSeller();
  const merchantId = activeMerchant?.id;

  const [cases, setCases] = useState<SupportCaseSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<SupportCaseDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshTick, setRefreshTick] = useState(0);

  const [proposedRemedy, setProposedRemedy] = useState('DIRECT_REFUND');
  const [responseBody, setResponseBody] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!merchantId) return;
    let active = true;
    const controller = new AbortController();
    clientApi<SupportCaseSummary[]>(`/merchants/${merchantId}/support-cases`, {
      signal: controller.signal,
    }).then((res) => {
      if (!active) return;
      if (res.ok && Array.isArray(res.data)) {
        setCases(res.data);
        if (res.data.length > 0) {
          setSelectedId((prev) =>
            prev && res.data!.some((c) => c.id === prev) ? prev : res.data![0].id
          );
        } else {
          setSelectedId(null);
          setDetail(null);
        }
      }
      setLoading(false);
    });
    return () => {
      active = false;
      controller.abort();
    };
  }, [merchantId, scopeVersion, refreshTick]);

  useEffect(() => {
    if (!merchantId || !selectedId) return;
    let active = true;
    const controller = new AbortController();
    clientApi<SupportCaseDetail>(`/merchants/${merchantId}/support-cases/${selectedId}`, {
      signal: controller.signal,
    }).then((res) => {
      if (active && res.ok && res.data) setDetail(res.data);
    });
    return () => {
      active = false;
      controller.abort();
    };
  }, [merchantId, selectedId, refreshTick]);

  const handleRespond = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!merchantId || !selectedId || !responseBody.trim()) return;
    setSubmitting(true);
    const res = await clientApi<SupportCaseDetail>(
      `/merchants/${merchantId}/support-cases/${selectedId}/respond`,
      {
        method: 'POST',
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: { body: responseBody.trim(), proposedRemedy },
      }
    );
    setSubmitting(false);
    if (!res.ok || !res.data) {
      toast.error(res.error || 'Không thể gửi phản hồi cửa hàng.');
      return;
    }
    toast.success('Đã gửi phản hồi cửa hàng vào hồ sơ khiếu nại.');
    setDetail(res.data);
    setResponseBody('');
    setRefreshTick((t) => t + 1);
  };

  if (!merchantId) return null;

  return (
    <SingleColumnPage>
      <MercurPageHeader
        title="Khiếu nại đơn hàng (POL-03)"
        subtitle="Tiếp nhận và phản hồi trực tiếp các yêu cầu đổi hàng, làm lại dịch vụ hoặc hoàn tiền trực tiếp từ khách mua. Ghi chú nội bộ của CSKH được cách ly hoàn toàn."
        actions={
          <div className="flex items-center gap-2">
            <Link
              href="/policies/returns"
              target="_blank"
              className="inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-md border px-3 text-[12px] font-medium"
              style={{
                borderColor: 'var(--ms-border-base)',
                backgroundColor: 'var(--ms-bg-base)',
                color: 'var(--ms-fg-base)',
              }}
            >
              Chính sách 2h/7d/48h/24h
            </Link>
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                setRefreshTick((t) => t + 1);
              }}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-3 text-[12px] font-medium"
              style={{
                borderColor: 'var(--ms-border-base)',
                backgroundColor: 'var(--ms-bg-base)',
                color: 'var(--ms-fg-base)',
              }}
            >
              <ArrowPath className="h-3.5 w-3.5" /> Làm mới
            </button>
          </div>
        }
      />

      {loading ? (
        <MercurContainer className="p-6 text-[13px]" style={{ color: 'var(--ms-fg-subtle)' }}>
          Đang tải danh sách khiếu nại đơn hàng...
        </MercurContainer>
      ) : (
        <div className="grid gap-4 lg:grid-cols-12" data-testid="seller-support-page">
          <div className="space-y-2.5 lg:col-span-5">
            {cases.length === 0 ? (
              <MercurContainer className="p-8 text-center text-[13px]">
                <LifeBuoy
                  className="mx-auto mb-2 h-8 w-8"
                  style={{ color: 'var(--ms-brand)' }}
                />
                <p style={{ color: 'var(--ms-fg-base)' }}>
                  Cửa hàng hiện không có khiếu nại đơn hàng nào.
                </p>
              </MercurContainer>
            ) : (
              cases.map((c) => {
                const isSelected = selectedId === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedId(c.id)}
                    data-testid={`seller-case-item-${c.caseCode}`}
                    className="ms-surface w-full p-4 text-left transition-colors"
                    style={{
                      outline: isSelected ? '2px solid var(--ms-brand)' : undefined,
                      backgroundColor: isSelected ? 'var(--ms-brand-subtle)' : 'var(--ms-bg-base)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="font-mono text-[12px] font-semibold"
                        style={{ color: 'var(--ms-brand)' }}
                      >
                        {c.caseCode}
                      </span>
                      <MercurBadge tone={c.status === 'RESOLVED' ? 'green' : 'orange'}>
                        {STATUS_VI[c.status] || c.status}
                      </MercurBadge>
                    </div>
                    <p
                      className="mt-1.5 text-[13px] font-semibold"
                      style={{ color: 'var(--ms-fg-base)' }}
                    >
                      {c.subject}
                    </p>
                    <p className="mt-1 text-[12px]" style={{ color: 'var(--ms-fg-subtle)' }}>
                      Đơn: {c.orderCode} · Khách: {c.buyerName}
                    </p>
                    <p className="mt-0.5 text-[11px]" style={{ color: 'var(--ms-fg-muted)' }}>
                      {c.policyGroupLabelVi}
                    </p>
                  </button>
                );
              })
            )}
          </div>

          <div className="lg:col-span-7">
            {detail ? (
              <MercurContainer className="p-5 space-y-4">
                <div
                  data-testid="seller-case-detail"
                  className="space-y-4"
                >
                  <div
                    className="flex flex-wrap items-start justify-between gap-2 border-b pb-3"
                    style={{ borderColor: 'var(--ms-border-base)' }}
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="font-mono text-[12px] font-semibold"
                          style={{ color: 'var(--ms-brand)' }}
                        >
                          {detail.supportCase.caseCode}
                        </span>
                        <Link
                          href={`/seller/orders/${detail.supportCase.orderId}`}
                          className="text-[12px] font-medium hover:underline"
                          style={{ color: 'var(--ms-fg-subtle)' }}
                        >
                          Đơn {detail.supportCase.orderCode} →
                        </Link>
                      </div>
                      <h2
                        className="mt-1 text-[16px] font-semibold"
                        style={{ color: 'var(--ms-fg-base)' }}
                      >
                        {detail.supportCase.subject}
                      </h2>
                      <p className="text-[12px]" style={{ color: 'var(--ms-fg-subtle)' }}>
                        Nhóm chính sách: {detail.supportCase.policyGroupLabelVi} · Tiền hàng:{' '}
                        {formatVnd(detail.supportCase.orderSubtotalVnd)}
                        {detail.supportCase.shippingFeeType === 'NEGOTIATED' &&
                          ' · Phí giao hàng đang thỏa thuận'}
                      </p>
                    </div>
                    <MercurBadge tone={detail.supportCase.status === 'RESOLVED' ? 'green' : 'orange'}>
                      {STATUS_VI[detail.supportCase.status] || detail.supportCase.status}
                    </MercurBadge>
                  </div>

                  {detail.supportCase.manualReviewRequired && (
                    <div
                      className="rounded-lg border p-3 text-[12px]"
                      style={{
                        borderColor: 'var(--ms-tag-orange-border)',
                        backgroundColor: 'var(--ms-tag-orange-bg)',
                        color: 'var(--ms-tag-orange-text)',
                      }}
                    >
                      Đơn thiếu mốc thời gian nhận hàng/thực hiện dịch vụ — hồ sơ đang được CSKH xem xét thủ công.
                    </div>
                  )}

                  <div className="space-y-2">
                    <h3
                      className="flex items-center gap-1.5 text-[13px] font-semibold"
                      style={{ color: 'var(--ms-fg-base)' }}
                    >
                      <MessageSquare className="h-4 w-4" style={{ color: 'var(--ms-brand)' }} />
                      Trao đổi chung ({detail.messages.length})
                    </h3>
                    {detail.messages.map((m) => (
                      <div
                        key={m.id}
                        className="rounded-lg border p-3 text-[13px]"
                        style={{
                          borderColor: 'var(--ms-border-base)',
                          backgroundColor: 'var(--ms-bg-subtle)',
                        }}
                      >
                        <div
                          className="flex justify-between text-[11px]"
                          style={{ color: 'var(--ms-fg-muted)' }}
                        >
                          <span className="font-semibold" style={{ color: 'var(--ms-fg-base)' }}>
                            {m.senderName} ({m.senderRole})
                          </span>
                          <span>{new Date(m.createdAt).toLocaleString('vi-VN')}</span>
                        </div>
                        <p className="mt-1" style={{ color: 'var(--ms-fg-base)' }}>
                          {m.body}
                        </p>
                      </div>
                    ))}
                  </div>

                  {detail.supportCase.status !== 'RESOLVED' &&
                  detail.supportCase.status !== 'CLOSED' ? (
                    <form
                      onSubmit={handleRespond}
                      data-testid="seller-respond-form"
                      className="space-y-3 border-t pt-4 text-[13px]"
                      style={{ borderColor: 'var(--ms-border-base)' }}
                    >
                      <div>
                        <label
                          htmlFor="seller-remedy"
                          className="mb-1 block text-[12px] font-medium"
                          style={{ color: 'var(--ms-fg-base)' }}
                        >
                          Đề xuất xử lý từ cửa hàng (POL-03)
                        </label>
                        <select
                          id="seller-remedy"
                          value={proposedRemedy}
                          onChange={(e) => setProposedRemedy(e.target.value)}
                          className="h-9 w-full rounded-md border px-3 text-[13px]"
                          style={{
                            borderColor: 'var(--ms-border-base)',
                            backgroundColor: 'var(--ms-bg-field)',
                            color: 'var(--ms-fg-base)',
                          }}
                        >
                          <option value="DIRECT_REFUND">Đồng ý hoàn tiền trực tiếp cho khách</option>
                          <option value="EXCHANGE">Đổi hàng mới trực tiếp</option>
                          <option value="REDO_SERVICE">Làm lại dịch vụ</option>
                          <option value="SUPPORT_REVIEW">Cung cấp giải trình để CSKH đối chiếu</option>
                        </select>
                      </div>
                      <div>
                        <label
                          htmlFor="seller-body"
                          className="mb-1 block text-[12px] font-medium"
                          style={{ color: 'var(--ms-fg-base)' }}
                        >
                          Nội dung phản hồi cửa hàng
                        </label>
                        <textarea
                          id="seller-body"
                          rows={3}
                          value={responseBody}
                          onChange={(e) => setResponseBody(e.target.value)}
                          placeholder="Ghi rõ phương án đổi hàng, làm lại dịch vụ hoặc thông tin hoàn trực tiếp..."
                          required
                          className="w-full rounded-md border p-2.5 text-[13px]"
                          style={{
                            borderColor: 'var(--ms-border-base)',
                            backgroundColor: 'var(--ms-bg-field)',
                            color: 'var(--ms-fg-base)',
                          }}
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={submitting}
                        data-testid="seller-submit-response-btn"
                        className="inline-flex h-9 items-center gap-1.5 rounded-md px-4 text-[13px] font-medium text-white disabled:opacity-50"
                        style={{ backgroundColor: 'var(--ms-brand)' }}
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>{submitting ? 'Đang gửi...' : 'Gửi phản hồi cửa hàng'}</span>
                      </button>
                    </form>
                  ) : (
                    <div
                      data-testid="seller-case-resolution"
                      className="space-y-2 rounded-lg border p-3.5 text-[13px]"
                      style={{
                        borderColor: 'var(--ms-tag-green-border)',
                        backgroundColor: 'var(--ms-tag-green-bg)',
                        color: 'var(--ms-tag-green-text)',
                      }}
                    >
                      <p className="flex items-center gap-1.5 font-semibold">
                        <CheckCircleSolid className="h-4 w-4" /> Hồ sơ đã chốt kết quả:{' '}
                        {detail.supportCase.resolutionType}
                      </p>
                      {detail.supportCase.resolutionSummary && (
                        <p style={{ color: 'var(--ms-fg-base)' }}>
                          {detail.supportCase.resolutionSummary}
                        </p>
                      )}
                      {(detail.supportCase.refundAgreedAt ||
                        detail.supportCase.refundConfirmedAt) && (
                        <div className="grid gap-2 pt-1 text-[12px] sm:grid-cols-2">
                          {detail.supportCase.refundAgreedAt && (
                            <div
                              className="rounded-md border p-2"
                              style={{
                                borderColor: 'var(--ms-tag-green-border)',
                                backgroundColor: 'var(--ms-bg-base)',
                              }}
                            >
                              <p className="font-semibold" style={{ color: 'var(--ms-brand)' }}>
                                Đã đồng ý hoàn:{' '}
                                {formatVnd(detail.supportCase.refundAgreedAmountVnd ?? 0)}
                              </p>
                              {detail.supportCase.refundAgreedBasis && (
                                <p style={{ color: 'var(--ms-fg-subtle)' }}>
                                  Căn cứ: {detail.supportCase.refundAgreedBasis}
                                </p>
                              )}
                            </div>
                          )}
                          {detail.supportCase.refundConfirmedAt && (
                            <div
                              className="rounded-md border p-2"
                              style={{
                                borderColor: 'var(--ms-tag-green-border)',
                                backgroundColor: 'var(--ms-bg-base)',
                              }}
                            >
                              <p className="font-semibold" style={{ color: 'var(--ms-brand)' }}>
                                Đã xác nhận hoàn trực tiếp
                              </p>
                              {detail.supportCase.refundConfirmedBasis && (
                                <p style={{ color: 'var(--ms-fg-subtle)' }}>
                                  Căn cứ: {detail.supportCase.refundConfirmedBasis}
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="border-t pt-3" style={{ borderColor: 'var(--ms-border-base)' }}>
                    <h3
                      className="mb-2 flex items-center gap-1.5 text-[12px] font-semibold"
                      style={{ color: 'var(--ms-fg-base)' }}
                    >
                      <Clock className="h-3.5 w-3.5" style={{ color: 'var(--ms-brand)' }} /> Lịch sử hồ sơ (
                      {detail.events.length})
                    </h3>
                    <ol
                      className="space-y-1.5 border-l-2 pl-3 text-[12px]"
                      style={{
                        borderColor: 'var(--ms-brand)',
                        color: 'var(--ms-fg-subtle)',
                      }}
                    >
                      {detail.events.map((ev) => (
                        <li key={ev.id}>
                          <span className="font-medium" style={{ color: 'var(--ms-fg-base)' }}>
                            {ev.summary}
                          </span>{' '}
                          · {new Date(ev.createdAt).toLocaleString('vi-VN')}
                        </li>
                      ))}
                    </ol>
                  </div>
                </div>
              </MercurContainer>
            ) : (
              <MercurContainer className="p-6 text-[13px]" style={{ color: 'var(--ms-fg-subtle)' }}>
                Chọn một hồ sơ bên trái để xem chi tiết và phản hồi.
              </MercurContainer>
            )}
          </div>
        </div>
      )}
    </SingleColumnPage>
  );
}
