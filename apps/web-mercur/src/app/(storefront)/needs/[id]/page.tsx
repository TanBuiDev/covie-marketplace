'use client';

import React,{useCallback,useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {useParams,useRouter} from 'next/navigation';
import {ArrowLeft,ArrowRight,MessageSquare,Store} from 'lucide-react';
import {ChatStart} from '@/components/chat/chat-links';
import {clientApi,formatVnd} from '@/lib/covie-api';
import {formatOrderStatusVi} from '@/lib/order-status';
import {useStorefront} from '@/components/enterprise/StorefrontContext';
import {isOpen,isVndPrice,needDate,needError,quoteActionable,pageItems,mergeById,type NeedRecord,type NeedQuote,type NeedPage} from '@/lib/need-ui';
import {NeedImages,NeedMeta,NeedStatusBadge} from '@/components/needs/NeedShared';
import styles from '@/components/needs/needs.module.css';

export default function BuyerNeedDetailPage(){
 const params=useParams<{id:string}>(),id=params?.id;
 const {user,isAuthLoading}=useStorefront();
 const owner=user?.id||user?.userId;
 if(isAuthLoading)return <main id="main-content" className="mercur-container py-8"><p role="status">Đang kiểm tra tài khoản…</p></main>;
 if(!owner)return <main id="main-content" className="mercur-container py-8"><p>Đăng nhập để xem nhu cầu của bạn.</p><Link className={styles.link} href={'/login?next='+encodeURIComponent('/needs/'+id)}>Đăng nhập</Link></main>;
 return <Detail key={owner+':'+id} id={id}/>;
}
function Detail({id}:{id:string}){
 const router=useRouter();
 const [need,setNeed]=useState<NeedRecord|null>(null);
 const [quotes,setQuotes]=useState<NeedQuote[]>([]);
 const [cursor,setCursor]=useState<string|null>(null);
 const [loading,setLoading]=useState(true);
 const [loadingQuotes,setLoadingQuotes]=useState(true);
 const [error,setError]=useState('');
 const [quoteError,setQuoteError]=useState('');
 const [checkingOrder,setCheckingOrder]=useState(false);
 const [checkoutError,setCheckoutError]=useState("");
 const checkLock=useRef(false);
 const [allowAdditional,setAllowAdditional]=useState(false);
 const [confirmCancel,setConfirmCancel]=useState(false);
 const [cancelling,setCancelling]=useState(false);
 const [cancelError,setCancelError]=useState('');
 const controller=useRef<AbortController|null>(null);
 const cancelKey=useRef<string|null>(null);
 const cancelLock=useRef(false);
 const active=useRef(false);
 const load=useCallback(async(next?:string)=>{
  controller.current?.abort();const c=new AbortController();controller.current=c;
  setLoadingQuotes(true);setQuoteError('');
  if(!next){setError('');setAllowAdditional(false)}
  const base='/me/need-requests/'+encodeURIComponent(id);
  const quoteRequest=clientApi<NeedPage<NeedQuote>|NeedQuote[]>(base+'/responses?limit=10'+(next?'&cursor='+encodeURIComponent(next):''),{signal:c.signal});
  const detailRequest=next?Promise.resolve(null):clientApi<NeedRecord>(base,{signal:c.signal});
  const [d,q]=await Promise.all([detailRequest,quoteRequest]);
  if(c.signal.aborted)return;
  if(d){
   if(d.ok&&d.data?.id===id)setNeed(d.data);
   else {setNeed(null);setError(needError(d,'Không tìm thấy nhu cầu của bạn.'));}
   setLoading(false);
  }
  if(q.ok&&q.data&&(Array.isArray(q.data)||Array.isArray(q.data.items))){
   const page=pageItems(q.data);setQuotes(old=>next?mergeById(old,page.items):page.items);setCursor(page.hasMore&&page.nextCursor?page.nextCursor:null);
  }else setQuoteError(needError(q,'Không tải được danh sách báo giá.'));
  setLoadingQuotes(false);
 },[id]);
 useEffect(()=>{
  active.current=true;const timer=setTimeout(()=>void load(),0);
  const refresh=()=>{if(document.visibilityState==='visible'&&!checkLock.current&&!cancelLock.current)void load()};
  window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);
  return ()=>{clearTimeout(timer);active.current=false;controller.current?.abort();window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh)};
 },[load]);
 async function cancelNeed(){
  if(!need||need.status!=="ACTIVE"||!need.allowedActions?.includes('CANCEL')||cancelLock.current)return;
  cancelLock.current=true;setCancelling(true);setCancelError('');
  cancelKey.current??=crypto.randomUUID();
  try{
   const result=await clientApi('/me/need-requests/'+encodeURIComponent(need.id)+'/cancel',{method:'POST',headers:{'Idempotency-Key':cancelKey.current}});
   if(!active.current)return;
   if(!result.ok){setCancelError(needError(result,'Chưa xác nhận được việc dừng nhu cầu.'));return;}
   setConfirmCancel(false);cancelKey.current=null;await load();
  }finally{cancelLock.current=false;if(active.current)setCancelling(false)}
 }
 async function openCheckout(event:React.MouseEvent<HTMLAnchorElement>,href:string){
  if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  event.preventDefault();
  if(checkLock.current||!need)return;
  checkLock.current=true;setCheckingOrder(true);setCheckoutError('');
  try{
   const r=await clientApi<NeedRecord>('/me/need-requests/'+encodeURIComponent(need.id));
   if(!active.current)return;
   if(!r.ok||r.data?.id!==need.id){setCheckoutError(needError(r,'Chưa xác minh được trạng thái nhu cầu. Vui lòng thử lại.'));return;}
   const current=r.data;
   const orderKey=(n:NeedRecord)=>JSON.stringify((n.relatedOrders??[]).map(o=>[o.id,o.status]).sort());
   const prior=Array.isArray(current.relatedOrders)&&current.relatedOrders.length>0;
   const changed=orderKey(need)!==orderKey(current);
   setNeed(current);
   if(!isOpen(current)){setCheckoutError('Nhu cầu không còn cho phép đặt hàng.');return;}
   if(prior&&(!allowAdditional||changed)){setAllowAdditional(false);setCheckoutError('Có đơn hàng liên quan cần kiểm tra trước khi đặt thêm.');return;}
   router.push(href);
  }finally{checkLock.current=false;if(active.current)setCheckingOrder(false);}
 }
 if(loading)return <main id="main-content" className={'mercur-container py-9 '+styles.shell}><p role="status">Đang tải nhu cầu…</p></main>;
 if(error||!need)return <main id="main-content" className={'mercur-container py-9 '+styles.shell}><div className={styles.panel}><h1 className={styles.title}>Chưa thể tải nhu cầu</h1><p role="alert" className={styles.alert+' mt-3'}>{error}</p><button className={styles.secondary+' mt-3'} onClick={()=>void load()}>Thử lại</button><Link href="/needs" className={styles.link+' ml-3'}>Quay lại nhu cầu của tôi</Link></div></main>;
 const open=isOpen(need);
 const related=Array.isArray(need.relatedOrders)?need.relatedOrders:[];
 const pendingOrders=related.some(o=>o.status==="PENDING_CONFIRMATION");
 const hasRelated=related.length>0;
 const canCancel=need.status==='ACTIVE'&&need.allowedActions?.includes('CANCEL');
 return <main id="main-content" className={'mercur-container py-6 sm:py-9 '+styles.shell}>
  <Link className={styles.link+' inline-flex items-center gap-1.5'} href="/needs"><ArrowLeft size={16}/> Nhu cầu của tôi</Link>
  <div className={styles.layout}>
   <section className={styles.panel}>
    <div className="flex flex-wrap items-start justify-between gap-3"><h1 className={styles.heading+' min-w-0 break-words'}>{need.title}</h1><NeedStatusBadge need={need}/></div>
    {need.description&&need.description!==need.title&&<p className="mt-4 whitespace-pre-wrap break-words">{need.description}</p>}
    <div className="mt-4"><NeedMeta need={need}/></div>
    {need.expiresAt&&<p className={styles.sub+' mt-1'}>Hạn nhận báo giá: {needDate(need.expiresAt)}</p>}
    {need.radiusMeters!=null&&<p className={styles.sub}>Bán kính: {need.radiusMeters/1000} km</p>}
    <NeedImages need={need}/>
    {hasRelated&&<div className="mt-4 space-y-2 rounded-xl border p-3" style={{borderColor:"var(--covie-border-subtle)"}}><h2 className={styles.cardTitle}>Đơn hàng từ nhu cầu này</h2>{related.map(o=><Link key={o.id} href={"/orders/"+encodeURIComponent(o.id)} className={(o.status==="PENDING_CONFIRMATION"?styles.primary:styles.secondary)+" w-full justify-between"}><span>{o.status==="PENDING_CONFIRMATION"?"Xem đơn đang chờ · ":""}{o.orderCode||o.id.slice(0,8)}</span><span className="text-sm">{formatOrderStatusVi(o.status)}</span></Link>)}{need.hasMoreRelatedOrders&&<Link href="/orders" className={styles.link}>Xem tất cả đơn của tôi</Link>}{open&&<div className={styles.notice}><p>{pendingOrders?"Bạn có đơn đang chờ cửa hàng xác nhận. Nhu cầu vẫn mở cho đến khi cửa hàng xác nhận đơn.":"Bạn đã có đơn hàng liên quan đến nhu cầu này. Kiểm tra các đơn trước khi đặt thêm."}</p>{!allowAdditional?<button type="button" className={styles.secondary+" mt-2 w-full"} onClick={()=>setAllowAdditional(true)}>Tôi muốn đặt thêm một đơn</button>:<p className="mt-2 font-semibold">Bạn đã chọn đặt thêm đơn độc lập.</p>}</div>}</div>}
    {need.fulfilledOrderId&&!related.some(o=>o.id===need.fulfilledOrderId)&&<Link className={styles.primary+' mt-4 w-full'} href={'/orders/'+encodeURIComponent(need.fulfilledOrderId)}>Xem giao dịch</Link>}
    {canCancel&&<div className="mt-4 space-y-2">
     {confirmCancel?<div className={styles.notice}>Dừng nhận báo giá cho nhu cầu này? Các báo giá đã nhận sẽ không thể dùng để đặt hàng nữa.
      <div className="mt-2 flex flex-wrap gap-2"><button className={styles.secondary} type="button" disabled={cancelling} onClick={()=>setConfirmCancel(false)}>Giữ nhu cầu</button><button className={styles.primary} type="button" disabled={cancelling} onClick={()=>void cancelNeed()}>{cancelling?'Đang dừng…':'Xác nhận dừng'}</button></div>
     </div>:<button className={styles.secondary} type="button" onClick={()=>setConfirmCancel(true)}>Dừng nhận báo giá</button>}
     {cancelError&&<p role="alert" className={styles.alert}>{cancelError}</p>}
    </div>}
   </section>
   <section className={styles.stack}>
    <header className="flex flex-wrap items-center justify-between gap-2"><h2 className={styles.title+' flex items-center gap-2'}><MessageSquare size={19}/> Báo giá {typeof need.responseCount==='number'?'('+need.responseCount+' đang hiệu lực)':''}</h2><button className={styles.link} type="button" disabled={loadingQuotes} onClick={()=>void load()}>Làm mới</button></header>
    {checkoutError&&<p role="alert" className={styles.notice}>{checkoutError}</p>}
    {loadingQuotes&&<p role="status" className={styles.sub}>Đang tải báo giá…</p>}
    {quoteError&&<p role="alert" className={styles.alert}>{quoteError} <button className={styles.link} onClick={()=>void load()}>Thử lại</button></p>}
    {!loadingQuotes&&!quoteError&&quotes.length===0&&<div className={styles.panel+' '+styles.sub} data-testid="need-no-responses">{open?'Chưa có cửa hàng gửi báo giá. Bạn có thể kiểm tra lại tại đây khi có phản hồi.':'Không có báo giá cho nhu cầu này.'}</div>}
    {!open&&!loadingQuotes&&quotes.length>0&&<p className={styles.notice}>Nhu cầu không còn nhận báo giá hoặc đặt hàng. Các phản hồi trước đây vẫn có thể xem lại.</p>}
    <div className={styles.stack} data-testid="need-responses-list">
     {quotes.map(q=><article key={q.id} className={styles.panel} data-testid={'need-response-card-'+q.id}>
      <header className="flex flex-wrap justify-between items-start gap-2">
       <div><h3 className={styles.title+' flex gap-2 items-start'}><Store size={18} className="shrink-0 mt-1"/>{q.merchantName||'Cửa hàng'}</h3>{q.merchantLocationName&&<p className={styles.sub}>{q.merchantLocationName}</p>}{q.createdAt&&<p className={styles.sub}>{needDate(q.createdAt)}</p>}</div>
       <span className={styles.badge+' '+(q.status==='ACTIVE'?styles.good:styles.neutral)}>{q.status==='ACTIVE'?'Báo giá còn hiệu lực':q.status==='WITHDRAWN'?'Đã rút báo giá':'Chưa xác định'}</span>
      </header>
      {q.note&&<p className="mt-3 whitespace-pre-wrap break-words rounded-lg p-3 text-sm" style={{background:'var(--covie-bg-subtle)'}}>{q.note}</p>}
      {open&&q.status==='ACTIVE'&&q.id&&<div className="mt-3"><ChatStart topic="NEED" subjectId={q.id}/></div>}
      {(q.items??[]).map(item=>{
       const current=isVndPrice(item.currentPrice),quoted=isVndPrice(item.priceAtResponse);
       const changed=current&&quoted&&item.currentPrice!.amount!==item.priceAtResponse!.amount;
       const actionable=!loadingQuotes&&!quoteError&&quoteActionable(need,q,item)&&(!hasRelated||allowAdditional);
       const checkoutHref='/checkout?needRequestId='+encodeURIComponent(need.id)+'&needResponseItemId='+encodeURIComponent(item.id);
       const productUrl=item.catalogItemId&&item.variantId&&q.merchantLocationId?'/products/'+encodeURIComponent(item.catalogItemId)+'?location='+encodeURIComponent(q.merchantLocationId)+'&variant='+encodeURIComponent(item.variantId):null;
       return <div key={item.id} className={styles.quoteLine}><div className="min-w-0 flex-1">
        {productUrl?<Link className={styles.cardTitle} href={productUrl}>{item.catalogItemName}</Link>:<h4 className={styles.cardTitle}>{item.catalogItemName}</h4>}
        {item.variantName&&<p className={styles.sub}>{item.variantName}</p>}
        {quoted&&<p className={styles.sub}>Đơn giá lúc báo: {formatVnd(item.priceAtResponse!.amount)}</p>}
        <p className="mt-1 font-bold tabular-nums" style={{color:'var(--covie-accent-primary)'}}>{current?'Đơn giá hiện tại: '+formatVnd(item.currentPrice!.amount):'Chưa xác minh được giá hiện tại'}</p>
        {changed&&<p className={styles.notice+' mt-2'}>Giá đã thay đổi. Kiểm tra đơn giá và chi phí khi đặt hàng.</p>}
        {item.available!==true&&<p className={styles.sub}>Mặt hàng hiện không khả dụng.</p>}
       </div>
       {actionable?<Link className={styles.primary} href={checkoutHref} aria-disabled={checkingOrder} onClick={e=>void openCheckout(e,checkoutHref)}>{checkingOrder?'Đang kiểm tra…':hasRelated?"Đặt thêm đơn":"Đặt theo báo giá"} <ArrowRight size={15}/></Link>:<span className={styles.sub}>{open&&hasRelated&&!allowAdditional&&quoteActionable(need,q,item)?"Chọn đặt thêm đơn nếu bạn cần giao dịch khác.":"Chưa thể đặt hàng"}</span>}
       </div>
      })}
     </article>)}
    </div>
    {cursor&&<button className={styles.secondary} disabled={loadingQuotes} onClick={()=>void load(cursor)}>Xem thêm báo giá</button>}
   </section>
  </div>
 </main>
}
