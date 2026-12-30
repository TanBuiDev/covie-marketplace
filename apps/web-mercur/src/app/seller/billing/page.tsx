'use client';

import { useEffect, useState } from 'react';
import { useSeller } from '@/components/seller-core/seller-context';
import { MercurPageHeader, SingleColumnPage, MercurContainer, MercurBadge } from '@/components/seller-core/page-layouts';
import { clientApi, formatVnd } from '@/lib/covie-api';
import { formatInvoiceStatusVi } from '@/lib/order-status';
import { canCreatePayment, paymentCreationLabel, type PaymentAvailability } from '@/lib/billing-payment-lock';
import { InvoiceDetail, type Invoice, type Payment } from './payment';

type Plan = { code: string; name: string; priceVnd: number; cycleMonths: number };
type Subscription = PaymentAvailability & { status: string; planCode?: string; cancelAtPeriodEnd: boolean; periodEnd?: string };
type Quote = { code?: string; quoteId: string; planRevision: number; discountVnd: number; amountDueVnd: number; quoteExpiresAt: string };
type Overview = { sub: Subscription; plans: Plan[]; invoices: Invoice[]; canSell: boolean };
const action = 'rounded-md border border-[var(--ms-border-base)] px-3 py-2 text-sm font-medium disabled:opacity-50';
const primary = 'rounded-md bg-[var(--ms-brand)] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50';

export default function SellerBillingPage() {
  const { activeMerchant, scopeVersion } = useSeller();
  return <SingleColumnPage>
    <MercurPageHeader title="Gói thuê bao" subtitle="Quản lý kỳ sử dụng và hóa đơn dịch vụ của cửa hàng." />
    <MercurContainer className="p-4 text-sm">
      CoVie thu 0% hoa hồng và 0 ₫ phí xử lý đơn. Khách mua thanh toán trực tiếp cho cửa hàng.
      PayOS tại đây chỉ dùng cho phí thuê bao của người bán.
    </MercurContainer>
    {activeMerchant?.currentUserRole === 'OWNER'
      ? <Billing key={activeMerchant.id + scopeVersion} merchant={activeMerchant.id} />
      : <MercurContainer className="p-5">Chỉ chủ cửa hàng có thể xem hóa đơn và quản lý thanh toán.</MercurContainer>}
  </SingleColumnPage>;
}

function Billing({ merchant }: { merchant: string }) {
  const base = '/merchants/' + merchant + '/billing';
  const [data, setData] = useState<Overview>();
  const [attempt, refresh] = useState(0);
  const [plan, select] = useState<Plan>();
  const [voucher, change] = useState('');
  const [quote, review] = useState<Quote>();
  const [busy, setBusy] = useState(false);
  const [error, warn] = useState('');
  const [invoice, inspect] = useState('');
  const [confirm, ask] = useState(false);
  const [now, tick] = useState(0);
  useEffect(() => {
    let live = true;
    Promise.all([
      clientApi<Subscription>(base + '/subscription'),
      clientApi<Plan[]>('/billing/plans'),
      clientApi<Invoice[]>(base + '/invoices'),
      clientApi<{canSell: boolean}>(base + '/summary'),
    ]).then(([s,p,i,e]) => {
      if (!live) return;
      if (!s.ok || !p.ok || !i.ok || !e.ok || !s.data || !p.data || !i.data || !e.data) {
        warn('Chưa tải được dữ liệu thuê bao. Hãy kiểm tra quyền chủ cửa hàng rồi thử lại.');
        return;
      }
      setData({sub:s.data, plans:p.data, invoices:i.data, canSell:e.data.canSell});
    }).catch(() => { if (live) warn('Không thể kết nối. Hãy thử lại.'); });
    return () => { live = false; };
  }, [base, attempt]);
  useEffect(() => {
    if (!quote) return;
    const timer = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [quote]);
  function reload() {
    warn(''); review(undefined); ask(false); setData(undefined); refresh(n => n + 1);
  }
  async function run(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true); warn('');
    try { await task(); } catch { warn('Kết nối bị gián đoạn. Kiểm tra hóa đơn trước khi thử lại.'); }
    finally { setBusy(false); }
  }
  async function getQuote() {
    if (!plan) return;
    const query = new URLSearchParams({planCode:plan.code});
    if (voucher.trim()) query.set('voucherCode',voucher.trim());
    const res = await clientApi<Quote>(base + '/quote?' + query, { method:'POST' });
    if (!res.ok || !res.data?.quoteId) return warn(res.status === 429 ? 'Bạn đã yêu cầu quá nhiều báo giá. Vui lòng thử sau.' : 'Không thể báo giá. Kiểm tra gói và mã ưu đãi.');
    tick(Date.now()); review(res.data);
  }
  async function pay() {
    if (!canCreatePayment(data?.sub) || !plan || !quote || !(Date.parse(quote.quoteExpiresAt) > Date.now())) return;
    const res = await clientApi<Payment>(base + '/checkout', {method:'POST',
      headers:{'Idempotency-Key':quote.quoteId},
      body:{planCode:plan.code, voucherCode:voucher.trim() || null, quoteId:quote.quoteId,
        expectedAmountVnd:quote.amountDueVnd,expectedPlanRevision:quote.planRevision}});
    if (!res.ok || !res.data?.invoiceId) {
      if (res.status === 503) {
        reload();
        return warn('Chưa thể tạo liên kết mới. Hãy kiểm tra trạng thái thu phí và lịch sử hóa đơn trước khi thử lại.');
      }
      if (res.status === 409 || res.status === 422) review(undefined);
      return warn('Chưa thể tạo thanh toán. Kiểm tra hóa đơn đang chờ hoặc lấy lại báo giá.');
    }
    const id = res.data.invoiceId;
    try { sessionStorage.setItem('covie:billing:' + merchant + ':' + res.data.orderCode, id); } catch { /* history remains available */ }
    inspect(id); select(undefined); reload();
  }
  async function toggle() {
    const path = data?.sub.cancelAtPeriodEnd ? '/resume-renewal' : '/cancel-renewal';
    const r = await clientApi(base + path,{method:'POST'});
    if (!r.ok) return warn('Không thể thay đổi gia hạn trong trạng thái hiện tại.');
    reload();
  }
  const sub = data?.sub;
  return <>
    <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
      <span role="alert" className="text-red-600">{error}</span>
      <button className={action} disabled={busy} onClick={reload}>Làm mới</button>
    </div>
    {!data || !sub ? (!error && <p>Đang tải thuê bao…</p>) : <>
      <MercurContainer className="space-y-3 p-5 text-sm">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-base font-semibold">{data.plans.find(p=>p.code===sub.planCode)?.name || sub.planCode || 'Chưa đăng ký gói'}</h2>
          <MercurBadge tone={data.canSell ? 'green' : 'neutral'}>{data.canSell ? 'Có quyền mở bán' : 'Chưa có quyền mở bán'}</MercurBadge>
        </div>
        {sub.periodEnd && <p>Kết thúc kỳ ngày {new Date(sub.periodEnd).toLocaleDateString('vi-VN')}</p>}
        <p role="status">{paymentCreationLabel(sub)}.</p>
        {!canCreatePayment(sub) && <p>Bạn vẫn có thể xem báo giá và kiểm tra các hóa đơn đã tạo.</p>}
        {['ACTIVE','TRIALING','PAST_DUE'].includes(sub.status) && (confirm ? <div className="space-y-2">
          <p>{sub.cancelAtPeriodEnd ? 'Tiếp tục gia hạn gói?' : 'Dừng gia hạn khi hết kỳ hiện tại?'} Thao tác này không trừ tiền.</p>
          <button disabled={busy} className={action} onClick={()=>run(toggle)}>Xác nhận</button>{' '}
          <button disabled={busy} className={action} onClick={()=>ask(false)}>Quay lại</button>
        </div> : <button className={action} onClick={()=>ask(true)}>{sub.cancelAtPeriodEnd ? 'Tiếp tục gia hạn' : 'Dừng gia hạn cuối kỳ'}</button>)}
      </MercurContainer>
      <div className="grid gap-3 md:grid-cols-2">
        {data.plans.map(p=><MercurContainer className="space-y-3 p-5" key={p.code}>
          <h3 className="text-sm font-medium">{p.name}</h3>
          <p className="text-xl font-semibold">{formatVnd(p.priceVnd)} <span className="text-sm font-normal">/ {p.cycleMonths} tháng</span></p>
          <button disabled={busy} className={action} onClick={()=>{select(p);review(undefined);change('');warn('');}}>{p.code===sub.planCode ? 'Xem giá gia hạn' : 'Chọn gói'}</button>
        </MercurContainer>)}
        {!data.plans.length && <p>Chưa có gói được công bố.</p>}
      </div>
      {plan && <MercurContainer className="space-y-3 p-5 text-sm">
        <h3 className="font-semibold">Báo giá · {plan.name}</h3>
        <label className="block">Mã ưu đãi (nếu có)
          <input className="mt-1 block w-full rounded-md border bg-transparent p-2" maxLength={64} value={voucher} disabled={busy} onChange={e=>{change(e.target.value);review(undefined);}} />
        </label>
        {quote && <div aria-live="polite" className="space-y-2">
          <p>Giảm giá {formatVnd(quote.discountVnd)}</p>
          <p className="text-lg font-semibold">Tổng thanh toán {formatVnd(quote.amountDueVnd)}</p>
          <p>{now>=Date.parse(quote.quoteExpiresAt) ? 'Báo giá đã hết hạn' : 'Có hiệu lực đến ' + new Date(quote.quoteExpiresAt).toLocaleTimeString('vi-VN')}</p>
        </div>}
        <button disabled={busy} className={action} onClick={()=>run(getQuote)}>{quote ? 'Lấy lại báo giá' : 'Xem báo giá'}</button>{' '}
        {quote && <button className={primary} disabled={busy || !canCreatePayment(sub) || now>=Date.parse(quote.quoteExpiresAt)} onClick={()=>run(pay)}>Tạo hóa đơn PayOS</button>}
      </MercurContainer>}
      {invoice && <InvoiceDetail key={invoice} merchant={merchant} invoice={invoice} enabled={sub.paymentProviderReady === true} />}
      <MercurContainer className="space-y-3 p-5 text-sm">
        <h2 className="font-semibold">Lịch sử hóa đơn</h2>
        {!data.invoices.length && <p>Chưa có hóa đơn.</p>}
        {data.invoices.map(i=><button key={i.invoiceId} className="flex w-full flex-wrap items-center justify-between gap-2 border-t py-3 text-left" onClick={()=>inspect(i.invoiceId)}>
          <span>{i.invoiceNumber} · {new Date(i.createdAt).toLocaleDateString('vi-VN')}</span>
          <span>{formatVnd(i.amountVnd)} · {formatInvoiceStatusVi(i.status).label}</span>
        </button>)}
      </MercurContainer>
    </>}
  </>;
}
