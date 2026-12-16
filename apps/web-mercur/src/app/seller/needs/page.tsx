'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Megaphone, Send } from 'lucide-react';
import { toast } from 'sonner';
import { clientApi, CovieMerchantSummary, formatVnd } from '@/lib/covie-api';
import { SellerWorkspaceFrame } from '@/components/workspace/SellerWorkspaceFrame';

interface DiscoveredNeed {
  id?: string;
  needRequestId?: string;
  title?: string;
  description?: string;
  status?: string;
  type?: string;
  requestedQuantity?: number;
  alreadyResponded?: boolean;
  responseStatus?: string;
  distanceMeters?: number;
  need?: {
    id: string;
    title: string;
    description?: string;
    type?: string;
    expiresAt?: string;
  };
  resolvedLocation?: {
    id: string;
    name?: string;
  };
}

interface MerchantLocation {
  id: string;
  name: string;
  addressText?: string;
}

interface EligibleOffer {
  locationVariantId: string;
  catalogItemName?: string;
  itemName?: string;
  variantName?: string;
  currentPrice?: { amount?: number; currency?: string };
  price?: number | { amount?: number };
  available?: boolean;
}

function SellerNeedsContent({ merchant }: { merchant: CovieMerchantSummary }) {
  const [needs, setNeeds] = useState<DiscoveredNeed[]>([]);
  const [locations, setLocations] = useState<MerchantLocation[]>([]);
  const [loading, setLoading] = useState(true);

  // Active quote composer state
  const [quotingNeed, setQuotingNeed] = useState<DiscoveredNeed | null>(null);
  const [selectedLocId, setSelectedLocId] = useState<string>('');
  const [eligibleItems, setEligibleItems] = useState<EligibleOffer[]>([]);
  const [selectedVariantIds, setSelectedVariantIds] = useState<string[]>([]);
  const [quoteNote, setQuoteNote] = useState('');
  const [loadingEligible, setLoadingEligible] = useState(false);
  const [submittingQuote, setSubmittingQuote] = useState(false);

  const loadNeeds = useCallback(async () => {
    const [nRes, lRes] = await Promise.all([
      clientApi<{ items?: DiscoveredNeed[] }>(`/merchants/${merchant.id}/need-requests?limit=30`),
      clientApi<MerchantLocation[] | { items?: MerchantLocation[] }>(
        `/merchants/${merchant.id}/locations`
      ),
    ]);
    if (nRes.ok && nRes.data) {
      setNeeds(nRes.data.items || []);
    }
    if (lRes.ok && lRes.data) {
      const locs = Array.isArray(lRes.data) ? lRes.data : lRes.data.items || [];
      setLocations(locs);
      if (locs[0]?.id) setSelectedLocId((prev) => prev || locs[0].id);
    }
    setLoading(false);
  }, [merchant.id]);

  useEffect(() => {
    let active = true;
    Promise.all([
      clientApi<{ items?: DiscoveredNeed[] }>(`/merchants/${merchant.id}/need-requests?limit=30`),
      clientApi<MerchantLocation[] | { items?: MerchantLocation[] }>(
        `/merchants/${merchant.id}/locations`
      ),
    ]).then(([nRes, lRes]) => {
      if (!active) return;
      if (nRes.ok && nRes.data) setNeeds(nRes.data.items || []);
      if (lRes.ok && lRes.data) {
        const locs = Array.isArray(lRes.data) ? lRes.data : lRes.data.items || [];
        setLocations(locs);
        if (locs[0]?.id) setSelectedLocId(locs[0].id);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [merchant.id]);

  const openQuoteDrawer = async (need: DiscoveredNeed) => {
    const needId = need.need?.id || need.needRequestId || need.id;
    const locId = need.resolvedLocation?.id || selectedLocId || locations[0]?.id;
    if (!needId || !locId) {
      toast.error('Cửa hàng cần có ít nhất 1 chi nhánh hoạt động để gửi báo giá.');
      return;
    }
    setSelectedLocId(locId);
    setQuotingNeed(need);
    setSelectedVariantIds([]);
    setQuoteNote('Cửa hàng có sẵn hàng tươi mới, có thể giao ngay trong ngày.');
    setLoadingEligible(true);
    const res = await clientApi<{ items?: EligibleOffer[] }>(
      `/merchants/${merchant.id}/need-requests/${needId}/eligible-items?locationId=${locId}&limit=20`
    );
    setLoadingEligible(false);
    const items = res.data?.items || [];
    setEligibleItems(items);
    if (items[0]?.locationVariantId) {
      setSelectedVariantIds([items[0].locationVariantId]);
    }
  };

  const handleSubmitQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    const needId = quotingNeed?.need?.id || quotingNeed?.needRequestId || quotingNeed?.id;
    const locId = quotingNeed?.resolvedLocation?.id || selectedLocId || locations[0]?.id;
    if (!needId || !locId || selectedVariantIds.length === 0) {
      toast.error('Vui lòng chọn ít nhất một mặt hàng phù hợp để báo giá.');
      return;
    }
    setSubmittingQuote(true);
    const res = await clientApi(`/need-requests/${needId}/responses`, {
      method: 'POST',
      headers: { 'Idempotency-Key': `quote-${needId}-${locId}-${Date.now()}` },
      body: {
        merchantLocationId: locId,
        locationVariantIds: selectedVariantIds,
        note: quoteNote.trim(),
      },
    });
    setSubmittingQuote(false);
    if (!res.ok) {
      toast.error(res.error || 'Không thể gửi báo giá lúc này.');
      return;
    }
    toast.success('Đã gửi báo giá thành công tới người mua!');
    setQuotingNeed(null);
    await loadNeeds();
  };

  return (
    <div className="space-y-6">
      {loading ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-10 text-center text-[14px] text-[#475569]">
          Đang tải danh sách nhu cầu quanh chi nhánh...
        </div>
      ) : needs.length === 0 ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-10 text-center">
          <Megaphone className="mx-auto h-10 w-10 text-[#94A3B8]" aria-hidden="true" />
          <p className="mt-3 text-[15px] font-semibold text-[#0F172A]">
            Hiện chưa có nhu cầu mới khớp với khu vực cửa hàng
          </p>
        </div>
      ) : (
        <div className="space-y-3.5" data-testid="seller-needs-list">
          {needs.map((n) => {
            const needId = n.need?.id || n.needRequestId || n.id || '';
            const needTitle = n.need?.title || n.title || 'Yêu cầu tìm mua';
            const needDesc = n.need?.description || n.description;
            const responded = Boolean(n.alreadyResponded || n.responseStatus);
            return (
              <div
                key={needId}
                data-testid={`seller-need-row-${needId}`}
                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-white p-5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-[16px] font-bold text-[#0F172A]">{needTitle}</h2>
                    {responded && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-[11px] font-semibold text-[#047857]">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        <span>Đã báo giá</span>
                      </span>
                    )}
                  </div>
                  {needDesc && (
                    <p className="mt-1 text-[13px] text-[#475569]">{needDesc}</p>
                  )}
                  {n.resolvedLocation?.name && (
                    <p className="mt-1 text-[12px] text-[#64748B]">
                      Chi nhánh phù hợp: {n.resolvedLocation.name}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => void openQuoteDrawer(n)}
                  data-testid={`seller-quote-btn-${needId}`}
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-[#047857] px-5 text-[13px] font-semibold text-white hover:bg-[#065F46]"
                >
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{responded ? 'Xem / Gửi báo giá' : 'Gửi báo giá'}</span>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Quote Submission Panel */}
      {quotingNeed && (
        <form
          onSubmit={handleSubmitQuote}
          data-testid="seller-quote-form"
          className="rounded-2xl border-2 border-[#059669] bg-white p-6 shadow-md"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="text-[17px] font-bold text-[#0F172A]">
                Gửi báo giá cho: {quotingNeed.need?.title || quotingNeed.title || 'Yêu cầu tìm mua'}
              </h3>
              <p className="mt-1 text-[13px] text-[#475569]">
                Chọn các mặt hàng khả dụng tại chi nhánh để đề xuất trực tiếp cho người mua.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setQuotingNeed(null)}
              className="text-[13px] font-semibold text-[#475569] hover:text-[#0F172A]"
            >
              Đóng
            </button>
          </div>

          <div className="mt-4 space-y-4">
            {loadingEligible ? (
              <p className="text-[13px] text-[#475569]">Đang tìm mặt hàng phù hợp trong kho...</p>
            ) : eligibleItems.length === 0 ? (
              <p className="rounded-xl bg-[#FFFBEB] p-3.5 text-[13px] text-[#B45309]">
                Chi nhánh hiện chưa có mặt hàng nào khớp danh mục của nhu cầu này.
              </p>
            ) : (
              <div className="space-y-2">
                {eligibleItems.map((it) => {
                  const checked = selectedVariantIds.includes(it.locationVariantId);
                  const priceVal =
                    it.currentPrice?.amount ??
                    (typeof it.price === 'number' ? it.price : it.price?.amount);
                  return (
                    <label
                      key={it.locationVariantId}
                      className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border p-3.5 text-[14px] ${
                        checked
                          ? 'border-[#059669] bg-[#ECFDF5]/60'
                          : 'border-[#E2E8F0] hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedVariantIds((prev) =>
                              prev.includes(it.locationVariantId)
                                ? prev.filter((x) => x !== it.locationVariantId)
                                : [...prev, it.locationVariantId]
                            )
                          }
                          className="h-4 w-4 accent-[#047857]"
                        />
                        <span className="font-semibold text-[#0F172A]">
                          {it.catalogItemName || it.itemName || 'Mặt hàng'}{' '}
                          {it.variantName ? `(${it.variantName})` : ''}
                        </span>
                      </span>
                      <span className="font-bold tabular-nums text-[#047857]">
                        {formatVnd(priceVal)}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}

            <div>
              <label
                htmlFor="seller-quote-note"
                className="mb-1 block text-[13px] font-semibold text-[#0F172A]"
              >
                Lời nhắn báo giá gửi người mua
              </label>
              <textarea
                id="seller-quote-note"
                rows={3}
                value={quoteNote}
                onChange={(e) => setQuoteNote(e.target.value)}
                className="w-full rounded-xl border border-[#CBD5E1] p-3 text-[14px] focus:border-[#059669] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submittingQuote || selectedVariantIds.length === 0}
              data-testid="seller-quote-submit"
              className="inline-flex h-11 items-center gap-2 rounded-full bg-[#047857] px-6 text-[14px] font-semibold text-white hover:bg-[#065F46] disabled:opacity-50"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              <span>{submittingQuote ? 'Đang gửi báo giá...' : 'Xác nhận gửi báo giá'}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

export default function SellerNeedsPage() {
  return (
    <SellerWorkspaceFrame
      title="Nhu cầu tìm mua quanh bạn"
      subtitle="Tiếp cận các yêu cầu tìm mua từ cư dân trong khu vực và gửi báo giá từ danh mục thật."
    >
      {(merchant) => <SellerNeedsContent merchant={merchant} />}
    </SellerWorkspaceFrame>
  );
}
