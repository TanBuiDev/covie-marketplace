'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CalendarClock, CheckCircle2, CreditCard, MapPin, ShieldCheck, Truck } from 'lucide-react';
import { toast } from 'sonner';
import { clientApi, formatVnd, getCartSubtotal } from '@/lib/covie-api';
import { useStorefront } from '@/components/enterprise/StorefrontContext';

interface SavedAddress {
  id: string;
  label?: string;
  recipientName?: string;
  phone?: string;
  addressText?: string;
}

interface CheckoutPreviewResponse {
  checkoutToken?: string;
  expiresAt?: string;
  subtotal?: number;
  shippingFee?: number | null;
  total?: number | null;
  knownTotal?: number;
  currency?: string;
  fulfillmentMethod?: string;
}

type FulfillmentOption = 'PICKUP' | 'SELLER_DELIVERY' | 'SERVICE';
type PaymentOption = 'COD' | 'BANK_TRANSFER_NEGOTIATED';

export default function CheckoutPage() {
  const router = useRouter();
  const { user, carts, refreshCarts } = useStorefront();

  const [selectedCartId, setSelectedCartId] = useState<string>('');
  const [fulfillmentMethod, setFulfillmentMethod] = useState<FulfillmentOption>('SELLER_DELIVERY');
  const [paymentMethod, setPaymentMethod] = useState<PaymentOption>('COD');
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>('');
  const [preview, setPreview] = useState<CheckoutPreviewResponse | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const selectedCart = useMemo(
    () => carts.find((c) => c.id === selectedCartId) || carts[0] || null,
    [carts, selectedCartId]
  );

  const isServiceCart = selectedCart?.cartType === 'SERVICE';
  const effectiveFulfillment: FulfillmentOption = isServiceCart
    ? 'SERVICE'
    : fulfillmentMethod === 'SERVICE'
    ? 'SELLER_DELIVERY'
    : fulfillmentMethod;

  useEffect(() => {
    if (!user) return;
    let active = true;
    clientApi<SavedAddress[]>('/me/addresses').then((res) => {
      if (!active) return;
      if (res.ok && Array.isArray(res.data)) {
        setAddresses(res.data);
        if (res.data[0]?.id) setSelectedAddressId(res.data[0].id);
      }
    });
    return () => {
      active = false;
    };
  }, [user]);

  const needsAddress = effectiveFulfillment === 'SELLER_DELIVERY' || effectiveFulfillment === 'SERVICE';

  const handlePreview = async () => {
    if (!selectedCart) return;
    setPreviewError(null);
    setBusy(true);
    const res = await clientApi<CheckoutPreviewResponse>('/checkouts/preview', {
      method: 'POST',
      body: {
        source: { type: 'CART', cartId: selectedCart.id },
        fulfillmentMethod: effectiveFulfillment,
        addressId: needsAddress ? selectedAddressId || undefined : undefined,
        paymentMethod,
      },
    });
    setBusy(false);
    if (!res.ok || !res.data) {
      const msg = res.error || 'Không thể tính báo giá thanh toán. Vui lòng kiểm tra hình thức nhận hàng hoặc địa chỉ.';
      setPreviewError(msg);
      toast.error(msg);
      return;
    }
    setPreview(res.data);
    toast.success('Đã xác nhận báo giá đơn hàng.');
  };

  const handleCommit = async () => {
    if (!preview?.checkoutToken) {
      toast.error('Vui lòng nhấn "Tính tổng & xác nhận báo giá" trước.');
      return;
    }
    setBusy(true);
    const res = await clientApi('/checkouts/commit', {
      method: 'POST',
      body: { checkoutToken: preview.checkoutToken },
    });
    setBusy(false);
    if (!res.ok) {
      const msg = res.error || 'Đặt hàng thất bại. Vui lòng thử lại.';
      setPreviewError(msg);
      toast.error(msg);
      return;
    }
    await refreshCarts();
    toast.success('Đặt hàng thành công!');
    router.push('/orders');
  };

  if (!user) {
    return (
      <main id="main-content" className="mercur-container py-16 text-center">
        <h1 className="text-[26px] font-bold text-[#111827]">Đăng nhập để thanh toán</h1>
        <Link
          href="/login?next=/checkout"
          className="mt-5 inline-flex h-11 items-center rounded-full bg-[#111827] px-6 text-[14px] font-semibold text-white"
        >
          Đăng nhập
        </Link>
      </main>
    );
  }

  return (
    <main id="main-content" className="mercur-container py-8">
      <h1 className="text-[30px] font-bold tracking-[-0.025em] text-[#111827]">
        Thanh toán đơn hàng
      </h1>

      {carts.length === 0 ? (
        <div className="mt-6 rounded-2xl bg-[#F8F9FB] p-10 text-center">
          <p className="text-[15px] text-[#6B7280]">Giỏ hàng hiện đang trống.</p>
          <Link
            href="/categories"
            className="mt-4 inline-flex h-10 items-center rounded-full bg-[#F5A600] px-6 text-[14px] font-bold text-[#111827]"
          >
            Quay lại mua sắm
          </Link>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            {/* Step 1: Select Cart */}
            <section className="rounded-[22px] border border-[#E5E7EB] bg-white p-6">
              <h2 className="text-[16px] font-bold text-[#111827]">1. Chọn giỏ thanh toán</h2>
              <div className="mt-3 space-y-2">
                {carts.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setSelectedCartId(c.id);
                      setPreview(null);
                      setPreviewError(null);
                    }}
                    className={`flex w-full items-center justify-between rounded-xl px-4 py-3 text-left transition-colors duration-150 ${
                      selectedCart?.id === c.id
                        ? 'border-2 border-[#111827] bg-white font-bold'
                        : 'border border-[#E5E7EB] hover:border-[#9CA3AF]'
                    }`}
                  >
                    <span>
                      {c.merchantName || (c.cartType === 'SERVICE' ? 'Giỏ dịch vụ CoVie' : 'Giỏ cửa hàng CoVie')} ({c.items.length} món)
                    </span>
                    <span className="tabular-nums">{formatVnd(getCartSubtotal(c))}</span>
                  </button>
                ))}
              </div>
            </section>

            {/* Step 2: Fulfillment & Address */}
            <section className="rounded-[22px] border border-[#E5E7EB] bg-white p-6">
              <h2 className="flex items-center gap-2 text-[16px] font-bold text-[#111827]">
                {isServiceCart ? (
                  <CalendarClock className="h-5 w-5 text-[#4F46E5]" aria-hidden="true" />
                ) : (
                  <Truck className="h-5 w-5 text-[#4F46E5]" aria-hidden="true" />
                )}
                <span>2. {isServiceCart ? 'Địa chỉ & phương thức thực hiện dịch vụ' : 'Hình thức nhận hàng'}</span>
              </h2>

              {isServiceCart ? (
                <div className="mt-3 rounded-xl border-2 border-[#111827] bg-white px-4 py-3 text-[14px] font-bold text-[#111827]">
                  Thực hiện dịch vụ tận nơi theo địa chỉ đã chọn
                </div>
              ) : (
                <div className="mt-3 grid grid-cols-2 gap-3" role="radiogroup" aria-label="Hình thức nhận hàng">
                  {[
                    { id: 'SELLER_DELIVERY', label: 'Cửa hàng giao tận nơi' },
                    { id: 'PICKUP', label: 'Tự đến lấy tại cửa hàng' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={effectiveFulfillment === opt.id}
                      onClick={() => {
                        setFulfillmentMethod(opt.id as FulfillmentOption);
                        setPreview(null);
                        setPreviewError(null);
                      }}
                      className={`rounded-xl px-4 py-3 text-left text-[14px] transition-colors duration-150 ${
                        effectiveFulfillment === opt.id
                          ? 'border-2 border-[#111827] font-bold text-[#111827]'
                          : 'border border-[#E5E7EB] text-[#4B5563]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}

              {needsAddress && (
                <div className="mt-4">
                  <label
                    htmlFor="checkout-address"
                    className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold text-[#374151]"
                  >
                    <MapPin className="h-4 w-4 text-[#4F46E5]" aria-hidden="true" />
                    <span>Địa chỉ đã lưu</span>
                  </label>
                  {addresses.length > 0 ? (
                    <select
                      id="checkout-address"
                      value={selectedAddressId}
                      onChange={(e) => {
                        setSelectedAddressId(e.target.value);
                        setPreview(null);
                      }}
                      className="h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#F8F9FB] px-3 text-[14px]"
                    >
                      {addresses.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.label || a.recipientName || 'Địa chỉ'} — {a.addressText}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <p className="rounded-xl bg-[#F8F9FB] px-3.5 py-2.5 text-[13px] text-[#6B7280]">
                      Tài khoản chưa có địa chỉ đã lưu. Bạn có thể thêm địa chỉ tại{' '}
                      <Link href="/account#addresses" className="font-semibold text-[#4F46E5] underline">
                        Quản lý địa chỉ
                      </Link>
                      {!isServiceCart ? ' hoặc chọn Tự đến lấy tại cửa hàng.' : '.'}
                    </p>
                  )}
                </div>
              )}
            </section>

            {/* Step 3: Payment */}
            <section className="rounded-[22px] border border-[#E5E7EB] bg-white p-6">
              <h2 className="flex items-center gap-2 text-[16px] font-bold text-[#111827]">
                <CreditCard className="h-5 w-5 text-[#4F46E5]" aria-hidden="true" />
                <span>3. Phương thức thanh toán</span>
              </h2>
              <div className="mt-3 grid grid-cols-2 gap-3" role="radiogroup" aria-label="Phương thức thanh toán">
                {[
                  { id: 'COD', label: 'Thanh toán khi nhận / hoàn tất (COD)' },
                  { id: 'BANK_TRANSFER_NEGOTIATED', label: 'Chuyển khoản thỏa thuận' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={paymentMethod === opt.id}
                    onClick={() => {
                      setPaymentMethod(opt.id as PaymentOption);
                      setPreview(null);
                    }}
                    className={`rounded-xl px-4 py-3 text-left text-[14px] transition-colors duration-150 ${
                      paymentMethod === opt.id
                        ? 'border-2 border-[#111827] font-bold text-[#111827]'
                        : 'border border-[#E5E7EB] text-[#4B5563]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </section>
          </div>

          {/* Right Summary & Commit */}
          <aside className="rounded-[22px] border border-[#E5E7EB] bg-[#F8F9FB] p-6 lg:sticky lg:top-[164px] lg:col-span-5">
            <h2 className="text-[18px] font-bold text-[#111827]">Xác nhận thanh toán</h2>
            <p className="mt-1 text-[13px] text-[#6B7280]">
              Kiểm tra tổng tiền và phí giao nhận theo khu vực trước khi xác nhận đặt đơn.
            </p>

            {previewError && (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-700"
              >
                {previewError}
              </div>
            )}

            {preview && (
              <div className="mt-5 space-y-2.5 rounded-2xl bg-white p-4 text-[14px]" data-testid="checkout-preview-summary">
                <div className="flex justify-between text-[#4B5563]">
                  <span>Tiền hàng / dịch vụ</span>
                  <span className="font-semibold tabular-nums text-[#111827]">
                    {formatVnd(preview.subtotal)}
                  </span>
                </div>
                <div className="flex justify-between text-[#4B5563]">
                  <span>Phí giao nhận</span>
                  <span className="font-semibold tabular-nums text-[#111827]">
                    {preview.shippingFee != null ? formatVnd(preview.shippingFee) : 'Thỏa thuận theo khu vực'}
                  </span>
                </div>
                <div className="flex justify-between border-t border-[#E5E7EB] pt-3 text-[18px] font-extrabold tabular-nums text-[#111827]">
                  <span>Tổng thanh toán</span>
                  <span>{formatVnd(preview.total ?? preview.knownTotal ?? preview.subtotal)}</span>
                </div>
              </div>
            )}

            <div className="mt-6 space-y-3">
              <button
                type="button"
                disabled={busy}
                onClick={handlePreview}
                data-testid="checkout-preview-btn"
                className="flex h-11 w-full items-center justify-center rounded-full border border-[#111827] bg-white text-[14px] font-semibold text-[#111827] transition-colors duration-150 hover:bg-[#111827] hover:text-white disabled:opacity-50"
              >
                {busy ? 'Đang xử lý...' : 'Tính tổng & xác nhận báo giá'}
              </button>

              <button
                type="button"
                disabled={busy || !preview?.checkoutToken}
                onClick={handleCommit}
                data-testid="checkout-commit-btn"
                className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#F5A600] text-[15px] font-bold text-[#111827] transition-colors duration-150 hover:bg-[#E09600] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>Đặt hàng ngay</span>
              </button>
            </div>

            <div className="mt-4 flex items-center gap-2 text-[12px] text-[#6B7280]">
              <ShieldCheck className="h-4 w-4 text-[#4F46E5]" aria-hidden="true" />
              <span>Thông tin đơn hàng được xác thực minh bạch và bảo vệ bởi chính sách CoVie.</span>
            </div>
          </aside>
        </div>
      )}
    </main>
  );
}
