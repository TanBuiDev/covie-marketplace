'use client';

import React, { useEffect, useState } from 'react';
import { MagnifyingGlass, Plus, Tag, Trash } from '@medusajs/icons';
import { toast } from 'sonner';
import { clientApi, formatVnd } from '@/lib/covie-api';
import { useSeller } from '@/components/seller-core/seller-context';
import {
  MercurBadge,
  MercurContainer,
  MercurPageHeader,
  SingleColumnPage,
} from '@/components/seller-core/page-layouts';

interface PromotionDraft {
  id: string;
  code: string;
  title: string;
  description?: string | null;
  discountType: 'PERCENT' | 'FIXED_VND';
  discountValue: number;
  minOrderVnd: number;
  fundingSource: string;
  platformBudgetVnd: number;
  status: string;
  checkoutApplicationEnabled: boolean;
  updatedAt: string;
}

export default function SellerPromotionsPage() {
  const { activeMerchant, scopeVersion } = useSeller();
  const merchantId = activeMerchant?.id;

  const [drafts, setDrafts] = useState<PromotionDraft[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [discountType, setDiscountType] = useState<'PERCENT' | 'FIXED_VND'>('PERCENT');
  const [discountValue, setDiscountValue] = useState('10');
  const [minOrderVnd, setMinOrderVnd] = useState('100000');
  const [saving, setSaving] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    if (!merchantId) return;
    let active = true;
    const controller = new AbortController();
    clientApi<PromotionDraft[]>(`/merchants/${merchantId}/promotion-drafts`, {
      signal: controller.signal,
    }).then((res) => {
      if (!active) return;
      if (res.ok && Array.isArray(res.data)) setDrafts(res.data);
      setLoading(false);
    });
    return () => {
      active = false;
      controller.abort();
    };
  }, [merchantId, scopeVersion, refreshTick]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!merchantId) return;
    setSaving(true);
    const res = await clientApi<PromotionDraft>(`/merchants/${merchantId}/promotion-drafts`, {
      method: 'POST',
      body: {
        code: code.trim().toUpperCase(),
        title: title.trim(),
        discountType,
        discountValue: Number(discountValue) || 0,
        minOrderVnd: Number(minOrderVnd) || 0,
      },
    });
    setSaving(false);
    if (!res.ok) {
      toast.error(res.error || 'Không thể lưu bản nháp khuyến mãi.');
      return;
    }
    toast.success('Đã lưu bản nháp khuyến mãi do cửa hàng tài trợ.');
    setCode('');
    setTitle('');
    setRefreshTick((t) => t + 1);
  };

  const handleDelete = async (draftId: string) => {
    if (!merchantId) return;
    const res = await clientApi(`/merchants/${merchantId}/promotion-drafts/${draftId}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      toast.error(res.error || 'Không thể xóa bản nháp.');
      return;
    }
    toast.success('Đã xóa bản nháp khuyến mãi.');
    setRefreshTick((t) => t + 1);
  };

  const filtered = drafts.filter((d) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return d.code.toLowerCase().includes(q) || d.title.toLowerCase().includes(q);
  });

  if (!merchantId) return null;

  return (
    <SingleColumnPage>
      <div className="space-y-4" data-testid="seller-promotions-page">
        <MercurPageHeader
          title="Khuyến mãi cửa hàng (Bản nháp — POL-04)"
          subtitle="Soạn và lưu bản nháp chương trình khuyến mãi do cửa hàng tự tài trợ 100%. Ngân sách sàn 0 ₫."
        />

        <MercurContainer className="p-4">
          <p className="text-[13px]" style={{ color: 'var(--ms-fg-subtle)' }}>
            <strong style={{ color: 'var(--ms-fg-base)' }}>Chính sách POL-04:</strong> Bản nháp khuyến mãi do{' '}
            <strong style={{ color: 'var(--ms-brand)' }}>cửa hàng tự tài trợ 100%</strong> (ngân sách sàn{' '}
            <strong>0 ₫</strong>). Áp mã tự động tại checkout và gửi marketing hàng loạt đang được hoãn theo quyết định chính sách; voucher thuê bao vẫn quản lý riêng trong mục Gói dịch vụ.
          </p>
        </MercurContainer>

        <MercurContainer>
          <form
            onSubmit={handleCreate}
            data-testid="seller-promo-draft-form"
            className="p-5 space-y-4 text-[13px]"
          >
            <h2
              className="flex items-center gap-2 text-[14px] font-semibold"
              style={{ color: 'var(--ms-fg-base)' }}
            >
              <Plus className="h-4 w-4" style={{ color: 'var(--ms-brand)' }} /> Tạo bản nháp khuyến mãi mới
            </h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label
                  htmlFor="promo-code"
                  className="mb-1 block text-[12px] font-medium"
                  style={{ color: 'var(--ms-fg-base)' }}
                >
                  Mã bản nháp
                </label>
                <input
                  id="promo-code"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="CHOXANH10"
                  required
                  className="h-9 w-full rounded-md border px-3 font-mono text-[13px] uppercase"
                  style={{
                    borderColor: 'var(--ms-border-base)',
                    backgroundColor: 'var(--ms-bg-field)',
                    color: 'var(--ms-fg-base)',
                  }}
                />
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor="promo-title"
                  className="mb-1 block text-[12px] font-medium"
                  style={{ color: 'var(--ms-fg-base)' }}
                >
                  Tên chương trình
                </label>
                <input
                  id="promo-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Giảm 10% đơn thực phẩm cuối tuần"
                  required
                  className="h-9 w-full rounded-md border px-3 text-[13px]"
                  style={{
                    borderColor: 'var(--ms-border-base)',
                    backgroundColor: 'var(--ms-bg-field)',
                    color: 'var(--ms-fg-base)',
                  }}
                />
              </div>
              <div>
                <label
                  htmlFor="promo-type"
                  className="mb-1 block text-[12px] font-medium"
                  style={{ color: 'var(--ms-fg-base)' }}
                >
                  Hình thức giảm
                </label>
                <select
                  id="promo-type"
                  value={discountType}
                  onChange={(e) => setDiscountType(e.target.value as 'PERCENT' | 'FIXED_VND')}
                  className="h-9 w-full rounded-md border px-3 text-[13px]"
                  style={{
                    borderColor: 'var(--ms-border-base)',
                    backgroundColor: 'var(--ms-bg-field)',
                    color: 'var(--ms-fg-base)',
                  }}
                >
                  <option value="PERCENT">Phần trăm (%)</option>
                  <option value="FIXED_VND">Số tiền cố định (₫)</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="promo-val"
                  className="mb-1 block text-[12px] font-medium"
                  style={{ color: 'var(--ms-fg-base)' }}
                >
                  Mức giảm
                </label>
                <input
                  id="promo-val"
                  type="number"
                  min={1}
                  value={discountValue}
                  onChange={(e) => setDiscountValue(e.target.value)}
                  required
                  className="h-9 w-full rounded-md border px-3 text-[13px]"
                  style={{
                    borderColor: 'var(--ms-border-base)',
                    backgroundColor: 'var(--ms-bg-field)',
                    color: 'var(--ms-fg-base)',
                  }}
                />
              </div>
              <div>
                <label
                  htmlFor="promo-min"
                  className="mb-1 block text-[12px] font-medium"
                  style={{ color: 'var(--ms-fg-base)' }}
                >
                  Đơn tối thiểu (₫)
                </label>
                <input
                  id="promo-min"
                  type="number"
                  min={0}
                  value={minOrderVnd}
                  onChange={(e) => setMinOrderVnd(e.target.value)}
                  className="h-9 w-full rounded-md border px-3 text-[13px]"
                  style={{
                    borderColor: 'var(--ms-border-base)',
                    backgroundColor: 'var(--ms-bg-field)',
                    color: 'var(--ms-fg-base)',
                  }}
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={saving}
              data-testid="seller-promo-save-btn"
              className="inline-flex h-9 items-center gap-1.5 rounded-md px-4 text-[13px] font-medium text-white disabled:opacity-50"
              style={{ backgroundColor: 'var(--ms-brand)' }}
            >
              <Tag className="h-3.5 w-3.5" />
              <span>{saving ? 'Đang lưu...' : 'Lưu bản nháp khuyến mãi'}</span>
            </button>
          </form>
        </MercurContainer>

        <MercurContainer>
          <div
            className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3.5"
            style={{ borderColor: 'var(--ms-border-base)' }}
          >
            <h2 className="text-[14px] font-semibold" style={{ color: 'var(--ms-fg-base)' }}>
              Bản nháp đã lưu ({filtered.length})
            </h2>
            <div className="relative w-full max-w-xs">
              <MagnifyingGlass
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
                style={{ color: 'var(--ms-fg-muted)' }}
              />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Lọc theo mã hoặc tên chương trình..."
                className="h-8 w-full rounded-md border pl-8 pr-3 text-[12px]"
                style={{
                  borderColor: 'var(--ms-border-base)',
                  backgroundColor: 'var(--ms-bg-field)',
                  color: 'var(--ms-fg-base)',
                }}
              />
            </div>
          </div>

          {loading ? (
            <p className="p-6 text-[13px]" style={{ color: 'var(--ms-fg-subtle)' }}>
              Đang tải...
            </p>
          ) : filtered.length === 0 ? (
            <p className="p-6 text-[13px]" style={{ color: 'var(--ms-fg-subtle)' }}>
              Chưa có bản nháp khuyến mãi nào.
            </p>
          ) : (
            <div
              className="divide-y"
              style={{ borderColor: 'var(--ms-border-base)' }}
              data-testid="seller-promo-list"
            >
              {filtered.map((d) => (
                <div
                  key={d.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="rounded px-2 py-0.5 font-mono text-[12px] font-semibold"
                        style={{
                          backgroundColor: 'var(--ms-brand-subtle)',
                          color: 'var(--ms-brand)',
                        }}
                      >
                        {d.code}
                      </span>
                      <span className="text-[13px] font-semibold" style={{ color: 'var(--ms-fg-base)' }}>
                        {d.title}
                      </span>
                      <MercurBadge tone="neutral">Bản nháp · Chưa áp checkout</MercurBadge>
                    </div>
                    <p className="mt-1 text-[12px]" style={{ color: 'var(--ms-fg-subtle)' }}>
                      Giảm:{' '}
                      <strong style={{ color: 'var(--ms-fg-base)' }}>
                        {d.discountType === 'PERCENT'
                          ? `${d.discountValue}%`
                          : formatVnd(d.discountValue)}
                      </strong>{' '}
                      · Đơn tối thiểu: {formatVnd(d.minOrderVnd)} · Nguồn tài trợ: Cửa hàng (Ngân sách sàn 0 ₫)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDelete(d.id)}
                    className="inline-flex h-8 items-center gap-1 rounded-md border px-2.5 text-[12px] font-medium"
                    style={{
                      borderColor: 'var(--ms-tag-red-border)',
                      color: 'var(--ms-tag-red-text)',
                    }}
                  >
                    <Trash className="h-3.5 w-3.5" /> Xóa
                  </button>
                </div>
              ))}
            </div>
          )}
        </MercurContainer>
      </div>
    </SingleColumnPage>
  );
}
