'use client';

import React, { useEffect, useState } from 'react';
import { ArrowPath, CheckCircleSolid } from '@medusajs/icons';
import { Megaphone, Send } from 'lucide-react';
import { toast } from 'sonner';
import { clientApi, formatVnd } from '@/lib/covie-api';
import { useSeller } from '@/components/seller-core/seller-context';
import {
  MercurBadge,
  MercurContainer,
  MercurPageHeader,
  SingleColumnPage,
} from '@/components/seller-core/page-layouts';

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

export default function SellerNeedsPage() {
  const { activeMerchant, scopeVersion } = useSeller();
  const merchantId = activeMerchant?.id;

  const [needs, setNeeds] = useState<DiscoveredNeed[]>([]);
  const [locations, setLocations] = useState<MerchantLocation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'OPEN' | 'RESPONDED'>('ALL');
  const [refreshTick, setRefreshTick] = useState(0);

  // Active quote composer state
  const [quotingNeed, setQuotingNeed] = useState<DiscoveredNeed | null>(null);
  const [selectedLocId, setSelectedLocId] = useState<string>('');
  const [eligibleItems, setEligibleItems] = useState<EligibleOffer[]>([]);
  const [selectedVariantIds, setSelectedVariantIds] = useState<string[]>([]);
  const [quoteNote, setQuoteNote] = useState('');
  const [loadingEligible, setLoadingEligible] = useState(false);
  const [submittingQuote, setSubmittingQuote] = useState(false);

  useEffect(() => {
    if (!merchantId) return;
    let active = true;
    const controller = new AbortController();

    Promise.all([
      clientApi<{ items?: DiscoveredNeed[] }>(`/merchants/${merchantId}/need-requests?limit=30`, {
        signal: controller.signal,
      }),
      clientApi<MerchantLocation[] | { items?: MerchantLocation[] }>(
        `/merchants/${merchantId}/locations`,
        { signal: controller.signal }
      ),
    ]).then(([nRes, lRes]) => {
      if (!active) return;
      if (!nRes.ok) {
        setError(nRes.error || 'Không thể tải danh sách nhu cầu quanh chi nhánh.');
      } else {
        setError(null);
        setNeeds(nRes.data?.items || []);
      }
      if (lRes.ok && lRes.data) {
        const locs = Array.isArray(lRes.data) ? lRes.data : lRes.data.items || [];
        setLocations(locs);
        if (locs[0]?.id) setSelectedLocId((prev) => prev || locs[0].id);
      }
      setLoading(false);
    });

    return () => {
      active = false;
      controller.abort();
    };
  }, [merchantId, scopeVersion, refreshTick]);

  const openQuoteDrawer = async (need: DiscoveredNeed) => {
    if (!merchantId) return;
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
      `/merchants/${merchantId}/need-requests/${needId}/eligible-items?locationId=${locId}&limit=20`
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
    setLoading(true);
    setRefreshTick((t) => t + 1);
  };

  const filteredNeeds = needs.filter((n) => {
    const responded = Boolean(n.alreadyResponded || n.responseStatus);
    if (statusFilter === 'OPEN') return !responded;
    if (statusFilter === 'RESPONDED') return responded;
    return true;
  });

  if (!merchantId) return null;

  return (
    <SingleColumnPage>
      <MercurPageHeader
        title="Nhu cầu tìm mua quanh bạn"
        subtitle="Tiếp cận các yêu cầu tìm mua từ cư dân trong phạm vi phục vụ và gửi báo giá trực tiếp từ danh mục thật. Thông tin liên hệ khách chỉ hiển thị sau khi đơn được xác nhận."
        actions={
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setRefreshTick((t) => t + 1);
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-[12px] font-medium"
            style={{
              borderColor: 'var(--ms-border-base)',
              backgroundColor: 'var(--ms-bg-base)',
              color: 'var(--ms-fg-base)',
            }}
          >
            <ArrowPath className="h-3.5 w-3.5" /> Làm mới
          </button>
        }
      />

      <MercurContainer>
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-3"
          style={{ borderColor: 'var(--ms-border-base)' }}
        >
          <div className="flex items-center gap-1.5">
            {(
              [
                ['ALL', `Tất cả (${needs.length})`],
                [
                  'OPEN',
                  `Chưa báo giá (${needs.filter((n) => !(n.alreadyResponded || n.responseStatus)).length})`,
                ],
                [
                  'RESPONDED',
                  `Đã báo giá (${needs.filter((n) => Boolean(n.alreadyResponded || n.responseStatus)).length})`,
                ],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className="rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors"
                style={{
                  backgroundColor:
                    statusFilter === key ? 'var(--ms-bg-component)' : 'transparent',
                  color: statusFilter === key ? 'var(--ms-fg-base)' : 'var(--ms-fg-subtle)',
                  boxShadow: statusFilter === key ? 'var(--ms-shadow-card-rest)' : 'none',
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <span className="text-[12px]" style={{ color: 'var(--ms-fg-muted)' }}>
            Phạm vi khớp tự động theo vị trí chi nhánh đang hoạt động
          </span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-[13px]" style={{ color: 'var(--ms-fg-subtle)' }}>
            Đang tải danh sách nhu cầu quanh chi nhánh...
          </div>
        ) : error ? (
          <div className="p-6 text-[13px]" style={{ color: 'var(--ms-tag-red-text)' }}>
            {error}
          </div>
        ) : filteredNeeds.length === 0 ? (
          <div className="p-10 text-center">
            <Megaphone
              className="mx-auto h-8 w-8"
              style={{ color: 'var(--ms-fg-muted)' }}
              aria-hidden="true"
            />
            <p className="mt-3 text-[14px] font-medium" style={{ color: 'var(--ms-fg-base)' }}>
              Hiện chưa có nhu cầu phù hợp trong bộ lọc này
            </p>
            <p className="mt-1 text-[12px]" style={{ color: 'var(--ms-fg-subtle)' }}>
              Đảm bảo chi nhánh đã bật vùng giao hàng và mặt hàng đã phát hành để nhận thông báo nhu cầu mới.
            </p>
          </div>
        ) : (
          <div
            className="divide-y"
            style={{ borderColor: 'var(--ms-border-base)' }}
            data-testid="seller-needs-list"
          >
            {filteredNeeds.map((n) => {
              const needId = n.need?.id || n.needRequestId || n.id || '';
              const needTitle = n.need?.title || n.title || 'Yêu cầu tìm mua';
              const needDesc = n.need?.description || n.description;
              const responded = Boolean(n.alreadyResponded || n.responseStatus);
              return (
                <div
                  key={needId}
                  data-testid={`seller-need-row-${needId}`}
                  className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2
                        className="text-[14px] font-semibold"
                        style={{ color: 'var(--ms-fg-base)' }}
                      >
                        {needTitle}
                      </h2>
                      {responded ? (
                        <MercurBadge tone="green">
                          <CheckCircleSolid className="h-3 w-3" /> Đã báo giá
                        </MercurBadge>
                      ) : (
                        <MercurBadge tone="blue">Đang mở</MercurBadge>
                      )}
                      {typeof n.distanceMeters === 'number' && (
                        <span className="text-[11px]" style={{ color: 'var(--ms-fg-muted)' }}>
                          Cách {(n.distanceMeters / 1000).toFixed(1)} km
                        </span>
                      )}
                    </div>
                    {needDesc && (
                      <p className="text-[13px]" style={{ color: 'var(--ms-fg-subtle)' }}>
                        {needDesc}
                      </p>
                    )}
                    {n.resolvedLocation?.name && (
                      <p className="text-[12px]" style={{ color: 'var(--ms-fg-muted)' }}>
                        Chi nhánh phù hợp: {n.resolvedLocation.name}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => void openQuoteDrawer(n)}
                    data-testid={`seller-quote-btn-${needId}`}
                    className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-3.5 text-[12px] font-medium text-white"
                    style={{ backgroundColor: 'var(--ms-brand)' }}
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{responded ? 'Xem / Gửi báo giá' : 'Gửi báo giá'}</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </MercurContainer>

      {quotingNeed && (
        <MercurContainer>
          <form onSubmit={handleSubmitQuote} data-testid="seller-quote-form" className="p-5 space-y-4">
            <div
              className="flex items-start justify-between gap-4 border-b pb-3"
              style={{ borderColor: 'var(--ms-border-base)' }}
            >
              <div>
                <h3 className="text-[15px] font-semibold" style={{ color: 'var(--ms-fg-base)' }}>
                  Gửi báo giá cho: {quotingNeed.need?.title || quotingNeed.title || 'Yêu cầu tìm mua'}
                </h3>
                <p className="mt-0.5 text-[12px]" style={{ color: 'var(--ms-fg-subtle)' }}>
                  Chọn các mặt hàng khả dụng tại chi nhánh để đề xuất trực tiếp cho người mua.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQuotingNeed(null)}
                className="rounded-md border px-2.5 py-1 text-[12px] font-medium"
                style={{ borderColor: 'var(--ms-border-base)', color: 'var(--ms-fg-subtle)' }}
              >
                Đóng
              </button>
            </div>

            {loadingEligible ? (
              <p className="text-[13px]" style={{ color: 'var(--ms-fg-subtle)' }}>
                Đang tìm mặt hàng phù hợp trong kho...
              </p>
            ) : eligibleItems.length === 0 ? (
              <div
                className="rounded-lg p-3.5 text-[13px]"
                style={{
                  backgroundColor: 'var(--ms-tag-orange-bg)',
                  color: 'var(--ms-tag-orange-text)',
                }}
              >
                Chi nhánh hiện chưa có mặt hàng nào khớp danh mục của nhu cầu này.
              </div>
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
                      className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-[13px]"
                      style={{
                        borderColor: checked ? 'var(--ms-brand)' : 'var(--ms-border-base)',
                        backgroundColor: checked ? 'var(--ms-brand-subtle)' : 'var(--ms-bg-base)',
                      }}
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
                          className="h-4 w-4 accent-[var(--ms-brand)]"
                        />
                        <span className="font-medium" style={{ color: 'var(--ms-fg-base)' }}>
                          {it.catalogItemName || it.itemName || 'Mặt hàng'}{' '}
                          {it.variantName ? `(${it.variantName})` : ''}
                        </span>
                      </span>
                      <span
                        className="font-semibold tabular-nums"
                        style={{ color: 'var(--ms-brand)' }}
                      >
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
                className="mb-1 block text-[12px] font-medium"
                style={{ color: 'var(--ms-fg-base)' }}
              >
                Lời nhắn báo giá gửi người mua
              </label>
              <textarea
                id="seller-quote-note"
                rows={3}
                value={quoteNote}
                onChange={(e) => setQuoteNote(e.target.value)}
                className="w-full rounded-md border p-2.5 text-[13px] focus:outline-none"
                style={{
                  borderColor: 'var(--ms-border-base)',
                  backgroundColor: 'var(--ms-bg-field)',
                  color: 'var(--ms-fg-base)',
                }}
              />
            </div>

            <button
              type="submit"
              disabled={submittingQuote || selectedVariantIds.length === 0}
              data-testid="seller-quote-submit"
              className="inline-flex h-9 items-center gap-1.5 rounded-md px-4 text-[13px] font-medium text-white disabled:opacity-50"
              style={{ backgroundColor: 'var(--ms-brand)' }}
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{submittingQuote ? 'Đang gửi báo giá...' : 'Xác nhận gửi báo giá'}</span>
            </button>
          </form>
        </MercurContainer>
      )}
    </SingleColumnPage>
  );
}
