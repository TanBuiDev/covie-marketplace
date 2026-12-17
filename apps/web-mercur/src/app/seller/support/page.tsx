'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Clock, LifeBuoy, MessageSquare, Send } from 'lucide-react';
import { toast } from 'sonner';
import { clientApi, formatVnd } from '@/lib/covie-api';
import { SellerWorkspaceFrame } from '@/components/workspace/SellerWorkspaceFrame';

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

function SellerSupportInner({ merchantId }: { merchantId: string }) {
  const [cases, setCases] = useState<SupportCaseSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<SupportCaseDetail | null>(null);
  const [loading, setLoading] = useState(true);

  const [proposedRemedy, setProposedRemedy] = useState('DIRECT_REFUND');
  const [responseBody, setResponseBody] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadList = useCallback(async () => {
    const res = await clientApi<SupportCaseSummary[]>(`/merchants/${merchantId}/support-cases`);
    if (res.ok && Array.isArray(res.data)) {
      setCases(res.data);
      if (!selectedId && res.data.length > 0) {
        setSelectedId(res.data[0].id);
      }
    }
    setLoading(false);
  }, [merchantId, selectedId]);

  const loadDetail = useCallback(
    async (caseId: string) => {
      const res = await clientApi<SupportCaseDetail>(
        `/merchants/${merchantId}/support-cases/${caseId}`
      );
      if (res.ok && res.data) {
        setDetail(res.data);
      }
    },
    [merchantId]
  );

  useEffect(() => {
    let active = true;
    clientApi<SupportCaseSummary[]>(`/merchants/${merchantId}/support-cases`).then((res) => {
      if (!active) return;
      if (res.ok && Array.isArray(res.data)) {
        setCases(res.data);
        if (res.data.length > 0) {
          setSelectedId((prev) => prev || res.data![0].id);
        }
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [merchantId]);

  useEffect(() => {
    if (!selectedId) return;
    let active = true;
    clientApi<SupportCaseDetail>(`/merchants/${merchantId}/support-cases/${selectedId}`).then(
      (res) => {
        if (active && res.ok && res.data) setDetail(res.data);
      }
    );
    return () => {
      active = false;
    };
  }, [merchantId, selectedId]);

  const handleRespond = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !responseBody.trim()) return;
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
    await loadList();
    await loadDetail(selectedId);
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-[#DEDAD1] bg-white p-6 text-[14px] text-[#555C54]">
        Đang tải danh sách khiếu nại đơn hàng...
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12" data-testid="seller-support-page">
      <div className="space-y-3 lg:col-span-5">
        {cases.length === 0 ? (
          <div className="rounded-2xl border border-[#DEDAD1] bg-white p-6 text-center text-[14px] text-[#555C54]">
            <LifeBuoy className="mx-auto mb-2 h-8 w-8 text-[#047857]" />
            Cửa hàng hiện không có khiếu nại đơn hàng nào.
          </div>
        ) : (
          cases.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setSelectedId(c.id)}
              data-testid={`seller-case-item-${c.caseCode}`}
              className={`w-full rounded-2xl border p-4 text-left transition ${
                selectedId === c.id
                  ? 'border-[#047857] bg-[#E6F3EB]/40'
                  : 'border-[#DEDAD1] bg-white hover:bg-[#FAF8F4]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[12px] font-bold text-[#047857]">{c.caseCode}</span>
                <span className="rounded-full bg-[#FAF8F4] px-2.5 py-0.5 text-[11px] font-semibold text-[#252824]">
                  {STATUS_VI[c.status] || c.status}
                </span>
              </div>
              <p className="mt-1.5 text-[14px] font-bold text-[#252824]">{c.subject}</p>
              <p className="mt-1 text-[12px] text-[#555C54]">
                Đơn: {c.orderCode} · Khách: {c.buyerName}
              </p>
              <p className="mt-0.5 text-[12px] text-[#555C54]">{c.policyGroupLabelVi}</p>
            </button>
          ))
        )}
      </div>

      <div className="lg:col-span-7">
        {detail ? (
          <div
            data-testid="seller-case-detail"
            className="space-y-4 rounded-2xl border border-[#DEDAD1] bg-white p-6"
          >
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#DEDAD1] pb-3">
              <div>
                <p className="font-mono text-[12px] font-semibold text-[#047857]">
                  {detail.supportCase.caseCode} · Đơn {detail.supportCase.orderCode}
                </p>
                <h2 className="text-[18px] font-bold text-[#252824]">
                  {detail.supportCase.subject}
                </h2>
                <p className="text-[12px] text-[#555C54]">
                  Nhóm chính sách: {detail.supportCase.policyGroupLabelVi} · Tiền hàng:{' '}
                  {formatVnd(detail.supportCase.orderSubtotalVnd)}
                  {detail.supportCase.shippingFeeType === 'NEGOTIATED' &&
                    ' · Phí giao hàng đang thỏa thuận'}
                </p>
              </div>
              <span className="rounded-full bg-[#E6F3EB] px-3 py-1 text-[12px] font-semibold text-[#047857]">
                {STATUS_VI[detail.supportCase.status] || detail.supportCase.status}
              </span>
            </div>

            {detail.supportCase.manualReviewRequired && (
              <div className="rounded-xl border border-[#E5C890] bg-[#FEF8EC] p-3 text-[12px] text-[#704800]">
                Đơn thiếu mốc thời gian nhận hàng/thực hiện dịch vụ — hồ sơ đang được CSKH xem xét thủ công.
              </div>
            )}

            <div className="space-y-2">
              <h3 className="flex items-center gap-1.5 text-[14px] font-bold text-[#252824]">
                <MessageSquare className="h-4 w-4 text-[#047857]" />
                Trao đổi chung ({detail.messages.length})
              </h3>
              {detail.messages.map((m) => (
                <div
                  key={m.id}
                  className="rounded-xl border border-[#DEDAD1] bg-[#FAF8F4] p-3 text-[13px]"
                >
                  <div className="flex justify-between text-[12px] text-[#555C54]">
                    <span className="font-semibold text-[#252824]">
                      {m.senderName} ({m.senderRole})
                    </span>
                    <span>{new Date(m.createdAt).toLocaleString('vi-VN')}</span>
                  </div>
                  <p className="mt-1 text-[#252824]">{m.body}</p>
                </div>
              ))}
            </div>

            {detail.supportCase.status !== 'RESOLVED' && detail.supportCase.status !== 'CLOSED' ? (
              <form
                onSubmit={handleRespond}
                data-testid="seller-respond-form"
                className="space-y-3 border-t border-[#DEDAD1] pt-4 text-[13px]"
              >
                <div>
                  <label htmlFor="seller-remedy" className="mb-1 block font-semibold text-[#252824]">
                    Đề xuất xử lý từ cửa hàng (POL-03)
                  </label>
                  <select
                    id="seller-remedy"
                    value={proposedRemedy}
                    onChange={(e) => setProposedRemedy(e.target.value)}
                    className="h-10 w-full rounded-xl border border-[#797F75] bg-white px-3 text-[#252824]"
                  >
                    <option value="DIRECT_REFUND">Đồng ý hoàn tiền trực tiếp cho khách</option>
                    <option value="EXCHANGE">Đổi hàng mới trực tiếp</option>
                    <option value="REDO_SERVICE">Làm lại dịch vụ</option>
                    <option value="SUPPORT_REVIEW">Cung cấp giải trình để CSKH đối chiếu</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="seller-body" className="mb-1 block font-semibold text-[#252824]">
                    Nội dung phản hồi cửa hàng
                  </label>
                  <textarea
                    id="seller-body"
                    rows={3}
                    value={responseBody}
                    onChange={(e) => setResponseBody(e.target.value)}
                    placeholder="Ghi rõ phương án đổi hàng, làm lại dịch vụ hoặc thông tin hoàn trực tiếp..."
                    required
                    className="w-full rounded-xl border border-[#797F75] p-3 text-[#252824]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  data-testid="seller-submit-response-btn"
                  className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#047857] px-5 font-semibold text-white hover:bg-[#065F46] disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                  <span>{submitting ? 'Đang gửi...' : 'Gửi phản hồi cửa hàng'}</span>
                </button>
              </form>
            ) : (
              <div
                data-testid="seller-case-resolution"
                className="space-y-2 rounded-xl border border-[#86C9A5] bg-[#E6F3EB]/60 p-3 text-[13px] text-[#047857]"
              >
                <p className="flex items-center gap-1.5 font-bold">
                  <CheckCircle2 className="h-4 w-4" /> Hồ sơ đã chốt kết quả: {detail.supportCase.resolutionType}
                </p>
                {detail.supportCase.resolutionSummary && (
                  <p className="text-[#252824]">{detail.supportCase.resolutionSummary}</p>
                )}
                {(detail.supportCase.refundAgreedAt || detail.supportCase.refundConfirmedAt) && (
                  <div className="grid gap-2 pt-1 text-[12px] text-[#252824] sm:grid-cols-2">
                    {detail.supportCase.refundAgreedAt && (
                      <div className="rounded-lg border border-[#86C9A5]/70 bg-white/80 p-2">
                        <p className="font-semibold text-[#047857]">
                          Đã đồng ý hoàn: {formatVnd(detail.supportCase.refundAgreedAmountVnd ?? 0)}
                        </p>
                        {detail.supportCase.refundAgreedBasis && (
                          <p className="text-[#555C54]">Căn cứ: {detail.supportCase.refundAgreedBasis}</p>
                        )}
                      </div>
                    )}
                    {detail.supportCase.refundConfirmedAt && (
                      <div className="rounded-lg border border-[#86C9A5]/70 bg-white/80 p-2">
                        <p className="font-semibold text-[#047857]">Đã xác nhận hoàn trực tiếp</p>
                        {detail.supportCase.refundConfirmedBasis && (
                          <p className="text-[#555C54]">Căn cứ: {detail.supportCase.refundConfirmedBasis}</p>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="border-t border-[#DEDAD1] pt-3">
              <h3 className="mb-2 flex items-center gap-1.5 text-[13px] font-bold text-[#252824]">
                <Clock className="h-4 w-4 text-[#047857]" /> Lịch sử hồ sơ ({detail.events.length})
              </h3>
              <ol className="space-y-1.5 border-l-2 border-[#86C9A5] pl-3 text-[12px] text-[#555C54]">
                {detail.events.map((ev) => (
                  <li key={ev.id}>
                    <span className="font-medium text-[#252824]">{ev.summary}</span> ·{' '}
                    {new Date(ev.createdAt).toLocaleString('vi-VN')}
                  </li>
                ))}
              </ol>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-[#DEDAD1] bg-white p-6 text-[14px] text-[#555C54]">
            Chọn một hồ sơ bên trái để xem chi tiết và phản hồi.
          </div>
        )}
      </div>
    </div>
  );
}

export default function SellerSupportPage() {
  return (
    <SellerWorkspaceFrame
      title="Khiếu nại đơn hàng (POL-03)"
      subtitle="Tiếp nhận và phản hồi trực tiếp các yêu cầu đổi hàng, làm lại dịch vụ hoặc hoàn tiền trực tiếp từ khách mua."
    >
      {(merchant) => <SellerSupportInner merchantId={merchant.id} />}
    </SellerWorkspaceFrame>
  );
}
