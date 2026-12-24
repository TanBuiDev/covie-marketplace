'use client';

import {CheckoutOffers,Saved} from '@/components/deals/offers'
import type {Saving} from '@/lib/deals'
import {SlotPicker,stamp} from "@/components/appointments/booking"
import React, { useCallback,Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Truck,
} from 'lucide-react';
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
  checkoutToken: string;
  expiresAt?: string;
  promotion?:Saving;
  subtotal?: number;
  shippingFee?: number | null;
  total?: number | null;
  knownTotal?: number;
  shippingFeePending?: boolean;
}

interface CommitOrderResponse {
  id?: string;
  orderId?: string;
  order?: { id?: string };
}

type FulfillmentOption = 'SELLER_DELIVERY' | 'PICKUP' | 'SERVICE';
type PaymentOption = 'COD' | 'BANK_TRANSFER_NEGOTIATED';

function CheckoutInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, carts, refreshCarts } = useStorefront();

  const needRequestId = searchParams.get('needRequestId');
  const needResponseItemId = searchParams.get('needResponseItemId');
  const isNeedCheckout = Boolean(needRequestId && needResponseItemId);

  const [selectedCartId, setSelectedCartId] = useState<string>('');
  const [fulfillmentMethod, setFulfillmentMethod] = useState<FulfillmentOption>('SELLER_DELIVERY');
  const [paymentMethod, setPaymentMethod] = useState<PaymentOption>('COD');
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>('');
  const [code,voucher]=useState('');
  const [quote, setQuote] = useState<{ key: string; data: CheckoutPreviewResponse } | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [quoteExpired, setQuoteExpired] = useState(false);
  const [busy, setBusy] = useState(false);
  const [appointment,setAppointment]=useState({start:'',required:true})
 const [refreshSlots,refresh]=useState(0)
 const slotChange=useCallback((start:string,required:boolean)=>{
 setAppointment(old=>old.start===start&&old.required===required?old:{start,required})
 },[])
  // Guard against double-click submitting checkout commit twice
  const submittingRef = useRef(false);

  const selectedCart = useMemo(
    () => carts.find((c) => c.id === selectedCartId) || carts[0] || null,
    [carts, selectedCartId]
  );

  const isServiceCart = !isNeedCheckout && selectedCart?.cartType === 'SERVICE';
  const needTime=isServiceCart&&appointment.required&&!appointment.start
  const savedSlot=useMemo(()=>{
    if(!isServiceCart||typeof window==='undefined')return undefined
    try{
     const pref=JSON.parse(sessionStorage.getItem('covie_service_schedule_pref')||'null')
     return pref?.start&&Number.isFinite(Date.parse(pref.start))&&selectedCart?.items.some(i=>i.locationVariantId===pref.offer)?String(pref.start):undefined
    }catch{return undefined}
  },[isServiceCart,selectedCart])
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

  const needsAddress =
    effectiveFulfillment === 'SELLER_DELIVERY' || effectiveFulfillment === 'SERVICE';

  const previewBody = {
    source: isNeedCheckout
      ? { type: 'NEED_REQUEST', needRequestId, needResponseItemId }
      : { type: 'CART', cartId: selectedCart?.id },
    voucherCode: !isNeedCheckout && code ? code : undefined,
    fulfillmentMethod: effectiveFulfillment,
    addressId: needsAddress ? selectedAddressId || undefined : undefined,
    paymentMethod,
  };
  // Only the quote for the currently displayed order may enable its commit button.
  const quoteKey = JSON.stringify([
    user?.id ?? user?.userId, isNeedCheckout ? null : selectedCart?.version,
    previewBody, isServiceCart ? appointment.start : null,
  ]);
  const quoteVersion = useRef(0);
  useLayoutEffect(() => {
    quoteVersion.current += 1;
  }, [quoteKey]);
  const preview = quote?.key === quoteKey ? quote.data : null;

  const handlePreview = async () => {
    if (!isNeedCheckout && !selectedCart) return;
    if (submittingRef.current) return;
    submittingRef.current = true;
    setPreviewError(null);
    setQuoteExpired(false);
    setBusy(true);

    const version = quoteVersion.current;
    setQuote(null);
    const res = await clientApi<CheckoutPreviewResponse>('/checkouts/preview', {
      method: 'POST',
      body: previewBody,
    });
    setBusy(false);
    submittingRef.current = false;
    if (version !== quoteVersion.current) return;

    if (!res.ok || !res.data) {
      const msg =
        res.error ||
        'Không thể tính báo giá thanh toán. Vui lòng kiểm tra hình thức nhận hàng hoặc địa chỉ.';
      setPreviewError(msg);
      toast.error(msg);
      return;
    }
    setQuote({ key: quoteKey, data: res.data });
    toast.success('Đã xác nhận báo giá đơn hàng.');
  };

  const handleCommit = async () => {
    if (!preview?.checkoutToken) {
      toast.error('Vui lòng nhấn "Tính tổng & xác nhận báo giá" trước.');
      return;
    }
    if (submittingRef.current) return;
    submittingRef.current = true;
    setBusy(true);
    setPreviewError(null);

    const res = await clientApi<CommitOrderResponse>('/checkouts/commit', {
      method: 'POST',
      headers: {
        'Idempotency-Key': `checkout-${preview.checkoutToken.slice(0, 48)}`,
      },
      body: { checkoutToken: preview.checkoutToken,appointmentStart:isServiceCart&&appointment.start?appointment.start:undefined },
    });
    setBusy(false);
    submittingRef.current = false;

    if (!res.ok) {
      const msg = res.error || 'Đặt hàng thất bại. Vui lòng tính lại báo giá và thử lại.';
      if (res.status === 409 || res.status === 410 || res.status === 422) {
        setQuoteExpired(true);refresh(i=>i+1);
        setQuote(null);
      }
      setPreviewError(msg);
      toast.error(msg);
      return;
    }

    if(isServiceCart){try{sessionStorage.removeItem('covie_service_schedule_pref')}catch{/* No stored preference. */}}
    await refreshCarts();
    const createdOrderId = res.data?.id || res.data?.orderId || res.data?.order?.id;
    toast.success('Đặt hàng thành công!');
    if (createdOrderId) {
      router.replace(`/checkout/success/${createdOrderId}`);
    } else {
      router.replace('/orders');
    }
  };

  if (!user) {
    return (
      <main id="main-content" className="mercur-container py-16 text-center">
        <h1 className="text-[26px] font-bold text-[#252824]">Đăng nhập để thanh toán</h1>
        <Link
          href="/login?next=/checkout"
          className="mt-5 inline-flex h-11 items-center rounded-full bg-[#047857] px-6 text-[14px] font-semibold text-white hover:bg-[#065F46]"
        >
          Đăng nhập
        </Link>
      </main>
    );
  }

  return (
    <main id="main-content" className="mercur-container py-8">
      <h1 className="text-[28px] font-bold tracking-[-0.025em] text-[#252824]">
        Thanh toán đơn hàng
      </h1>

      {!isNeedCheckout && carts.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-[#DEDAD1] bg-[#FAF8F4] p-10 text-center">
          <p className="text-[15px] text-[#555C54]">Giỏ hàng hiện đang trống.</p>
          <Link
            href="/categories"
            className="mt-4 inline-flex h-11 items-center rounded-full bg-[#047857] px-6 text-[14px] font-semibold text-white hover:bg-[#065F46]"
          >
            Quay lại mua sắm
          </Link>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            {/* Step 1: Select Cart or Need Quote */}
            <section className="rounded-[22px] border border-[#DEDAD1] bg-white p-6">
              <h2 className="text-[16px] font-bold text-[#252824]">
                {isNeedCheckout ? '1. Đơn từ báo giá nhu cầu' : '1. Chọn giỏ thanh toán'}
              </h2>
              {isNeedCheckout ? (
                <div className="mt-3 rounded-xl border border-[#86C9A5] bg-[#E6F3EB] px-4 py-3 text-[14px] font-medium text-[#047857]">
                  Thanh toán trực tiếp từ báo giá bạn đã chọn cho nhu cầu tìm mua.
                </div>
              ) : (
                <div className="mt-3 space-y-2">
                  {carts.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setSelectedCartId(c.id);voucher('');
                        setQuote(null);
                        setPreviewError(null);
                        setQuoteExpired(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-xl px-4 py-3 text-left transition-colors duration-150 ${
                        selectedCart?.id === c.id
                          ? 'border-2 border-[#047857] bg-[#E6F3EB]/50 font-bold text-[#252824]'
                          : 'border border-[#DEDAD1] text-[#252824] hover:border-[#797F75]'
                      }`}
                    >
                      <span>
                        {c.merchantName ||
                          (c.cartType === 'SERVICE' ? 'Giỏ dịch vụ CoVie' : 'Giỏ cửa hàng CoVie')}{' '}
                        ({c.items.length} món)
                      </span>
                      <span className="tabular-nums">{formatVnd(getCartSubtotal(c))}</span>
                    </button>
                  ))}
                </div>
              )}
            </section>

            {/* Step 2: Fulfillment & Address */}
            <section className="rounded-[22px] border border-[#DEDAD1] bg-white p-6">
              <h2 className="flex items-center gap-2 text-[16px] font-bold text-[#252824]">
                {isServiceCart ? (
                  <CalendarClock className="h-5 w-5 text-[#047857]" aria-hidden="true" />
                ) : (
                  <Truck className="h-5 w-5 text-[#047857]" aria-hidden="true" />
                )}
                <span>
                  2. {isServiceCart ? 'Địa chỉ và giờ hẹn' : 'Hình thức nhận hàng'}
                </span>
              </h2>

              {isServiceCart ? (
                <div className="mt-3 space-y-2.5">
                  <div className="rounded-xl border-2 border-[#047857] bg-[#E6F3EB]/50 px-4 py-3 text-[14px] font-semibold text-[#252824]">
                    Thực hiện dịch vụ tận nơi theo địa chỉ đã chọn
                  </div>
                  {selectedCart?.merchantLocationId&&<SlotPicker key={selectedCart.id} location={selectedCart.merchantLocationId} onChange={slotChange} initial={savedSlot} refresh={refreshSlots}/>}
                </div>
              ) : (
                <div
                  className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2"
                  role="radiogroup"
                  aria-label="Hình thức nhận hàng"
                >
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
                        setQuote(null);
                        setPreviewError(null);
                        setQuoteExpired(false);
                      }}
                      className={`min-h-[48px] rounded-xl px-4 py-3 text-left text-[14px] transition-colors duration-150 ${
                        effectiveFulfillment === opt.id
                          ? 'border-2 border-[#047857] bg-[#E6F3EB]/50 font-bold text-[#252824]'
                          : 'border border-[#DEDAD1] text-[#555C54] hover:border-[#797F75]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}

              {needsAddress && (
                <div className="mt-4">
                  <div className="mb-2 flex items-center justify-between text-[13px] font-semibold text-[#252824]">
                    <span className="flex items-center gap-1.5">
                      <MapPin className="h-4 w-4 text-[#047857]" aria-hidden="true" />
                      <span>Địa chỉ nhận hàng / phục vụ</span>
                    </span>
                    <Link href="/account#addresses" className="text-[#047857] hover:underline">
                      Quản lý sổ địa chỉ
                    </Link>
                  </div>
                  {addresses.length > 0 ? (
                    <select
                      aria-label="Chọn địa chỉ đã lưu"
                      value={selectedAddressId}
                      onChange={(e) => {
                        setSelectedAddressId(e.target.value);
                        setQuote(null);
                      }}
                      className="h-11 w-full rounded-xl border border-[#797F75] bg-white px-3.5 text-[14px] text-[#252824] focus:border-[#047857] focus:outline-none"
                    >
                      {addresses.map((a) => (
                        <option key={a.id} value={a.id}>
                          {[a.label, a.addressText].filter(Boolean).join(' — ') || a.id}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <p className="rounded-xl bg-[#FFF1CF] px-3.5 py-2.5 text-[13px] text-[#704800]">
                      Bạn chưa có địa chỉ đã lưu. Vui lòng{' '}
                      <Link href="/account#addresses" className="font-semibold underline">
                        thêm địa chỉ trong tài khoản
                      </Link>{' '}
                      hoặc chọn hình thức tự đến lấy.
                    </p>
                  )}
                </div>
              )}
            </section>

            {/* Step 3: Payment */}
            <section className="rounded-[22px] border border-[#DEDAD1] bg-white p-6">
              <h2 className="flex items-center gap-2 text-[16px] font-bold text-[#252824]">
                <CreditCard className="h-5 w-5 text-[#047857]" aria-hidden="true" />
                <span>3. Phương thức thanh toán</span>
              </h2>
              <div
                className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2"
                role="radiogroup"
                aria-label="Phương thức thanh toán"
              >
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
                      setQuote(null);
                      setPreviewError(null);
                    }}
                    className={`min-h-[48px] rounded-xl px-4 py-3 text-left text-[14px] transition-colors duration-150 ${
                      paymentMethod === opt.id
                        ? 'border-2 border-[#047857] bg-[#E6F3EB]/50 font-bold text-[#252824]'
                        : 'border border-[#DEDAD1] text-[#555C54] hover:border-[#797F75]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </section>
          </div>

          {/* Right Summary & Commit */}
          <aside className="rounded-[22px] border border-[#DEDAD1] bg-white p-6 shadow-xs lg:sticky lg:top-[164px] lg:col-span-5">
            <h2 className="text-[18px] font-bold text-[#252824]">Xác nhận thanh toán</h2>
            <p className="mt-1 text-[13px] text-[#555C54]">
              Kiểm tra tổng tiền và phí giao nhận theo khu vực trước khi xác nhận đặt đơn.
              Đây là bản trải nghiệm; không chuyển tiền hoặc nhận hàng thật.
            </p>

            {!isNeedCheckout&&selectedCart?.merchantLocationId&&<CheckoutOffers location={selectedCart.merchantLocationId} code={code} disabled={busy} choose={v=>{voucher(v);setQuote(null);setPreviewError(null);setQuoteExpired(false)}}/>}
            {previewError && (
              <div
                role="alert"
                className="mt-4 space-y-2 rounded-xl border border-[#ECC6BD] bg-[#FCEBE7] px-4 py-3 text-[13px] text-[#942F28]"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{previewError}</span>
                </div>
                {quoteExpired && (
                  <button
                    type="button"
                    onClick={handlePreview}
                    className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[12px] font-semibold text-[#942F28] shadow-xs hover:bg-[#F5D6CE]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Tính lại báo giá mới</span>
                  </button>
                )}
              </div>
            )}

            {preview && (
              <div
                data-testid="checkout-preview-summary"
                className="mt-5 space-y-2.5 rounded-2xl border border-[#DEDAD1] bg-white p-4 text-[14px]"
              >
                <div className="flex justify-between text-[#555C54]">
                  <span>{preview.promotion?.itemDiscount?'Tiền hàng sau giảm':'Tiền hàng / dịch vụ'}</span>
                  <span className="font-semibold tabular-nums text-[#252824]">
                    {formatVnd(preview.subtotal)}
                  </span>
                </div>
                <div className="flex justify-between text-[#555C54]">
                  <span>Phí giao nhận</span>
                  <span className="font-semibold tabular-nums text-[#252824]">
                    {preview.shippingFee==null&&effectiveFulfillment!=='SELLER_DELIVERY'?'Không áp dụng':preview.shippingFeePending || preview.shippingFee == null
                      ? 'Thỏa thuận với cửa hàng'
                      : formatVnd(preview.shippingFee)}
                  </span>
                </div>
                <Saved value={preview.promotion}/>
                <div className="flex justify-between border-t border-[#DEDAD1] pt-3 text-[17px] font-bold text-[#252824]">
                  <span>{preview.total==null?'Tạm tính chưa gồm phí giao':'Tổng thanh toán'}</span>
                  <span className="tabular-nums text-[#252824]">
                    {formatVnd(preview.total ?? preview.knownTotal ?? preview.subtotal)}
                  </span>
                </div>
              </div>
            )}

            {isServiceCart&&appointment.start&&<p className="mt-3 font-semibold text-emerald-800">Lịch hẹn · {stamp(appointment.start)}</p>}
 <div className="mt-5 space-y-2.5">
              <button
                type="button"
                disabled={busy||needTime}
                onClick={handlePreview}
                data-testid="checkout-preview-btn"
                className="flex h-11 w-full items-center justify-center rounded-full border border-[#797F75] bg-white text-[14px] font-semibold text-[#252824] transition-colors duration-150 hover:bg-[#F1EEE8] disabled:cursor-not-allowed disabled:border-[#DEDAD1] disabled:bg-[#EBE9E3] disabled:text-[#62685F]"
              >
                {busy && !preview ? 'Đang tính báo giá...' : 'Tính tổng & xác nhận báo giá'}
              </button>

              <button
                type="button"
                disabled={busy || needTime || !preview?.checkoutToken}
                onClick={handleCommit}
                data-testid="checkout-commit-btn"
                className="covie-btn-primary flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#047857] text-[15px] font-semibold text-white transition-colors duration-150 hover:bg-[#065F46] active:bg-[#064E3B] disabled:cursor-not-allowed disabled:bg-[#EBE9E3] disabled:text-[#62685F]"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>
                  {busy && preview
                    ? 'Đang gửi yêu cầu...'
                    : effectiveFulfillment === 'SERVICE'
                    ? 'Gửi yêu cầu hẹn lịch'
                    : 'Đặt hàng ngay'}
                </span>
              </button>
            </div>

            <div className="mt-4 flex items-center gap-2 text-[12px] text-[#555C54]">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#047857]" aria-hidden="true" />
              <span>Thông tin đơn hàng được xác thực minh bạch và bảo vệ bởi chính sách CoVie.</span>
            </div>
          </aside>
        </div>
      )}
    </main>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense
      fallback={
        <main className="mercur-container py-12 text-center text-[14px] text-[#555C54]">
          Đang tải trang thanh toán...
        </main>
      }
    >
      <CheckoutInner />
    </Suspense>
  );
}
