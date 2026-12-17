'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Megaphone, Plus, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import {
  clientApi,
  CovieCategory,
  DEFAULT_LOCATION,
  getCanonicalRootCategories,
} from '@/lib/covie-api';
import { useStorefront } from '@/components/enterprise/StorefrontContext';

interface NeedRequestItem {
  id: string;
  title: string;
  description?: string;
  type: string;
  status: string;
  responseCount?: number;
  createdAt?: string;
}

export default function NeedsPage() {
  const { user, isAuthLoading } = useStorefront();
  const [needs, setNeeds] = useState<NeedRequestItem[]>([]);
  const [categories, setCategories] = useState<CovieCategory[]>([]);
  const [loading, setLoading] = useState(true);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState<'PRODUCT' | 'SERVICE'>('PRODUCT');
  const [categoryId, setCategoryId] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    clientApi<CovieCategory[]>('/categories').then((res) => {
      if (res.ok && Array.isArray(res.data)) {
        const clean = getCanonicalRootCategories(res.data);
        setCategories(clean);
        if (clean[0]?.id) setCategoryId(clean[0].id);
      }
    });
  }, []);

  const loadNeeds = async () => {
    if (!user) return;
    setLoading(true);
    const res = await clientApi<{ items?: NeedRequestItem[] } | NeedRequestItem[]>(
      '/me/need-requests'
    );
    if (res.ok && res.data) {
      setNeeds(Array.isArray(res.data) ? res.data : res.data.items || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    if (!user) return;
    let active = true;
    clientApi<{ items?: NeedRequestItem[] } | NeedRequestItem[]>('/me/need-requests').then((res) => {
      if (!active) return;
      if (res.ok && res.data) {
        setNeeds(Array.isArray(res.data) ? res.data : res.data.items || []);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [user]);

  const handleCreateNeed = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!user) {
      toast.info('Vui lòng đăng nhập để đăng nhu cầu tìm mua.');
      return;
    }
    if (title.trim().length < 5) {
      setFormError('Vui lòng mô tả nhu cầu tối thiểu 5 ký tự để cửa hàng dễ báo giá.');
      return;
    }
    if (!categoryId) {
      setFormError('Vui lòng chọn danh mục phù hợp.');
      return;
    }

    setSubmitting(true);
    const expiresAt = new Date(Date.now() + 72 * 3600 * 1000).toISOString();
    const res = await clientApi('/me/need-requests', {
      method: 'POST',
      body: {
        type,
        categoryId,
        title: title.trim(),
        queryText: title.trim(),
        description: description.trim() || undefined,
        requestedQuantity: 1,
        lat: DEFAULT_LOCATION.lat,
        lng: DEFAULT_LOCATION.lng,
        radiusMeters: 15000,
        expiresAt,
      },
    });
    setSubmitting(false);

    if (!res.ok) {
      // Preserve form fields when validation or server fails
      const msg = res.error || 'Không thể gửi nhu cầu lúc này. Vui lòng thử lại.';
      setFormError(msg);
      toast.error(msg);
      return;
    }

    toast.success('Đã đăng nhu cầu! Cửa hàng phù hợp gần bạn sẽ gửi báo giá.');
    setTitle('');
    setDescription('');
    await loadNeeds();
  };

  return (
    <main id="main-content" className="mercur-container py-8">
      <div className="max-w-2xl">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E6F3EB] px-3 py-1 text-[12px] font-semibold text-[#047857]">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          CoVie Need Marketplace
        </span>
        <h1 className="mt-3 text-[32px] font-bold tracking-[-0.025em] text-[#252824] sm:text-[36px]">
          Đăng nhu cầu tìm mua &amp; nhận báo giá nhanh
        </h1>
        <p className="mt-2 text-[15px] text-[#555C54]">
          Mô tả sản phẩm hoặc dịch vụ bạn cần — các cửa hàng đã xác minh trong khu vực sẽ gửi báo giá trực tiếp cho bạn.
        </p>
      </div>

      {/* Clear separation between Guest State (single focused CTA) vs Authenticated State */}
      {isAuthLoading ? (
        <div className="mt-8 rounded-[22px] bg-[#FAF8F4] p-12 text-center text-[14px] text-[#555C54]">
          Đang kiểm tra tài khoản...
        </div>
      ) : !user ? (
        <section
          data-testid="needs-guest-card"
          className="mt-8 max-w-xl rounded-[24px] border border-[#DEDAD1] bg-[#FAF8F4] p-8"
        >
          <Megaphone className="h-10 w-10 text-[#047857]" aria-hidden="true" />
          <h2 className="mt-4 text-[20px] font-bold text-[#252824]">
            Đăng nhập để đăng nhu cầu và nhận báo giá
          </h2>
          <p className="mt-2 text-[14px] leading-relaxed text-[#555C54]">
            Sau khi đăng nhập, bạn có thể tạo yêu cầu tìm sản phẩm hoặc dịch vụ và so sánh báo giá trực tiếp từ các cửa hàng xung quanh.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link
              href="/login?next=/needs"
              className="covie-btn-primary inline-flex h-11 items-center gap-2 rounded-full bg-[#047857] px-6 text-[14px] font-semibold text-white transition-colors duration-150 hover:bg-[#065F46] active:bg-[#064E3B]"
            >
              <span>Đăng nhập để tạo yêu cầu</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/categories"
              className="inline-flex h-11 items-center rounded-full border border-[#797F75] bg-white px-5 text-[14px] font-semibold text-[#252824] hover:bg-[#F1EEE8]"
            >
              Xem mặt hàng có sẵn
            </Link>
          </div>
        </section>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Creation Form */}
          <section className="rounded-[22px] border border-[#DEDAD1] bg-white p-6 lg:col-span-5">
            <h2 className="flex items-center gap-2 text-[17px] font-bold text-[#252824]">
              <Plus className="h-5 w-5 text-[#047857]" aria-hidden="true" />
              <span>Tạo yêu cầu mới</span>
            </h2>

            {formError && (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-[#ECC6BD] bg-[#FCEBE7] px-3.5 py-2.5 text-[13px] font-medium text-[#942F28]"
              >
                {formError}
              </div>
            )}

            <form onSubmit={handleCreateNeed} className="mt-5 space-y-4">
              <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Loại nhu cầu">
                {(['PRODUCT', 'SERVICE'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    role="radio"
                    aria-checked={type === t}
                    onClick={() => setType(t)}
                    className={`h-10 rounded-xl text-[13px] font-semibold transition-colors duration-150 ${
                      type === t
                        ? 'border-2 border-[#047857] bg-[#E6F3EB]/60 text-[#047857]'
                        : 'border border-[#DEDAD1] bg-[#FAF8F4] text-[#555C54]'
                    }`}
                  >
                    {t === 'PRODUCT' ? 'Tìm sản phẩm' : 'Tìm dịch vụ'}
                  </button>
                ))}
              </div>

              <div>
                <label htmlFor="need-category" className="mb-1 block text-[13px] font-semibold text-[#252824]">
                  Danh mục
                </label>
                <select
                  id="need-category"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="h-11 w-full rounded-xl border border-[#797F75] bg-[#FAF8F4] px-3 text-[14px]"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="need-title" className="mb-1 block text-[13px] font-semibold text-[#252824]">
                  Bạn đang cần tìm gì?
                </label>
                <input
                  id="need-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="VD: Cần 5kg cam sành tươi giao chiều nay"
                  className="h-11 w-full rounded-xl border border-[#797F75] bg-[#FAF8F4] px-4 text-[14px] focus:border-[#047857] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="need-desc" className="mb-1 block text-[13px] font-semibold text-[#252824]">
                  Mô tả chi tiết (không bắt buộc)
                </label>
                <textarea
                  id="need-desc"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ghi chú thêm về ngân sách, thời gian giao hoặc yêu cầu chất lượng..."
                  className="w-full rounded-xl border border-[#797F75] bg-[#FAF8F4] p-3 text-[14px] focus:border-[#047857] focus:bg-white focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                data-testid="need-submit-btn"
                className="flex h-12 w-full items-center justify-center rounded-full bg-[#047857] text-[14px] font-semibold text-white transition-colors duration-150 hover:bg-[#065F46] disabled:opacity-50"
              >
                {submitting ? 'Đang gửi...' : 'Đăng nhu cầu ngay'}
              </button>
            </form>
          </section>

          {/* Authenticated User's Needs List */}
          <section className="lg:col-span-7">
            <h2 className="mb-4 text-[18px] font-bold text-[#252824]">
              Yêu cầu gần đây của bạn ({needs.length})
            </h2>

            {loading ? (
              <div className="rounded-2xl bg-[#FAF8F4] p-8 text-center text-[14px] text-[#555C54]">
                Đang tải danh sách yêu cầu...
              </div>
            ) : needs.length === 0 ? (
              <div className="rounded-[22px] bg-[#FAF8F4] px-6 py-14 text-center">
                <Megaphone className="mx-auto mb-3 h-10 w-10 text-[#555C54]" aria-hidden="true" />
                <p className="text-[15px] font-semibold text-[#252824]">Chưa có yêu cầu nào</p>
                <p className="mt-1 text-[13px] text-[#555C54]">
                  Điền biểu mẫu để gửi nhu cầu đầu tiên tới các cửa hàng trong khu vực.
                </p>
              </div>
            ) : (
              <div className="space-y-3.5" data-testid="needs-list">
                {needs.map((n) => (
                  <Link
                    key={n.id}
                    href={`/needs/${n.id}`}
                    data-testid={`need-card-${n.id}`}
                    className="group block rounded-2xl border border-[#DEDAD1] bg-white p-5 transition-colors hover:border-[#86C9A5] hover:bg-[#FAF8F4]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-[15px] font-bold text-[#252824] group-hover:text-[#047857]">
                        {n.title}
                      </h3>
                      <span className="rounded-full bg-[#E6F3EB] px-3 py-0.5 text-[11px] font-semibold text-[#047857]">
                        {n.status}
                      </span>
                    </div>
                    {n.description && (
                      <p className="mt-1.5 text-[14px] text-[#555C54]">{n.description}</p>
                    )}
                    <div className="mt-2.5 flex items-center justify-between text-[12px]">
                      <span className="font-medium text-[#555C54]">
                        {typeof n.responseCount === 'number'
                          ? `Báo giá đã nhận: ${n.responseCount}`
                          : 'Đang mở tiếp nhận báo giá'}
                      </span>
                      <span className="font-semibold text-[#047857]">Xem chi tiết &amp; báo giá →</span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
