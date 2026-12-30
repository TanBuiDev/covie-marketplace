'use client';
import React,{useEffect,useState} from 'react';
import Link from 'next/link';
import {ArrowRight,CheckCircle2,ClipboardList,Store} from 'lucide-react';
import {clientApi,formatVnd,type CovieMerchant} from '@/lib/covie-api';
import {formatOrderStatusVi,getServiceScheduleStatusVi} from '@/lib/order-status';
import {useStorefront} from '@/components/enterprise/StorefrontContext';
import {acknowledgeCheckoutReceipt} from '@/lib/checkout-draft';
import {CheckoutProgress} from './CheckoutProgress';
import styles from './checkout.module.css';

interface OrderDetail {
  id:string;
  orderCode?:string;
  type?:string;
  status?:string;
  merchant?:{name?:string;displayName?:string;merchantId?:string;locationId?:string;locationName?:string};
  pricing?:{subtotal:number;knownTotal:number;totalAmount?:number|null;total?:number|null;shippingFeeType?:string;shippingFee?:number|null};
  fulfillment?:{productMethod?:string};
  paymentMethod?:string;
}
const methodLabel=(o:OrderDetail)=>o.type==='SERVICE'?'Dịch vụ':o.fulfillment?.productMethod==='PICKUP'?'Tự đến lấy':o.fulfillment?.productMethod==='SELLER_DELIVERY'?'Cửa hàng giao tận nơi':'';
const paymentLabel=(o:OrderDetail)=>o.paymentMethod==='COD'?'Thanh toán khi nhận / hoàn tất':o.paymentMethod==='BANK_TRANSFER_NEGOTIATED'?'Chuyển khoản thỏa thuận':'';
export function OrderReceipt({ids}:{ids:string[]}){
  const {user,isAuthLoading}=useStorefront();
  const owner=user?.id||user?.userId||null;
  const idsKey=JSON.stringify(ids);
  const [revision,retry]=useState(0);
  const [result,setResult]=useState<{key:string;orders:OrderDetail[];error?:string}>();
  const queryKey=JSON.stringify([owner,idsKey,revision]);
  const verified=result?.key===queryKey&&result.orders.length===ids.length&&!result.error;
  const acceptHandoff=()=>{if(owner&&!isAuthLoading)acknowledgeCheckoutReceipt(owner,ids)};
  useEffect(()=>{
    if(owner&&!isAuthLoading&&verified)acknowledgeCheckoutReceipt(owner,JSON.parse(idsKey));
  },[owner,isAuthLoading,idsKey,verified]);
  useEffect(()=>{
    if(!owner||isAuthLoading||!ids.length||ids.length>20)return;
    const controller=new AbortController();
    void (async()=>{
      const requested=JSON.parse(idsKey) as string[];
      const orders:OrderDetail[]=[];
      let error='';
      // Small batches avoid issuing every detail request concurrently.
      for(let i=0;i<requested.length;i+=4){
        const batch=await Promise.all(requested.slice(i,i+4).map(id=>clientApi<OrderDetail>('/orders/'+encodeURIComponent(id),{signal:controller.signal})));
        if(controller.signal.aborted)return;
        for(let j=0;j<batch.length;j++){const r=batch[j];if(r.ok&&r.data?.id===requested[i+j])orders.push(r.data);else error='Chưa xác minh được toàn bộ đơn hàng.'}
      }
      const merchantCache=new Map<string,CovieMerchant>();
      for(const order of orders){
        const merchant=order.merchant;
        if(!merchant?.merchantId||merchant.name)continue;
        let details=merchantCache.get(merchant.merchantId);
        if(!details){
          const lookup=await clientApi<CovieMerchant>('/catalog/merchants/'+encodeURIComponent(merchant.merchantId),{signal:controller.signal});
          if(controller.signal.aborted)return;
          if(lookup.ok&&lookup.data?.id===merchant.merchantId){details=lookup.data;merchantCache.set(merchant.merchantId,details);}
        }
        if(details)order.merchant={...merchant,name:details.name,locationName:details.locations?.find(l=>l.id===merchant.locationId)?.name};
      }
      setResult({key:queryKey,orders,error});
    })();
    return ()=>controller.abort();
  },[owner,isAuthLoading,ids.length,idsKey,queryKey]);
  if(!ids.length||ids.length>20)return <main id="main-content" className={'mercur-container py-8 '+styles.shell}><div className={styles.alert}>Không có mã đơn hợp lệ.</div><Link href="/orders" className={styles.link}>Xem đơn hàng của tôi</Link></main>;
  if(isAuthLoading||owner&&result?.key!==queryKey)return <CheckoutProgress title="Đang xác minh đơn hàng…" message="Vui lòng chờ trong giây lát." showOrdersLink onOrdersClick={acceptHandoff}/>;
  if(!owner)return <main id="main-content" className={'mercur-container py-8 '+styles.shell}><p>Đăng nhập để xem đơn hàng của bạn.</p><Link href="/login?next=/orders" className={styles.link}>Đăng nhập</Link></main>;
  const orders=result?.orders??[];
  return <main id="main-content" className={'mercur-container py-8 '+styles.shell}>
    <div className={styles.receipt}>
      <header className={styles.panel+' text-center'}>
        {verified&&<CheckCircle2 className="mx-auto mb-3" size={42} style={{color:'var(--covie-accent-primary)'}} aria-hidden="true"/>}
        <h1 className={styles.heading}>{verified?(orders.every(o=>o.type==='SERVICE')?'Đã gửi yêu cầu hẹn lịch!':'Đặt hàng thành công!'):'Chưa xác minh đủ đơn hàng'}</h1>
        <p className={styles.muted}>{verified?orders.length+' đơn đã được ghi nhận. Mỗi cửa hàng xác nhận và xử lý riêng. Đây không phải xác nhận đã thanh toán.':'Không có xác nhận thành công nếu dữ liệu đơn chưa được tải đầy đủ.'}</p>
      </header>
      {!verified&&<div className={styles.alert} role="alert">{result?.error||'Không thể xác minh thông tin đơn hàng.'} <button className={styles.link} onClick={()=>retry(i=>i+1)}>Thử lại</button></div>}
      {orders.map(o=>{
        const pending=Boolean(o.pricing&&o.pricing.totalAmount==null&&o.pricing.total==null&&(o.pricing.shippingFeeType==="NEGOTIATED"||o.pricing.totalAmount===null||o.pricing.total===null));
        const total=o.pricing?.totalAmount??o.pricing?.total??o.pricing?.knownTotal;
        const details=[methodLabel(o),paymentLabel(o)].filter(Boolean).join(' · ');
        return <section className={styles.panel} key={o.id} data-testid="checkout-success-summary">
          <div className={styles.groupHead}><div><h2 className={styles.title}><Store/>{o.merchant?.name||o.merchant?.displayName||(o.merchant?.merchantId?'Cửa hàng #'+o.merchant.merchantId.slice(0,8):'Cửa hàng')}</h2>{o.merchant?.locationName&&<p className={styles.muted}>{o.merchant.locationName}</p>}</div><span className={styles.muted}>{o.orderCode||o.id.slice(0,8)}</span></div>
          <div className={styles.amountRow+' mt-3'}><span>{pending?'Tạm tính chưa gồm phí':o.pricing?.totalAmount==null&&o.pricing?.total==null?'Giá trị chưa xác minh':'Giá trị đơn hàng'}</span><strong>{formatVnd(total)}</strong></div>
          {details&&<p className={styles.muted+' mt-2'}>{details}</p>}
          <p className="mt-2 text-sm font-semibold">{o.type==='SERVICE'?getServiceScheduleStatusVi(o.status):formatOrderStatusVi(o.status)}</p>
          <Link className={styles.link+' mt-3 flex items-center justify-between'} href={'/orders/'+encodeURIComponent(o.id)}>Chi tiết đơn hàng <ArrowRight size={16}/></Link>
        </section>
      })}
      <Link className={styles.secondary} href="/orders" onClick={acceptHandoff}><ClipboardList size={18}/> Xem tất cả đơn hàng</Link>
      <Link className={styles.primary} href="/categories" onClick={acceptHandoff}>Tiếp tục mua sắm</Link>
    </div>
  </main>;
}
