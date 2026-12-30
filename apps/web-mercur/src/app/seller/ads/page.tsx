'use client';

import React, { useEffect, useState } from 'react';
import { ArrowPath, Plus } from '@medusajs/icons';
import { toast } from '@/lib/notifications';
import { useSeller } from '@/components/seller-core/seller-context';
import { sellerApi } from '@/components/seller-core/seller-api';
import {
  MercurBadge,
  MercurContainer,
  MercurPageHeader,
  SingleColumnPage,
  type MercurBadgeTone,
} from '@/components/seller-core/page-layouts';

interface AdCampaignRow {
  id: string;
  title: string;
  body?: string;
  ctaLabel: string;
  targetUrl: string;
  creativeType: string;
  placement: string;
  device: string;
  startsAt: string;
  endsAt: string;
  enabled: boolean;
  priority: number;
  status: 'DRAFT' | 'PENDING' | 'APPROVED' | 'REJECTED' | string;
  reviewReason?: string;
  version: number;
  allowedActions?: string[];
}

function statusMeta(st: string): { label: string; tone: MercurBadgeTone } {
  if (st === 'APPROVED') return { label: 'Đã duyệt', tone: 'green' };
  if (st === 'PENDING') return { label: 'Chờ duyệt', tone: 'orange' };
  if (st === 'REJECTED') return { label: 'Từ chối', tone: 'red' };
  return { label: 'Bản nháp', tone: 'neutral' };
}

/** Seller Sponsored Ads wired to MerchantAdController (S53–S54). */
export default function SellerAdsPage() {
  const { activeMerchant, scopeVersion } = useSeller();
  const [ads, setAds] = useState<AdCampaignRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [ctaLabel, setCtaLabel] = useState('Xem ngay');
  const [targetUrl, setTargetUrl] = useState(`/merchants/${activeMerchant.id}`);
  const [placement, setPlacement] = useState<'IN_FEED' | 'SIDEBAR_LEFT' | 'ITEM_DETAIL'>('IN_FEED');
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    sellerApi<AdCampaignRow[]>(activeMerchant.id, '/ads?offset=0', {
      signal: controller.signal,
    }).then((res) => {
      if (controller.signal.aborted) return;
      if (!res.ok) {
        setError(res.error || `Không thể tải danh sách quảng cáo (HTTP ${res.status})`);
        setAds([]);
      } else {
        setError(null);
        setAds(Array.isArray(res.data) ? res.data : []);
      }
      setLoading(false);
    });
    return () => controller.abort();
  }, [activeMerchant.id, scopeVersion, refreshTick]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error('Vui lòng nhập tiêu đề chiến dịch.');
      return;
    }
    setSubmitting(true);
    const now = new Date();
    const ends = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
    const res = await sellerApi<AdCampaignRow>(activeMerchant.id, '/ads', {
      method: 'POST',
      body: {
        title: title.trim(),
        body: body.trim() || undefined,
        ctaLabel: ctaLabel.trim() || 'Xem ngay',
        targetUrl: targetUrl.trim() || `/merchants/${activeMerchant.id}`,
        creativeType: 'CSS',
        template: 'NEARBY',
        placement,
        device: 'ALL',
        startsAt: now.toISOString(),
        endsAt: ends.toISOString(),
        enabled: true,
        priority: 10,
      },
    });
    setSubmitting(false);
    if (!res.ok) {
      toast.error(res.error || `Không thể tạo chiến dịch (${res.status})`);
      return;
    }
    toast.success('Đã tạo chiến dịch nháp.');
    setTitle('');
    setBody('');
    setShowForm(false);
    setRefreshTick((t) => t + 1);
  };

  const handleSubmitReview = async (ad: AdCampaignRow) => {
    setBusyId(ad.id);
    const res = await sellerApi(activeMerchant.id, `/ads/${ad.id}/submit`, {
      method: 'POST',
      headers: { 'If-Match': `"v${ad.version}"` },
    });
    setBusyId(null);
    if (!res.ok) {
      toast.error(res.error || `Không thể gửi duyệt (${res.status})`);
      return;
    }
    toast.success('Đã gửi chiến dịch chờ Quản trị viên duyệt.');
    setRefreshTick((t) => t + 1);
  };

  const handleDelete = async (ad: AdCampaignRow) => {
    setBusyId(ad.id);
    const res = await sellerApi(activeMerchant.id, `/ads/${ad.id}`, {
      method: 'DELETE',
      headers: { 'If-Match': `"v${ad.version}"` },
    });
    setBusyId(null);
    if (!res.ok) {
      toast.error(res.error || `Không thể xóa chiến dịch (${res.status})`);
      return;
    }
    toast.success('Đã xóa chiến dịch.');
    setRefreshTick((t) => t + 1);
  };

  return (
    <SingleColumnPage>
      <div data-testid="seller-ads-page" className="flex flex-col gap-y-3">
        <MercurPageHeader
          title="Quảng cáo tài trợ"
          subtitle="Tạo bản nháp chiến dịch hiển thị địa phương và gửi duyệt theo quyền gói cửa hàng (S53–S54)."
          badge={<MercurBadge tone="neutral">{ads.length} chiến dịch</MercurBadge>}
          actions={
            <>
              <button
                type="button"
                onClick={() => {
                  setLoading(true);
                  setRefreshTick((t) => t + 1);
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] px-3 text-[12px] font-medium text-[var(--ms-fg-base)]"
              >
                <ArrowPath className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Làm mới</span>
              </button>
              <button
                type="button"
                onClick={() => setShowForm((v) => !v)}
                data-testid="seller-ads-toggle-create"
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[var(--ms-brand)] px-3 text-[12px] font-medium text-white hover:bg-[var(--ms-brand-hover)]"
              >
                <Plus className="size-3.5" />
                <span>Tạo chiến dịch mới</span>
              </button>
            </>
          }
        />

        {showForm && (
          <MercurContainer>
            <div className="border-b border-[var(--ms-border-base)] px-6 py-3.5">
              <h2 className="text-[14px] font-semibold text-[var(--ms-fg-base)]">
                Tạo bản nháp quảng cáo tài trợ
              </h2>
            </div>
            <form onSubmit={(e) => void handleCreate(e)} className="grid gap-4 p-6 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="ad-title" className="block text-[12px] font-medium text-[var(--ms-fg-subtle)]">
                  Tiêu đề chiến dịch *
                </label>
                <input
                  id="ad-title"
                  required
                  maxLength={160}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="VD: Nông sản tươi hái sáng nay tại Grand Park"
                  className="mt-1 h-9 w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-field)] px-3 text-[13px] text-[var(--ms-fg-base)]"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="ad-body" className="block text-[12px] font-medium text-[var(--ms-fg-subtle)]">
                  Nội dung mô tả ngắn
                </label>
                <textarea
                  id="ad-body"
                  rows={2}
                  maxLength={500}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-field)] p-2.5 text-[13px] text-[var(--ms-fg-base)]"
                />
              </div>
              <div>
                <label htmlFor="ad-cta" className="block text-[12px] font-medium text-[var(--ms-fg-subtle)]">
                  Nhãn nút kêu gọi (CTA)
                </label>
                <input
                  id="ad-cta"
                  value={ctaLabel}
                  onChange={(e) => setCtaLabel(e.target.value)}
                  className="mt-1 h-9 w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-field)] px-3 text-[13px] text-[var(--ms-fg-base)]"
                />
              </div>
              <div>
                <label htmlFor="ad-placement" className="block text-[12px] font-medium text-[var(--ms-fg-subtle)]">
                  Vị trí hiển thị
                </label>
                <select
                  id="ad-placement"
                  value={placement}
                  onChange={(e) =>
                    setPlacement(e.target.value as 'IN_FEED' | 'SIDEBAR_LEFT' | 'ITEM_DETAIL')
                  }
                  className="mt-1 h-9 w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-field)] px-3 text-[13px] text-[var(--ms-fg-base)]"
                >
                  <option value="IN_FEED">Trong danh sách khám phá (IN_FEED)</option>
                  <option value="SIDEBAR_LEFT">Cột bên (SIDEBAR_LEFT)</option>
                  <option value="ITEM_DETAIL">Trang chi tiết sản phẩm (ITEM_DETAIL)</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="ad-target" className="block text-[12px] font-medium text-[var(--ms-fg-subtle)]">
                  Đường dẫn đích
                </label>
                <input
                  id="ad-target"
                  value={targetUrl}
                  onChange={(e) => setTargetUrl(e.target.value)}
                  className="mt-1 h-9 w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-field)] px-3 text-[13px] font-mono text-[var(--ms-fg-base)]"
                />
              </div>
              <div className="flex gap-2 sm:col-span-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex h-8 items-center rounded-md bg-[var(--ms-brand)] px-4 text-[12px] font-medium text-white hover:bg-[var(--ms-brand-hover)]"
                >
                  {submitting ? 'Đang lưu...' : 'Lưu bản nháp'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="inline-flex h-8 items-center rounded-md border border-[var(--ms-border-base)] px-3 text-[12px] text-[var(--ms-fg-base)]"
                >
                  Hủy
                </button>
              </div>
            </form>
          </MercurContainer>
        )}

        <MercurContainer>
          {error ? (
            <div className="p-8 text-center text-[13px] text-[var(--ms-fg-error)]">{error}</div>
          ) : loading ? (
            <div className="p-10 text-center text-[13px] text-[var(--ms-fg-muted)]">
              Đang tải danh sách chiến dịch quảng cáo...
            </div>
          ) : ads.length === 0 ? (
            <div className="p-10 text-center text-[13px] text-[var(--ms-fg-muted)]">
              Cửa hàng chưa có chiến dịch quảng cáo nào.
            </div>
          ) : (
            <div className="divide-y divide-[var(--ms-border-base)]">
              {ads.map((ad) => {
                const st = statusMeta(ad.status);
                return (
                  <div
                    key={ad.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-6 py-4"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[14px] font-semibold text-[var(--ms-fg-base)]">
                          {ad.title}
                        </span>
                        <MercurBadge tone={st.tone}>{st.label}</MercurBadge>
                        <MercurBadge tone="neutral">{ad.placement}</MercurBadge>
                      </div>
                      {ad.body && (
                        <p className="mt-1 text-[12px] text-[var(--ms-fg-subtle)]">{ad.body}</p>
                      )}
                      {ad.reviewReason && (
                        <p className="mt-1 text-[12px] text-[var(--ms-fg-error)]">
                          Lý do kiểm duyệt: {ad.reviewReason}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {ad.status === 'DRAFT' && (
                        <button
                          type="button"
                          disabled={busyId === ad.id}
                          onClick={() => void handleSubmitReview(ad)}
                          className="inline-flex h-7 items-center rounded bg-[var(--ms-brand)] px-2.5 text-[11px] font-medium text-white"
                        >
                          Gửi duyệt
                        </button>
                      )}
                      {(ad.status === 'DRAFT' || ad.status === 'REJECTED') && (
                        <button
                          type="button"
                          disabled={busyId === ad.id}
                          onClick={() => void handleDelete(ad)}
                          className="inline-flex h-7 items-center rounded border border-[var(--ms-border-error)] bg-[var(--ms-tag-red-bg)] px-2.5 text-[11px] font-medium text-[var(--ms-tag-red-text)]"
                        >
                          Xóa
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </MercurContainer>
      </div>
    </SingleColumnPage>
  );
}
