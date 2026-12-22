'use client';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useSyncExternalStore } from 'react';
import { useSeller } from '@/components/seller-core/seller-context';
import { SingleColumnPage, MercurContainer } from '@/components/seller-core/page-layouts';
import { InvoiceDetail } from '../payment';

const subscribe = () => () => {};
function Lookup({merchant,code}:{merchant:string;code:string}) {
  const invoice = useSyncExternalStore<string | undefined>(subscribe, ()=>{
    try {
      const value=sessionStorage.getItem('covie:billing:'+merchant+':'+code);
      return value && /^[a-f0-9-]{36}$/i.test(value) ? value : '';
    } catch { return ''; }
  },()=>undefined);
  if (invoice===undefined) return <p>Đang tìm hóa đơn…</p>;
  return invoice ? <InvoiceDetail merchant={merchant} invoice={invoice} enabled={false}/> :
    <p>Hãy mở lịch sử hóa đơn để kiểm tra kết quả giao dịch.</p>;
}

function ReturnStatus() {
  const params=useSearchParams();
  const {activeMerchant}=useSeller();
  const code=params.get('orderCode') || '';
  return <SingleColumnPage>
    <MercurContainer className="space-y-3 p-5 text-sm">
      <h1 className="text-lg font-semibold">Kết quả thanh toán thuê bao</h1>
      <p>Chỉ trạng thái hóa đơn được CoVie xác nhận mới quyết định kết quả thanh toán.</p>
      {activeMerchant?.id===params.get('merchantId') && activeMerchant.currentUserRole==='OWNER' && /^\d{1,18}$/.test(code)
        ? <Lookup key={activeMerchant.id+code} merchant={activeMerchant.id} code={code}/>
        : <p>Kiểm tra đúng cửa hàng và xem lịch sử hóa đơn.</p>}
      <Link href="/seller/billing" className="inline-block rounded-md border px-4 py-2">Quay về Gói thuê bao</Link>
    </MercurContainer>
  </SingleColumnPage>;
}
export default function BillingReturnPage() {
  return <Suspense fallback={<p>Đang kiểm tra…</p>}><ReturnStatus/></Suspense>;
}
