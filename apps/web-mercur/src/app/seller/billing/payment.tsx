'use client';
import { useEffect, useState } from 'react';
import { clientApi, formatVnd } from '@/lib/covie-api';
import { formatInvoiceStatusVi } from '@/lib/order-status';
import { MercurContainer } from '@/components/seller-core/page-layouts';

export type Invoice = { invoiceId:string; invoiceNumber:string; status:string; amountVnd:number; createdAt:string };
export type Payment = { invoiceId:string; invoiceStatus:string; paymentStatus:string; amountVnd:number; checkoutUrl?:string; expiresAt:string; orderCode?:number };

export function InvoiceDetail({merchant,invoice,enabled}: {merchant:string;invoice:string;enabled:boolean}) {
  const [payment, set] = useState<Payment>();
  const [error, warn] = useState(false);
  const [refresh, reload] = useState(0);
  const [now, tick] = useState(0);
  useEffect(()=>{
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let count = 0;
    async function check() {
      const r = await clientApi<Payment>('/merchants/'+merchant+'/billing/invoices/'+invoice,{signal:controller.signal});
      if (controller.signal.aborted) return;
      if (!r.ok || !r.data || r.data.invoiceId !== invoice) { warn(true); return; }
      warn(false); set(r.data); tick(Date.now());
      if (r.data.invoiceStatus === 'PENDING_PAYMENT' && ++count < 24 && Date.parse(r.data.expiresAt)>Date.now()) {
        timer = setTimeout(check,5000);
      }
    }
    void check();
    return ()=>{controller.abort();clearTimeout(timer);};
  },[merchant,invoice,refresh]);
  useEffect(()=>{
    if (!payment) return;
    const ms = Date.parse(payment.expiresAt)-Date.now();
    if (ms > 0) {
      const timeout=setTimeout(()=>tick(Date.now()),ms+50);
      return ()=>clearTimeout(timeout);
    }
  },[payment]);
  const link = enabled && !error && payment?.invoiceStatus==='PENDING_PAYMENT' && payment.paymentStatus==='PENDING'
    && Date.parse(payment.expiresAt)>now && /^https:\/\/pay\.payos\.vn\/web\/[a-f0-9]{32}$/i.test(payment.checkoutUrl || '')
    ? payment.checkoutUrl : undefined;
  return <MercurContainer className="space-y-3 p-5 text-sm">
    <h2 className="font-semibold">Chi tiết thanh toán</h2>
    <p role="status">{error ? 'Chưa xác minh được hóa đơn. Vui lòng kiểm tra lại.' : payment ?
      formatInvoiceStatusVi(payment.invoiceStatus).label + ' · ' + formatVnd(payment.amountVnd) : 'Đang xác minh hóa đơn…'}</p>
    {link && <a href={link} referrerPolicy="no-referrer" className="inline-block rounded-md bg-[var(--ms-brand)] px-4 py-2 text-white">Thanh toán trên PayOS</a>}
    {payment?.invoiceStatus==='PENDING_PAYMENT' && Date.parse(payment.expiresAt)<=now && <p>Liên kết đã hết hạn. Kiểm tra hóa đơn trước khi tạo giao dịch mới.</p>}
    <button className="ml-2 rounded-md border px-3 py-2" onClick={()=>reload(n=>n+1)}>Kiểm tra lại</button>
  </MercurContainer>;
}
