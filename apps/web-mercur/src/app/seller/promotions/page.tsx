'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Tag, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { clientApi, formatVnd } from '@/lib/covie-api';
import { SellerWorkspaceFrame } from '@/components/workspace/SellerWorkspaceFrame';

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

function SellerPromotionsInner({ merchantId }: { merchantId: string }) {
  const [drafts, setDrafts] = useState<PromotionDraft[]>([]);
  const [loading, setLoading] = useState(true);
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [discountType, setDiscountType] = useState<'PERCENT' | 'FIXED_VND'>('PERCENT');
  const [discountValue, setDiscountValue] = useState('10');
  const [minOrderVnd, setMinOrderVnd] = useState('100000');
  const [saving, setSaving] = useState(false);

  const loadDrafts = useCallback(async () => {
    const res = await clientApi<PromotionDraft[]>(`/merchants/${merchantId}/promotion-drafts`);
    if (res.ok && Array.isArray(res.data)) {
      setDrafts(res.data);
    }
    setLoading(false);
  }, [merchantId]);

  useEffect(() => {
    let active = true;
    clientApi<PromotionDraft[]>(`/merchants/${merchantId}/promotion-drafts`).then((res) => {
      if (active && res.ok && Array.isArray(res.data)) setDrafts(res.data);
      if (active) setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [merchantId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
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
    await loadDrafts();
  };

  const handleDelete = async (draftId: string) => {
    const res = await clientApi(`/merchants/${merchantId}/promotion-drafts/${draftId}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      toast.error(res.error || 'Không thể xóa bản nháp.');
      return;
    }
    toast.success('Đã xóa bản nháp khuyến mãi.');
    await loadDrafts();
  };

  return (
    <div className="space-y-6" data-testid="seller-promotions-page">
      <div className="rounded-2xl border border-[#DEDAD1] bg-[#FAF8F4] p-4 text-[13px] text-[#555C54]">
        <strong className="text-[#252824]">Chính sách POL-04:</strong> Bản nháp khuyến mãi do{' '}
        <strong className="text-[#047857]">cửa hàng tự tài trợ 100%</strong> (ngân sách sàn{' '}
        <strong>0 ₫</strong>). Áp mã tự động tại checkout và gửi marketing hàng loạt đang được hoãn;
        voucher thuê bao vẫn quản lý riêng trong mục Gói dịch vụ.
      </div>

      <form
        onSubmit={handleCreate}
        data-testid="seller-promo-draft-form"
        className="rounded-2xl border border-[#DEDAD1] bg-white p-6 space-y-4 text-[13px]"
      >
        <h2 className="flex items-center gap-2 text-[16px] font-bold text-[#252824]">
          <Plus className="h-4 w-4 text-[#047857]" /> Tạo bản nháp khuyến mãi mới
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="promo-code" className="mb-1 block font-semibold text-[#252824]">
              Mã bản nháp
            </label>
            <input
              id="promo-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="CHOXANH10"
              required
              className="h-10 w-full rounded-xl border border-[#797F75] px-3 font-mono uppercase"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="promo-title" className="mb-1 block font-semibold text-[#252824]">
              Tên chương trình
            </label>
            <input
              id="promo-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Giảm 10% đơn thực phẩm cuối tuần"
              required
              className="h-10 w-full rounded-xl border border-[#797F75] px-3"
            />
          </div>
          <div>
            <label htmlFor="promo-type" className="mb-1 block font-semibold text-[#252824]">
              Hình thức giảm
            </label>
            <select
              id="promo-type"
              value={discountType}
              onChange={(e) => setDiscountType(e.target.value as 'PERCENT' | 'FIXED_VND')}
              className="h-10 w-full rounded-xl border border-[#797F75] bg-white px-3"
            >
              <option value="PERCENT">Phần trăm (%)</option>
              <option value="FIXED_VND">Số tiền cố định (₫)</option>
            </select>
          </div>
          <div>
            <label htmlFor="promo-val" className="mb-1 block font-semibold text-[#252824]">
              Mức giảm
            </label>
            <input
              id="promo-val"
              type="number"
              min={1}
              value={discountValue}
              onChange={(e) => setDiscountValue(e.target.value)}
              required
              className="h-10 w-full rounded-xl border border-[#797F75] px-3"
            />
          </div>
          <div>
            <label htmlFor="promo-min" className="mb-1 block font-semibold text-[#252824]">
              Đơn tối thiểu (₫)
            </label>
            <input
              id="promo-min"
              type="number"
              min={0}
              value={minOrderVnd}
              onChange={(e) => setMinOrderVnd(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#797F75] px-3"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={saving}
          data-testid="seller-promo-save-btn"
          className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#047857] px-5 font-semibold text-white hover:bg-[#065F46] disabled:opacity-50"
        >
          <Tag className="h-4 w-4" />
          <span>{saving ? 'Đang lưu...' : 'Lưu bản nháp khuyến mãi'}</span>
        </button>
      </form>

      <div className="rounded-2xl border border-[#DEDAD1] bg-white p-6">
        <h2 className="text-[16px] font-bold text-[#252824]">
          Bản nháp đã lưu ({drafts.length})
        </h2>
        {loading ? (
          <p className="mt-3 text-[13px] text-[#555C54]">Đang tải...</p>
        ) : drafts.length === 0 ? (
          <p className="mt-3 text-[13px] text-[#555C54]">Chưa có bản nháp khuyến mãi nào.</p>
        ) : (
          <div className="mt-4 divide-y divide-[#DEDAD1]" data-testid="seller-promo-list">
            {drafts.map((d) => (
              <div key={d.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-[#E6F3EB] px-2 py-0.5 font-mono text-[12px] font-bold text-[#047857]">
                      {d.code}
                    </span>
                    <span className="text-[14px] font-bold text-[#252824]">{d.title}</span>
                    <span className="rounded-full border border-[#DEDAD1] px-2 py-0.5 text-[11px] text-[#555C54]">
                      Bản nháp · Chưa áp checkout
                    </span>
                  </div>
                  <p className="mt-1 text-[12px] text-[#555C54]">
                    Giảm:{' '}
                    <strong>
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
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#ECC6BD] px-2.5 text-[12px] font-medium text-[#942F28] hover:bg-[#FCEBE7]"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Xóa
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function SellerPromotionsPage() {
  return (
    <SellerWorkspaceFrame
      title="Khuyến mãi cửa hàng (Bản nháp — POL-04)"
      subtitle="Soạn và lưu bản nháp chương trình khuyến mãi do cửa hàng tự tài trợ. Ngân sách sàn 0 ₫."
    >
      {(merchant) => <SellerPromotionsInner merchantId={merchant.id} />}
    </SellerWorkspaceFrame>
  );
}
