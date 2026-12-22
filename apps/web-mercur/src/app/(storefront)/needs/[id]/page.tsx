'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ChatStart } from '@/components/chat/chat-links';
import { useParams } from 'next/navigation';
import { ArrowLeft, ArrowRight, CheckCircle2, MessageSquare, Store, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { clientApi, formatVnd } from '@/lib/covie-api';

interface NeedDetail {
  id: string;
  title: string;
  queryText?: string;
  description?: string;
  status: string;
  type?: string;
  requestedQuantity?: number;
  createdAt?: string;
  expiresAt?: string;
}

interface NeedResponseItem {
  id: string;
  locationVariantId?: string;
  catalogItemName?: string;
  itemName?: string;
  variantName?: string;
  currentPrice?: { amount?: number; currency?: string };
  priceAtResponse?: { amount?: number; currency?: string };
  price?: number | { amount?: number };
  priceSnapshot?: number;
}

interface NeedQuoteResponse {
  id: string;
  status?: string;
  note?: string;
  merchant?: { id?: string; name?: string };
  merchantName?: string;
  merchantLocationName?: string;
  locationName?: string;
  items?: NeedResponseItem[];
  createdAt?: string;
}

export default function BuyerNeedDetailPage() {
  const params = useParams<{ id: string }>();
  const needId = params?.id;

  const [need, setNeed] = useState<NeedDetail | null>(null);
  const [responses, setResponses] = useState<NeedQuoteResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const loadData = useCallback(async () => {
    if (!needId) return;
    const [nRes, rRes] = await Promise.all([
      clientApi<NeedDetail>(`/me/need-requests/${encodeURIComponent(needId)}`),
      clientApi<NeedQuoteResponse[] | { items?: NeedQuoteResponse[] }>(
        `/me/need-requests/${encodeURIComponent(needId)}/responses`
      ),
    ]);
    if (!nRes.ok || !nRes.data) {
      setError(nRes.error || 'Không tìm thấy yêu cầu tìm mua này.');
      setLoading(false);
      return;
    }
    setNeed(nRes.data);
    if (rRes.ok && rRes.data) {
      setResponses(Array.isArray(rRes.data) ? rRes.data : rRes.data.items || []);
    }
    setLoading(false);
  }, [needId]);

  useEffect(() => {
    if (!needId) return;
    let active = true;
    Promise.all([
      clientApi<NeedDetail>(`/me/need-requests/${encodeURIComponent(needId)}`),
      clientApi<NeedQuoteResponse[] | { items?: NeedQuoteResponse[] }>(
        `/me/need-requests/${encodeURIComponent(needId)}/responses`
      ),
    ]).then(([nRes, rRes]) => {
      if (!active) return;
      if (!nRes.ok || !nRes.data) {
        setError(nRes.error || 'Không tìm thấy yêu cầu tìm mua này.');
      } else {
        setNeed(nRes.data);
        if (rRes.ok && rRes.data) {
          setResponses(Array.isArray(rRes.data) ? rRes.data : rRes.data.items || []);
        }
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [needId]);

  const handleCancelNeed = async () => {
    if (!need || cancelling) return;
    setCancelling(true);
    const res = await clientApi(`/me/need-requests/${need.id}/cancel`, { method: 'POST' });
    setCancelling(false);
    if (!res.ok) {
      toast.error(res.error || 'Không thể hủy nhu cầu lúc này.');
      return;
    }
    toast.success('Đã đóng yêu cầu tìm mua');
    await loadData();
  };

  if (loading) {
    return (
      <main id="main-content" className="mercur-container py-12 text-center text-[14px] text-[#555C54]">
        Đang tải chi tiết nhu cầu và báo giá...
      </main>
    );
  }

  if (error || !need) {
    return (
      <main id="main-content" className="mercur-container py-12 text-center">
        <XCircle className="mx-auto h-10 w-10 text-[#942F28]" aria-hidden="true" />
        <h1 className="mt-3 text-[20px] font-bold text-[#252824]">Không thể hiển thị nhu cầu</h1>
        <p className="mt-1 text-[14px] text-[#555C54]">{error}</p>
        <Link
          href="/needs"
          className="mt-5 inline-flex h-10 items-center rounded-full bg-[#047857] px-5 text-[13px] font-semibold text-white"
        >
          Quay lại danh sách nhu cầu
        </Link>
      </main>
    );
  }

  return (
    <main id="main-content" className="mercur-container py-8">
      <Link
        href="/needs"
        className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#555C54] hover:text-[#047857]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Quay lại Nhu cầu của tôi</span>
      </Link>

      <div className="mt-4 flex flex-wrap items-start justify-between gap-4 rounded-[22px] border border-[#DEDAD1] bg-white p-6">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-[24px] font-bold text-[#252824]">{need.title}</h1>
            <span className="rounded-full bg-[#E6F3EB] px-3 py-0.5 text-[12px] font-bold text-[#047857]">
              {need.status}
            </span>
          </div>
          {need.description && (
            <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-[#555C54]">
              {need.description}
            </p>
          )}
          <p className="mt-2 text-[12px] text-[#555C54]">
            Loại: {need.type === 'SERVICE' ? 'Dịch vụ' : 'Sản phẩm'}
            {need.requestedQuantity ? ` · Số lượng cần: ${need.requestedQuantity}` : ''}
            {need.createdAt ? ` · Tạo lúc ${new Date(need.createdAt).toLocaleString('vi-VN')}` : ''}
          </p>
        </div>

        {(need.status === 'OPEN' || need.status === 'ACTIVE') && (
          <button
            type="button"
            disabled={cancelling}
            onClick={() => void handleCancelNeed()}
            className="inline-flex h-10 items-center rounded-full border border-[#ECC6BD] bg-[#FCEBE7] px-4 text-[13px] font-semibold text-[#942F28] hover:bg-[#F5D6CE] disabled:opacity-50"
          >
            {cancelling ? 'Đang đóng...' : 'Đóng nhu cầu này'}
          </button>
        )}
      </div>

      {/* Seller Quotes Section */}
      <section className="mt-8">
        <h2 className="flex items-center gap-2 text-[20px] font-bold text-[#252824]">
          <MessageSquare className="h-5 w-5 text-[#047857]" aria-hidden="true" />
          <span>Báo giá từ cửa hàng gần bạn ({responses.length})</span>
        </h2>

        {responses.length === 0 ? (
          <div
            data-testid="need-no-responses"
            className="mt-4 rounded-2xl border border-[#DEDAD1] bg-[#FAF8F4] p-10 text-center text-[14px] text-[#555C54]"
          >
            Chưa có cửa hàng nào gửi báo giá cho nhu cầu này. Hệ thống sẽ hiển thị ngay khi người bán phản hồi.
          </div>
        ) : (
          <div className="mt-4 space-y-4" data-testid="need-responses-list">
            {responses.map((resp) => (
              <div
                key={resp.id}
                data-testid={`need-response-card-${resp.id}`}
                className="rounded-2xl border border-[#DEDAD1] bg-white p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DEDAD1] pb-3">
                  <div className="flex items-center gap-2 font-bold text-[#252824]">
                    <Store className="h-4 w-4 text-[#047857]" aria-hidden="true" />
                    <span>{resp.merchantName || resp.merchant?.name || 'Cửa hàng CoVie'}</span>
                    {(resp.merchantLocationName || resp.locationName) && (
                      <span className="text-[12px] font-normal text-[#555C54]">
                        · {resp.merchantLocationName || resp.locationName}
                      </span>
                    )}
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F3EB] px-2.5 py-0.5 text-[11px] font-semibold text-[#047857]">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{resp.status || 'SUBMITTED'}</span>
                  </span>
                </div>

                <ChatStart topic="NEED" subjectId={resp.id} />
                {resp.note && (
                  <p className="mt-3 rounded-xl bg-[#FAF8F4] px-4 py-3 text-[14px] text-[#252824]">
                    “{resp.note}”
                  </p>
                )}

                {resp.items && resp.items.length > 0 && (
                  <div className="mt-4 space-y-2.5">
                    {resp.items.map((it) => {
                      const rawPrice =
                        it.currentPrice?.amount ??
                        it.priceAtResponse?.amount ??
                        (typeof it.price === 'number'
                          ? it.price
                          : it.price?.amount ?? it.priceSnapshot ?? null);
                      return (
                        <div
                          key={it.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DEDAD1] p-3.5"
                        >
                          <div>
                            <p className="text-[14px] font-semibold text-[#252824]">
                              {it.catalogItemName || it.itemName || 'Mặt hàng đề xuất'}
                            </p>
                            {it.variantName && (
                              <p className="text-[12px] text-[#555C54]">{it.variantName}</p>
                            )}
                          </div>
                          <div className="flex items-center gap-3">
                            {rawPrice != null && (
                              <span className="text-[15px] font-bold tabular-nums text-[#047857]">
                                {formatVnd(rawPrice)}
                              </span>
                            )}
                            <Link
                              href={`/checkout?needRequestId=${encodeURIComponent(need.id)}&needResponseItemId=${encodeURIComponent(it.id)}`}
                              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#047857] px-4 text-[12px] font-semibold text-white hover:bg-[#065F46]"
                            >
                              <span>Đặt theo báo giá</span>
                              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </Link>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
