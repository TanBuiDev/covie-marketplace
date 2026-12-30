'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  MessageSquare,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { toast } from '@/lib/notifications';
import { clientApi, formatVnd } from '@/lib/covie-api';

interface ComplaintEligibility {
  orderId: string;
  orderCode: string;
  policyGroup: string;
  policyGroupLabelVi: string;
  policyWindowHours: number;
  policyConditionVi: string;
  policyAnchorType?: string | null;
  policyAnchorAt?: string | null;
  policyDeadlineAt?: string | null;
  windowStatus: 'WITHIN_WINDOW' | 'MISSING_TIMESTAMP' | 'OUTSIDE_WINDOW';
  eligible: boolean;
  manualReviewRequired: boolean;
  reasonVi: string;
  activeCaseId?: string | null;
}

interface SupportCaseSummary {
  id: string;
  caseCode: string;
  orderId: string;
  orderCode: string;
  policyGroup: string;
  policyGroupLabelVi: string;
  policyWindowHours: number;
  policyAnchorAt?: string | null;
  policyDeadlineAt?: string | null;
  windowStatus: string;
  manualReviewRequired: boolean;
  category: string;
  subject: string;
  description: string;
  requestedRemedy: string;
  status: string;
  resolutionType?: string | null;
  resolutionSummary?: string | null;
  resolvedByName?: string | null;
  resolvedAt?: string | null;
  refundAgreedAmountVnd?: number | null;
  refundAgreedByName?: string | null;
  refundAgreedAt?: string | null;
  refundAgreedBasis?: string | null;
  refundConfirmedByName?: string | null;
  refundConfirmedAt?: string | null;
  refundConfirmedBasis?: string | null;
  createdAt: string;
  updatedAt: string;
}

interface SupportCaseDetail {
  supportCase: SupportCaseSummary;
  messages: Array<{
    id: string;
    senderName: string;
    senderRole: string;
    visibility: string;
    body: string;
    createdAt: string;
  }>;
  events: Array<{
    id: string;
    eventType: string;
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

const RESOLUTION_VI: Record<string, string> = {
  EXCHANGE: 'Đổi hàng trực tiếp',
  REDO_SERVICE: 'Làm lại dịch vụ',
  DIRECT_REFUND: 'Hoàn tiền trực tiếp bởi cửa hàng',
  REJECTED: 'Từ chối khiếu nại',
  CLOSED_NO_ACTION: 'Đóng hồ sơ',
};

const ROLE_VI: Record<string, string> = {
  BUYER: 'Người mua',
  SELLER: 'Cửa hàng',
  SUPPORT: 'CSKH CoVie',
  SYSTEM: 'Hệ thống',
};

export function OrderComplaintSection({ orderId }: { orderId: string }) {
  const [eligibility, setEligibility] = useState<ComplaintEligibility | null>(null);
  const [caseDetail, setCaseDetail] = useState<SupportCaseDetail | null>(null);
  const [loading, setLoading] = useState(true);

  // Open form
  const [category, setCategory] = useState('QUALITY_DEFECT');
  const [requestedRemedy, setRequestedRemedy] = useState('DIRECT_REFUND');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [evidenceNotes, setEvidenceNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Reply form
  const [replyBody, setReplyBody] = useState('');
  const [replying, setReplying] = useState(false);

  const loadAll = useCallback(async () => {
    const [eligRes, listRes] = await Promise.all([
      clientApi<ComplaintEligibility>(`/me/orders/${encodeURIComponent(orderId)}/complaint-eligibility`),
      clientApi<SupportCaseSummary[]>('/me/support-cases'),
    ]);
    if (eligRes.ok && eligRes.data) {
      setEligibility(eligRes.data);
    }
    const existingForOrder =
      listRes.ok && Array.isArray(listRes.data)
        ? listRes.data.find((c) => c.orderId === orderId)
        : undefined;
    const targetCaseId = eligRes.data?.activeCaseId || existingForOrder?.id;
    if (targetCaseId) {
      const detRes = await clientApi<SupportCaseDetail>(`/me/support-cases/${targetCaseId}`);
      if (detRes.ok && detRes.data) {
        setCaseDetail(detRes.data);
      }
    } else {
      setCaseDetail(null);
    }
    setLoading(false);
  }, [orderId]);

  useEffect(() => {
    let active = true;
    Promise.all([
      clientApi<ComplaintEligibility>(`/me/orders/${encodeURIComponent(orderId)}/complaint-eligibility`),
      clientApi<SupportCaseSummary[]>('/me/support-cases'),
    ]).then(async ([eligRes, listRes]) => {
      if (!active) return;
      if (eligRes.ok && eligRes.data) setEligibility(eligRes.data);
      const existing =
        listRes.ok && Array.isArray(listRes.data)
          ? listRes.data.find((c) => c.orderId === orderId)
          : undefined;
      const targetId = eligRes.data?.activeCaseId || existing?.id;
      if (targetId) {
        const detRes = await clientApi<SupportCaseDetail>(`/me/support-cases/${targetId}`);
        if (active && detRes.ok && detRes.data) setCaseDetail(detRes.data);
      }
      if (active) setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [orderId]);

  const handleOpenComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !description.trim()) {
      toast.error('Vui lòng nhập tiêu đề và mô tả sự cố.');
      return;
    }
    setSubmitting(true);
    const res = await clientApi<SupportCaseDetail>('/me/support-cases', {
      method: 'POST',
      headers: { 'Idempotency-Key': crypto.randomUUID() },
      body: {
        orderId,
        category,
        requestedRemedy,
        subject: subject.trim(),
        description: description.trim(),
        evidenceNotes: evidenceNotes.trim() || undefined,
      },
    });
    setSubmitting(false);
    if (!res.ok || !res.data) {
      toast.error(res.error || 'Không thể gửi yêu cầu khiếu nại.');
      return;
    }
    toast.success(`Đã mở hồ sơ khiếu nại ${res.data.supportCase.caseCode}`);
    setCaseDetail(res.data);
    setSubject('');
    setDescription('');
    setEvidenceNotes('');
    await loadAll();
  };

  const handleBuyerReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!caseDetail || !replyBody.trim()) return;
    setReplying(true);
    const res = await clientApi<SupportCaseDetail>(
      `/me/support-cases/${caseDetail.supportCase.id}/messages`,
      {
        method: 'POST',
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: { body: replyBody.trim() },
      }
    );
    setReplying(false);
    if (!res.ok || !res.data) {
      toast.error(res.error || 'Không thể gửi phản hồi.');
      return;
    }
    setCaseDetail(res.data);
    setReplyBody('');
    toast.success('Đã gửi phản hồi vào hồ sơ khiếu nại.');
  };

  if (loading) {
    return (
      <section className="rounded-[22px] border border-[#DEDAD1] bg-white p-6 text-[13px] text-[#555C54]">
        Đang kiểm tra điều kiện hỗ trợ &amp; khiếu nại đơn hàng...
      </section>
    );
  }

  // Non-buyer viewers (e.g., Seller/Admin opening /orders/[id]) won't have buyer eligibility
  if (!eligibility && !caseDetail) {
    return null;
  }

  const sc = caseDetail?.supportCase;

  return (
    <section
      data-testid="buyer-order-complaint-section"
      className="rounded-[22px] border border-[#DEDAD1] bg-white p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DEDAD1] pb-3">
        <h2 className="flex items-center gap-2 text-[16px] font-bold text-[#252824]">
          <ShieldCheck className="h-4 w-4 text-[#047857]" aria-hidden="true" />
          <span>Hỗ trợ &amp; Khiếu nại đơn hàng (POL-03)</span>
        </h2>
        {sc && (
          <span
            data-testid="buyer-complaint-status"
            className="inline-flex items-center rounded-full bg-[#E6F3EB] px-3 py-1 text-[12px] font-semibold text-[#047857]"
          >
            {sc.caseCode} · {STATUS_VI[sc.status] || sc.status}
          </span>
        )}
      </div>

      {eligibility && (
        <div className="mt-4 rounded-xl border border-[#DEDAD1] bg-[#FAF8F4] p-3.5 text-[13px] text-[#555C54]">
          <p className="font-semibold text-[#252824]">
            Nhóm chính sách: {eligibility.policyGroupLabelVi}
          </p>
          <p className="mt-1">{eligibility.policyConditionVi}</p>
          {eligibility.manualReviewRequired && (
            <p
              data-testid="buyer-missing-timestamp-notice"
              className="mt-2 flex items-start gap-1.5 font-medium text-[#704800]"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{eligibility.reasonVi}</span>
            </p>
          )}
          {!eligibility.eligible && (
            <p className="mt-2 font-medium text-[#942F28]">{eligibility.reasonVi}</p>
          )}
        </div>
      )}

      {sc ? (
        <div className="mt-4 space-y-4" data-testid="buyer-complaint-detail">
          <div className="rounded-xl border border-[#DEDAD1] p-4 text-[13px]">
            <p className="font-bold text-[#252824]">{sc.subject}</p>
            <p className="mt-1 text-[#555C54]">{sc.description}</p>
            {sc.resolutionType && (
              <div
                data-testid="buyer-complaint-resolution"
                className="mt-3 rounded-lg border border-[#86C9A5] bg-[#E6F3EB]/60 p-3"
              >
                <p className="flex items-center gap-1.5 font-bold text-[#047857]">
                  <CheckCircle2 className="h-4 w-4" />
                  Kết quả xử lý CSKH: {RESOLUTION_VI[sc.resolutionType] || sc.resolutionType}
                </p>
                {sc.resolutionSummary && (
                  <p className="mt-1 text-[#252824]">{sc.resolutionSummary}</p>
                )}
              </div>
            )}

            {(sc.refundAgreedAt || sc.refundConfirmedAt) && (
              <div
                data-testid="buyer-complaint-refund-facts"
                className="mt-3 grid gap-2 sm:grid-cols-2"
              >
                <div className="rounded-lg border border-[#DEDAD1] bg-[#FAF8F4] p-3">
                  <p className="text-[12px] font-bold text-[#252824]">
                    Mốc 1: Đã đồng ý hoàn trực tiếp
                  </p>
                  <p className="mt-1 font-semibold text-[#047857]">
                    {sc.refundAgreedAmountVnd != null ? formatVnd(sc.refundAgreedAmountVnd) : '—'}
                  </p>
                  <p className="text-[12px] text-[#555C54]">
                    Người ghi nhận: {sc.refundAgreedByName || 'CSKH'} ·{' '}
                    {sc.refundAgreedAt ? new Date(sc.refundAgreedAt).toLocaleString('vi-VN') : '—'}
                  </p>
                  {sc.refundAgreedBasis && (
                    <p className="mt-1 text-[12px] text-[#252824]">Căn cứ: {sc.refundAgreedBasis}</p>
                  )}
                </div>
                <div className="rounded-lg border border-[#DEDAD1] bg-[#FAF8F4] p-3">
                  <p className="text-[12px] font-bold text-[#252824]">
                    Mốc 2: Đã xác nhận hoàn tiền
                  </p>
                  <p className="mt-1 font-semibold text-[#047857]">
                    {sc.refundConfirmedAt ? 'Đã xác nhận hoàn trực tiếp' : 'Chưa xác nhận hoàn'}
                  </p>
                  {sc.refundConfirmedAt && (
                    <>
                      <p className="text-[12px] text-[#555C54]">
                        Người xác nhận: {sc.refundConfirmedByName || 'CSKH'} ·{' '}
                        {new Date(sc.refundConfirmedAt).toLocaleString('vi-VN')}
                      </p>
                      {sc.refundConfirmedBasis && (
                        <p className="mt-1 text-[12px] text-[#252824]">
                          Căn cứ: {sc.refundConfirmedBasis}
                        </p>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Shared Conversation */}
          <div>
            <h3 className="mb-2 flex items-center gap-1.5 text-[14px] font-bold text-[#252824]">
              <MessageSquare className="h-4 w-4 text-[#047857]" />
              Trao đổi chung ({caseDetail.messages.length})
            </h3>
            <div className="space-y-2" data-testid="buyer-complaint-messages">
              {caseDetail.messages.map((m) => (
                <div
                  key={m.id}
                  className="rounded-xl border border-[#DEDAD1] bg-[#FAF8F4] p-3 text-[13px]"
                >
                  <div className="flex items-center justify-between gap-2 text-[12px]">
                    <span className="font-semibold text-[#252824]">
                      {m.senderName} ({ROLE_VI[m.senderRole] || m.senderRole})
                    </span>
                    <span className="text-[#555C54]">
                      {new Date(m.createdAt).toLocaleString('vi-VN')}
                    </span>
                  </div>
                  <p className="mt-1 text-[#252824]">{m.body}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Shared Timeline */}
          <div>
            <h3 className="mb-2 flex items-center gap-1.5 text-[14px] font-bold text-[#252824]">
              <Clock className="h-4 w-4 text-[#047857]" />
              Lịch sử xử lý hồ sơ ({caseDetail.events.length})
            </h3>
            <ol
              data-testid="buyer-complaint-events"
              className="space-y-2 border-l-2 border-[#86C9A5] pl-3.5 text-[12px]"
            >
              {caseDetail.events.map((ev) => (
                <li key={ev.id}>
                  <p className="font-semibold text-[#252824]">{ev.summary}</p>
                  <p className="text-[#555C54]">
                    {ev.actorName || ROLE_VI[ev.actorRole] || ev.actorRole} ·{' '}
                    {new Date(ev.createdAt).toLocaleString('vi-VN')}
                  </p>
                </li>
              ))}
            </ol>
          </div>

          {sc.status !== 'CLOSED' && (
            <form onSubmit={handleBuyerReply} className="space-y-2 pt-2">
              <textarea
                rows={2}
                value={replyBody}
                onChange={(e) => setReplyBody(e.target.value)}
                placeholder="Gửi thêm thông tin hoặc xác nhận đã nhận tiền hoàn trực tiếp..."
                className="w-full rounded-xl border border-[#797F75] p-3 text-[13px] text-[#252824] focus:border-[#047857] focus:outline-none"
              />
              <button
                type="submit"
                disabled={replying || !replyBody.trim()}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#047857] px-4 text-[13px] font-semibold text-white hover:bg-[#065F46] disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{replying ? 'Đang gửi...' : 'Gửi phản hồi'}</span>
              </button>
            </form>
          )}
        </div>
      ) : eligibility?.eligible ? (
        <form
          onSubmit={handleOpenComplaint}
          data-testid="buyer-open-complaint-form"
          className="mt-4 space-y-3 text-[13px]"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="cmp-cat" className="mb-1 block font-semibold text-[#252824]">
                Loại vấn đề
              </label>
              <select
                id="cmp-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#797F75] bg-white px-3 text-[#252824]"
              >
                <option value="QUALITY_DEFECT">Hỏng, lỗi chất lượng</option>
                <option value="WRONG_OR_MISSING_ITEM">Sai món / thiếu số lượng</option>
                <option value="CONDITION_MISMATCH">Sai lệch mô tả tình trạng</option>
                <option value="SERVICE_INCOMPLETE">Dịch vụ chưa đạt hạng mục</option>
                <option value="DELIVERY_ISSUE">Sự cố giao nhận</option>
                <option value="OTHER">Vấn đề khác</option>
              </select>
            </div>
            <div>
              <label htmlFor="cmp-rem" className="mb-1 block font-semibold text-[#252824]">
                Hướng xử lý mong muốn
              </label>
              <select
                id="cmp-rem"
                value={requestedRemedy}
                onChange={(e) => setRequestedRemedy(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#797F75] bg-white px-3 text-[#252824]"
              >
                <option value="DIRECT_REFUND">Cửa hàng hoàn tiền trực tiếp</option>
                <option value="EXCHANGE">Đổi hàng mới</option>
                <option value="REDO_SERVICE">Làm lại dịch vụ</option>
                <option value="SUPPORT_REVIEW">Nhờ CSKH hỗ trợ đối chiếu</option>
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="cmp-subject" className="mb-1 block font-semibold text-[#252824]">
              Tiêu đề yêu cầu
            </label>
            <input
              id="cmp-subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Ví dụ: Sản phẩm nhận được thiếu số lượng / không đúng mô tả"
              required
              className="h-10 w-full rounded-xl border border-[#797F75] px-3 text-[#252824]"
            />
          </div>
          <div>
            <label htmlFor="cmp-desc" className="mb-1 block font-semibold text-[#252824]">
              Mô tả chi tiết
            </label>
            <textarea
              id="cmp-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Mô tả rõ tình trạng sản phẩm/dịch vụ khi nhận để cửa hàng và CSKH xử lý nhanh..."
              required
              className="w-full rounded-xl border border-[#797F75] p-3 text-[#252824]"
            />
          </div>
          <div>
            <label htmlFor="cmp-evidence" className="mb-1 block font-semibold text-[#252824]">
              Ghi chú bằng chứng (không bắt buộc)
            </label>
            <input
              id="cmp-evidence"
              value={evidenceNotes}
              onChange={(e) => setEvidenceNotes(e.target.value)}
              placeholder="Ví dụ: Đã chụp ảnh ngoại quan khi nhận hàng lúc 10:15"
              className="h-10 w-full rounded-xl border border-[#797F75] px-3 text-[#252824]"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            data-testid="buyer-submit-complaint-btn"
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#047857] px-5 text-[13px] font-semibold text-white hover:bg-[#065F46] disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            <span>{submitting ? 'Đang gửi yêu cầu...' : 'Gửi yêu cầu khiếu nại'}</span>
          </button>
        </form>
      ) : null}
    </section>
  );
}
