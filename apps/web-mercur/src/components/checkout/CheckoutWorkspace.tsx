'use client';

import React,{useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import Link from 'next/link';
import {useRouter,useSearchParams} from 'next/navigation';
import {ShieldCheck,MapPin} from 'lucide-react';
import {clientApi,formatVnd,CovieCart} from '@/lib/covie-api';
import {useStorefront} from '@/components/enterprise/StorefrontContext';
import {readServicePreference,clearServicePreference} from '@/lib/service-preference';
import {CheckoutAddressPicker} from '@/components/buyer/CheckoutAddressPicker';
import {useCheckoutDraft,type CheckoutDraft,type CheckoutDraftGroup} from '@/lib/checkout-draft';
import {receiptHref,settleCheckoutFollowups,validReceiptIds} from '@/lib/checkout-receipt';
import {CheckoutProgress} from './CheckoutProgress';
import {checkoutErrorMessage} from '@/lib/checkout-messages';
import {validQuote,summarizeQuotes,checkoutWithinLimits,type CheckoutQuote} from '@/lib/checkout-pricing';
import {CheckoutGroup,defaultGroup,availableModes,type GroupConfig,type GroupQuote} from './CheckoutGroup';
import styles from './checkout.module.css';

type NeedDetail={id:string;type:string;requestedQuantity?:number};
type NeedItem={id:string;locationVariantId:string;catalogItemId:string;catalogItemName:string;variantId?:string;currentPrice?:{amount:number;currency:string};priceAtResponse?:{amount:number;currency:string};available:boolean;actionable:boolean};
type NeedResponse={id:string;merchantId:string;merchantName:string;merchantLocationId:string;merchantLocationName:string;version:number;items:NeedItem[]};
type AddressValue={id:string;version?:number};
type Receipt={orders:Array<{cartId?:string;id:string;orderCode?:string;status?:string}>};
type CommitGroup={cartId:string;checkoutToken:string;appointmentStart?:string;buyerNote?:string};
const isReceipt=(r:unknown):r is Receipt=>{
  if(!r||typeof r!=='object')return false;
  const orders=(r as Receipt).orders;
  return Array.isArray(orders)&&validReceiptIds(orders.map(o=>o?.id));
};
function selectedGroups(carts:CovieCart[],draft:CheckoutDraft|null,selection:string[]|null,owner:string|null){
  const selected=selection===null?(draft?.groups?draft.groups.flatMap(g=>g.cartItemIds):null):selection;
  const selectedSet=selected===null?null:new Set(selected);
  return carts.flatMap(c=>{
    const ids=c.items.filter(i=>i.available!==false&&(selectedSet===null||selectedSet.has(i.id))).map(i=>i.id);
    const existing=draft?.groups.find(g=>g.cartId===c.id);
    const group=defaultGroup(c,ids,existing);
    if(!group.appointmentStart&&owner&&c.cartType==="SERVICE"&&typeof window!=="undefined"){for(const item of c.items){if(!ids.includes(item.id))continue; const pref=readServicePreference(owner,item.locationVariantId);if(pref){group.appointmentStart=pref;break}}}
    return ids.length?[group]:[];
  });
}

export function CheckoutWorkspace(){
  const {user}=useStorefront();
  const params=useSearchParams();
  return <CheckoutWorkspaceInner key={JSON.stringify([user?.id||user?.userId,params.get("needRequestId"),params.get("needResponseItemId")])}/>;
}
function CheckoutWorkspaceInner(){
  const params=useSearchParams();
  const router=useRouter();
  const {user,isAuthLoading,carts,cartError,isMutatingCart,refreshCarts}=useStorefront();
  const owner=user?.id||user?.userId||null;
  const needRequestId=params.get('needRequestId'),needResponseItemId=params.get('needResponseItemId');
  const isNeed=Boolean(needRequestId&&needResponseItemId);
  const flow=isNeed?'need:'+needRequestId+':'+needResponseItemId:'cart';
  const selectedParam=params.get('items');
  const selection=useMemo(()=>selectedParam===null?null:[...new Set(selectedParam.split(',').filter(Boolean))],[selectedParam]);
  const draftState=useCheckoutDraft(owner,flow);
  const {draft,ready,save,flush,completeReceipt,pendingKey,setPendingKey,persistenceError,receiptIds:storedReceiptIds}=draftState;
  const [needData,setNeedData]=useState<{cart?:CovieCart;error?:string}>();
  const [needRevision,reloadNeed]=useState(0);
  const [address,setAddress]=useState<AddressValue|null>(null);
  const [quotes,setQuotes]=useState<Record<string,GroupQuote>>({});
  const [slots,setSlots]=useState<Record<string,{start:string;required:boolean}>>({});
  const [busy,setBusy]=useState(false);
  const [confirmedIds,setConfirmedIds]=useState<string[]|null>(null);
  const completedIds=confirmedIds??storedReceiptIds;
  const [commitError,setCommitError]=useState('');
  const [quoteRevision,refreshQuotes]=useState(0);
  const [failedGroup,setFailedGroup]=useState<{cartId:string;message:string}|null>(null);
  const [pendingMessage,setPendingMessage]=useState('');
  const [recoveryRevision,checkAgain]=useState(0);
  const [noRecordedReceipt,setNoRecordedReceipt]=useState(false);
  const commitLock=useRef(false);
  const [localAttemptKey,setLocalAttemptKey]=useState<string|null>(null);
  const attempt=useRef<{key:string;body:{groups:CommitGroup[]}}|null>(null);
  const isCurrent=useRef(owner);
  const active=useRef(false);
  const finalizing=useRef(false);
  const cartsRef=useRef(carts);
  useEffect(()=>{isCurrent.current=owner;cartsRef.current=carts},[owner,carts]);
  useEffect(()=>{active.current=true;return ()=>{active.current=false}},[]);
  useEffect(()=>{
    if(!owner||!isNeed||!needRequestId||!needResponseItemId)return;
    const controller=new AbortController();
    const base='/me/need-requests/'+encodeURIComponent(needRequestId);
    void Promise.all([clientApi<NeedDetail>(base,{signal:controller.signal}),clientApi<NeedResponse[]|{items?:NeedResponse[]}>(base+'/responses',{signal:controller.signal})]).then(([n,r])=>{
      if(controller.signal.aborted)return;
      const responses=Array.isArray(r.data)?r.data:r.data?.items??[];
      const response=responses.find(x=>x.items?.some(i=>i.id===needResponseItemId));
      const item=response?.items.find(x=>x.id===needResponseItemId);
      if(!n.ok||!r.ok||!n.data||!response||!item||!item.available||!item.actionable||!item.currentPrice){setNeedData({error:!n.ok||!r.ok?'Chưa thể kiểm tra báo giá. Vui lòng thử lại.':'Báo giá đã không còn khả dụng. Hãy kiểm tra lại nhu cầu.'});return}
      const quantity=n.data.type==='SERVICE'?1:Math.max(1,n.data.requestedQuantity??1);
      setNeedData({cart:{id:'need',version:response.version,cartType:n.data.type,merchantName:response.merchantName,merchantId:response.merchantId,locationName:response.merchantLocationName,merchantLocationId:response.merchantLocationId,items:[{id:item.id,locationVariantId:item.locationVariantId,catalogItemId:item.catalogItemId,variantId:item.variantId,itemName:item.catalogItemName,quantity,unitPrice:item.currentPrice,priceSnapshot:item.priceAtResponse?.amount,available:true}]}});
    });return ()=>controller.abort();
  },[owner,isNeed,needRequestId,needResponseItemId,needRevision]);
  const groups=useMemo(()=>isNeed?(needData?.cart?[defaultGroup(needData.cart,needData.cart.items.map(i=>i.id),draft?.need?{...draft.need,cartId:'need',cartItemIds:[]}:undefined)]:[]):selectedGroups(carts,draft,selection,owner),[isNeed,needData,carts,draft,selection,owner]);
  const missingSelection=useMemo(()=>{
    if(isNeed)return false;
    const requested=selection??draft?.groups.flatMap(g=>g.cartItemIds);
    return Boolean(requested?.some(id=>!groups.some(g=>g.cartItemIds.includes(id))));
  },[isNeed,selection,draft,groups]);
  const effectiveDraft=useMemo<CheckoutDraft>(()=>isNeed?{
    addressId:draft?.addressId,groups:[],
    need:{needRequestId:needRequestId!,needResponseItemId:needResponseItemId!,fulfillmentMethod:groups[0]?.fulfillmentMethod,paymentMethod:groups[0]?.paymentMethod,buyerNote:groups[0]?.buyerNote,appointmentStart:groups[0]?.appointmentStart}
  }:{addressId:draft?.addressId,groups},[isNeed,groups,draft?.addressId,needRequestId,needResponseItemId]);
  const effectiveRef=useRef(effectiveDraft);
  useEffect(()=>{effectiveRef.current=effectiveDraft},[effectiveDraft]);
  // On explicit cart selection, store just that selection and existing compatible group choices.
  // Keeping the explicit URL also ensures a refresh cannot accidentally select other lines.
  useEffect(()=>{
    if(!owner||!ready||isAuthLoading||(!isNeed&&cartError)||pendingKey||missingSelection||busy||finalizing.current)return;
    const next=JSON.stringify(effectiveDraft),previous=JSON.stringify(draft);
    if(next!==previous&&groups.length>0)save(effectiveDraft);
  },[owner,ready,isAuthLoading,cartError,pendingKey,missingSelection,isNeed,effectiveDraft,draft,groups.length,save,busy]);

  const onAddress=useCallback((a:AddressValue|null)=>{
    setAddress(a);
    // A missing/deleted restored address must remain visible until a verified replacement is chosen.
    if(a&&effectiveRef.current.addressId!==a.id){const next={...effectiveRef.current,addressId:a.id};effectiveRef.current=next;save(next)}
  },[save]);
  const changeGroup=useCallback((id:string,patch:Partial<CheckoutDraftGroup>)=>{
    setCommitError('');setFailedGroup(null);
    const current=effectiveRef.current;
    if(id==='need'&&current.need){
      const next={...current,need:{...current.need,...patch}};
      effectiveRef.current=next;save(next);
    }else{
      const next={...current,groups:current.groups.map(g=>g.cartId===id?{...g,...patch}:g)};
      effectiveRef.current=next;save(next);
    }
  },[save]);
  const onSlot=useCallback((id:string,start:string,required:boolean)=>{
    setSlots(old=>old[id]?.start===start&&old[id]?.required===required?old:{...old,[id]:{start,required}});
    const prior=id==="need"?effectiveRef.current.need?.appointmentStart:effectiveRef.current.groups.find(g=>g.cartId===id)?.appointmentStart;if(start&&prior!==start)changeGroup(id,{appointmentStart:start});
  },[changeGroup]);
  const onQuote=useCallback((id:string,value:GroupQuote)=>setQuotes(old=>({...old,[id]:value})),[]);
  const configs=groups.map(g=>{
    const cart=isNeed?needData?.cart:carts.find(c=>c.id===g.cartId);
    const needsAddress=g.fulfillmentMethod==='SELLER_DELIVERY'||g.fulfillmentMethod==='SERVICE';
    const slot=slots[g.cartId];
    const serviceReady=g.fulfillmentMethod!=='SERVICE'||(slot&&(!slot.required||Boolean(slot.start)));
    const body={source:isNeed?{type:'NEED_REQUEST',needRequestId,needResponseItemId}:{type:'CART',cartId:g.cartId,cartItemIds:g.cartItemIds},
      fulfillmentMethod:g.fulfillmentMethod,addressId:needsAddress?address?.id:undefined,paymentMethod:g.paymentMethod,voucherCode:!isNeed&&g.voucherCode?g.voucherCode:undefined,items:isNeed?cart?.items.map(i=>({locationVariantId:i.locationVariantId,quantity:i.quantity})):undefined};
    const eligible=Boolean(ready&&owner&&!isAuthLoading&&(isNeed||!cartError)&&!isMutatingCart&&!missingSelection&&g.fulfillmentMethod&&availableModes(cart).includes(g.fulfillmentMethod)&&g.paymentMethod&&(!needsAddress||address)&&serviceReady);
    return {cartId:g.cartId,isNeed,cart,draft:g,body,eligible,addressNeeded:needsAddress,key:JSON.stringify([owner,flow,cart?.version,address?.id,address?.version,body,slot?.start])} satisfies GroupConfig;
  });
  const quoteList=configs.map(c=>quotes[c.cartId]?.key===c.key&&validQuote(quotes[c.cartId].data)?quotes[c.cartId].data:undefined).filter((q):q is CheckoutQuote=>Boolean(q));
  const fullyQuoted=configs.length>0&&configs.length===quoteList.length&&configs.every(c=>c.eligible);
  const aggregate=summarizeQuotes(quoteList);
  const needsAddress=configs.some(c=>c.addressNeeded);
  const outOfBounds=!isNeed&&groups.length>0&&!checkoutWithinLimits(groups.map(g=>g.cartItemIds.length));
  const signature=JSON.stringify(configs.map((c,i)=>[c.cartId,c.key,quotes[c.cartId]?.data?.checkoutToken,quoteList[i]?.expiresAt,c.draft.buyerNote,slots[c.cartId]?.start,c.eligible]));
  const latestSignature=useRef(signature);
  useLayoutEffect(()=>{latestSignature.current=signature},[signature]);
  useEffect(()=>{
    if(!failedGroup||busy||pendingKey)return;
    const group=document.getElementById('checkout-group-'+failedGroup.cartId);
    group?.focus({preventScroll:true});group?.scrollIntoView({block:'start',behavior:'instant'});
  },[failedGroup,busy,pendingKey]);
  function resetQuotes(){setQuotes({});refreshQuotes(n=>n+1);}
  function handleFailure(response:{status:number;data:unknown;error?:string}):boolean{
    const failure=(response.data as {error?:{code?:string;details?:{cartId?:string}}}|null)?.error;
    const groupId=failure?.details?.cartId;
    // Only a definitive domain response means no new order was created.
    const rolledBack=Boolean(groupId&&configs.some(c=>c.cartId===groupId)&&failure?.code&&
      !['CHECKOUT_SESSION_CONSUMED','IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST'].includes(failure.code));
    if(![400,403,410,422].includes(response.status)&&!(response.status===409&&rolledBack))return false;
    const failedConfig=configs.find(c=>c.cartId===groupId)??(configs.length===1?configs[0]:undefined);
    const message=checkoutErrorMessage(response,{pickupAvailable:failedConfig?availableModes(failedConfig.cart).includes('PICKUP'):false,fallback:'Thông tin đơn hàng đã thay đổi. Vui lòng kiểm tra lại.'});
    if(groupId&&configs.some(c=>c.cartId===groupId))setFailedGroup({cartId:groupId,message});
    setCommitError(message);resetQuotes();void refreshCarts();return true;
  }
  const navigateReceipt=useCallback(async(r:Receipt)=>{
    if(!active.current||isCurrent.current!==owner||finalizing.current||!isReceipt(r))return;
    finalizing.current=true;commitLock.current=true;
    const ids=r.orders.map(o=>o.id);
    // Absorbing state: never go back to selection checks after a confirmed commit.
    setConfirmedIds(ids);
    const purchasedOffers=r.orders.flatMap(order=>{const selected=effectiveRef.current.groups.find(g=>g.cartId===order.cartId);const cart=cartsRef.current.find(c=>c.id===order.cartId);return cart?.cartType==="SERVICE"&&selected?cart.items.filter(i=>selected.cartItemIds.includes(i.id)).map(i=>i.locationVariantId):[];});
    if(owner&&!isNeed)for(const offerId of purchasedOffers)clearServicePreference(owner,offerId);
    // Record the receipt before discarding the old draft and refreshing any consumed lines.
    // Network failures cannot turn a confirmed order into an unavailable cart/error form.
    await settleCheckoutFollowups([completeReceipt(ids),Promise.resolve().then(()=>refreshCarts())]);
    if(!active.current||isCurrent.current!==owner)return;
    try {router.replace(receiptHref(ids));} catch {/* The matching receipt link remains available. */}
  },[completeReceipt,refreshCarts,owner,isNeed,router]);

  useEffect(()=>{
    if(owner&&storedReceiptIds&&!finalizing.current)void navigateReceipt({orders:storedReceiptIds.map(id=>({id}))});
  },[owner,storedReceiptIds,navigateReceipt]);

  useEffect(()=>{
    if(!pendingKey||!owner||busy||isNeed||finalizing.current||storedReceiptIds)return;
    const controller=new AbortController();
    let timer:ReturnType<typeof setTimeout>|undefined;
    const check=async()=>{
      const res=await clientApi<Receipt>('/checkouts/batch/result',{headers:{'Idempotency-Key':pendingKey},signal:controller.signal});
      if(controller.signal.aborted)return;
      if(res.status===200&&isReceipt(res.data)){void navigateReceipt(res.data);return}
      if(res.status===202){setPendingMessage('Hệ thống đang xác nhận đơn hàng. Không gửi yêu cầu mới.');setNoRecordedReceipt(false);timer=setTimeout(check,2000);return}
      if(res.status===404){setPendingMessage('Chưa ghi nhận kết quả của lần gửi trước. Kiểm tra giỏ hàng và danh sách đơn trước khi đặt lại.');setNoRecordedReceipt(true);void refreshCarts();return}
      setNoRecordedReceipt(false);setPendingMessage('Chưa thể kiểm tra kết quả lần gửi trước. Không đặt lại để tránh trùng đơn.');
    };
    void check();
    return ()=>{controller.abort();if(timer)clearTimeout(timer)};
  },[pendingKey,owner,busy,isNeed,recoveryRevision,navigateReceipt,refreshCarts,storedReceiptIds]);

  async function submit(){
    if(commitLock.current||finalizing.current||completedIds||pendingKey||!fullyQuoted||outOfBounds||!owner)return;
    commitLock.current=true;setBusy(true);setCommitError('');setFailedGroup(null);
    try{
      save(effectiveRef.current);
      // Draft save can fail independently; do not let failure fabricate an order.
      // For batch recovery the local idempotency handle must be durable before POST.
      await flush();
      if(latestSignature.current!==signature||!quoteList.every(validQuote)){setCommitError("Thông tin hoặc báo giá vừa thay đổi. Vui lòng kiểm tra lại.");resetQuotes();return;}
      if(!active.current||isCurrent.current!==owner)return;
      if(isNeed){
        const quote=quoteList[0];
        const result=await clientApi<{id?:string;orderId?:string;order?:{id?:string}}>('/checkouts/commit',{method:'POST',headers:{'Idempotency-Key':'checkout-'+quote.checkoutToken.slice(0,48)},body:{checkoutToken:quote.checkoutToken,buyerNote:groups[0].buyerNote||undefined,appointmentStart:slots.need?.start||undefined}});
        const id=result.data?.id||result.data?.orderId||result.data?.order?.id;
        if(result.ok&&id&&validReceiptIds([id])){await navigateReceipt({orders:[{id}]});return;}
        const code=(result.data as {error?:{code?:string}}|null)?.error?.code;
      if(result.status===409&&(code==='CHECKOUT_CHANGED'||code==='CHECKOUT_SESSION_EXPIRED')){
        // The previous request was definitively rejected: show fresh source/terms and require another deliberate click.
        setCommitError('Báo giá trước không còn hiệu lực. Hãy kiểm tra giá và điều kiện mới trước khi xác nhận lại.');
        setNeedData(undefined);resetQuotes();reloadNeed(n=>n+1);return;
      }
      if(!handleFailure(result))setCommitError('Không thể xác nhận kết quả của yêu cầu. Kiểm tra đơn hàng trước khi thử lại.');
        return;
      }
      const key=crypto.randomUUID();
      const body={groups:configs.map((c,i)=>({cartId:c.cartId,checkoutToken:quoteList[i].checkoutToken,appointmentStart:slots[c.cartId]?.start||undefined,buyerNote:c.draft.buyerNote||undefined}))};
      if(!setPendingKey(key)){setCommitError('Không thể lưu mã khôi phục. Hãy bật lưu trữ phiên trước khi đặt hàng.');return;}
      attempt.current={key,body};setLocalAttemptKey(key);
      const res=await clientApi<Receipt>('/checkouts/batch/commit',{method:'POST',headers:{'Idempotency-Key':key},body});
      if(res.ok&&isReceipt(res.data)){attempt.current=null;setLocalAttemptKey(null);await navigateReceipt(res.data);return;}
      if(handleFailure(res)){setPendingKey(null);attempt.current=null;setLocalAttemptKey(null);return;}
      setPendingMessage('Đang kiểm tra lần đặt hàng vừa gửi. Không gửi lại yêu cầu mới.');
    }catch{setCommitError('Kết nối bị gián đoạn. Kiểm tra kết quả trước khi thử lại.');}
    finally{if(!finalizing.current){commitLock.current=false;setBusy(false);}}
  }

  async function retrySameAttempt(){
    const request=attempt.current;
    if(commitLock.current||finalizing.current||completedIds||!request||request.key!==pendingKey||!owner)return;
    commitLock.current=true;setBusy(true);setNoRecordedReceipt(false);
    try{
      const response=await clientApi<Receipt>('/checkouts/batch/commit',{method:'POST',headers:{'Idempotency-Key':request.key},body:request.body});
      if(response.ok&&isReceipt(response.data)){attempt.current=null;setLocalAttemptKey(null);await navigateReceipt(response.data);return;}
      if(handleFailure(response)){setPendingKey(null);attempt.current=null;setLocalAttemptKey(null);return;}
      setPendingMessage('Chưa xác minh được kết quả. Hệ thống sẽ kiểm tra lại cùng mã yêu cầu.');
    }finally{if(!finalizing.current){commitLock.current=false;setBusy(false);checkAgain(i=>i+1);}}
  }
  if(owner&&completedIds)return <CheckoutProgress title="Đang hoàn tất đơn hàng…" message="CoVie đã ghi nhận mã đơn hàng. Đang mở trang xác nhận; không gửi lại yêu cầu." receiptLink={receiptHref(completedIds)}/>;
  if(owner&&busy)return <CheckoutProgress title="Đang gửi đơn hàng…" message="Vui lòng chờ xác minh kết quả, không gửi yêu cầu khác."/>;
  if(isAuthLoading||!ready&&owner&&!pendingKey)return <main id="main-content" className={'mercur-container py-8 '+styles.shell}><p role="status">Đang tải thông tin thanh toán…</p></main>;
  if(!user||!owner)return <main id="main-content" className={'mercur-container py-8 '+styles.shell}><h1 className={styles.heading}>Đăng nhập để thanh toán</h1><Link className={styles.link} href={'/login?next='+encodeURIComponent('/checkout'+(params.toString()?'?'+params.toString():''))}>Đăng nhập</Link></main>;

  return <main id="main-content" className={'mercur-container py-6 sm:py-8 '+styles.shell}>
    <h1 className={styles.heading}>Thanh toán</h1>
    <p className={styles.muted}>{isNeed?'Xác nhận báo giá đã chọn.':'Kiểm tra sản phẩm, địa chỉ và điều kiện giao dịch của từng cửa hàng.'}</p>
    {persistenceError&&<p role="status" className={styles.notice+' mt-3'}>{persistenceError}</p>}
    {pendingKey?<section className={styles.panel+' mt-5 space-y-3'}>
      <h2 className={styles.title}>Kiểm tra kết quả đặt hàng</h2>
      <p role="status">{busy?"Đang gửi đơn hàng…":pendingMessage||'Đang kiểm tra lần đặt hàng trước…'}</p>
      <button className={styles.secondary} disabled={busy} onClick={()=>checkAgain(i=>i+1)}>Kiểm tra lại</button>
      <Link href="/orders" className={styles.link}>Xem đơn hàng của tôi</Link>
      {noRecordedReceipt&&localAttemptKey===pendingKey&&<button disabled={busy} className={styles.secondary} onClick={()=>void retrySameAttempt()}>Thử lại đúng yêu cầu trước (không tạo đơn trùng)</button>}
      {noRecordedReceipt&&<button className={styles.secondary} onClick={()=>{setPendingKey(null);attempt.current=null;setLocalAttemptKey(null);setQuotes({});setPendingMessage('');setNoRecordedReceipt(false);void refreshCarts()}}>Tôi đã kiểm tra đơn hàng, quay lại xem giỏ</button>}
    </section>:isNeed&&!needData?.cart?<section className={styles.panel+" mt-5"}>{needData?.error?<p role="alert">{needData.error} <button className={styles.link} onClick={()=>reloadNeed(i=>i+1)}>Thử lại</button></p>:<p role="status">Đang tải báo giá đã chọn…</p>}</section>:cartError&&!isNeed?<p className={styles.alert+' mt-4'} role="alert">Chưa thể tải giỏ hàng. Vui lòng thử lại. <button className={styles.link} onClick={()=>void refreshCarts()}>Thử lại</button></p>:missingSelection||outOfBounds?<section className={styles.panel+' mt-5 space-y-3'}><p role="alert">{missingSelection?'Một số sản phẩm đã không còn khả dụng trong giỏ. Hãy kiểm tra lại lựa chọn trước khi đặt.':'Chọn tối đa 20 nhóm, 50 dòng mỗi cửa hàng/chi nhánh và 100 dòng mỗi lần đặt.'}</p><Link className={styles.secondary} href="/cart">Quay lại giỏ hàng</Link></section>:configs.length===0?<section className={styles.panel+' mt-5 space-y-3'}><p>Chưa có sản phẩm được chọn.</p><Link className={styles.secondary} href="/cart">Quay lại giỏ hàng</Link></section>:
      <div className={styles.layout}>
        <div className={styles.stack}>
          {needsAddress&&<section className={styles.panel}><h2 className={styles.title+" mb-3"}><MapPin/>Địa chỉ nhận hàng / phục vụ</h2><fieldset disabled={busy}><CheckoutAddressPicker ownerId={owner} selectedId={draft?.addressId} onChange={onAddress} recipient={user.displayName}/></fieldset></section>}
          {configs.map(c=><CheckoutGroup config={c} key={c.cartId} quote={quotes[c.cartId]} onQuote={onQuote} change={patch=>changeGroup(c.cartId,patch)} onSlot={onSlot} disabled={busy} quoteRevision={quoteRevision} failedMessage={failedGroup?.cartId===c.cartId?failedGroup.message:undefined}/>)}
        </div>
        <aside className={styles.panel+' '+styles.summary}>
          <h2 className={styles.title}>Tổng kết thanh toán</h2>
          <p className={styles.muted+' mt-1'}>{configs.length} {isNeed?'đơn từ báo giá':'đơn dự kiến'} · Mỗi cửa hàng xử lý độc lập</p>
          {fullyQuoted?<div className={styles.pricing}>
            <div className={styles.amountRow}><span>Tổng tiền hàng</span><span>{formatVnd(aggregate.goods)}</span></div>
            <div className={styles.amountRow}><span>Phí giao nhận đã xác định</span><span>{aggregate.pending>0&&aggregate.delivery===0?"Chưa xác định":formatVnd(aggregate.delivery)}</span></div>
            <div className={styles.amountRow}><span>Tổng ưu đãi</span><span>{aggregate.discount?'-'+formatVnd(aggregate.discount):formatVnd(0)}</span></div>
            <div className={styles.amountRow+' '+styles.totalRow}><span>{aggregate.pending?'Tạm tính chưa gồm phí':'Tổng thanh toán'}</span><span>{formatVnd(aggregate.known)}</span></div>
            {aggregate.pending>0&&<p className={styles.notice}>{aggregate.pending} đơn còn phí cần thỏa thuận. Tổng cuối cùng sẽ được cửa hàng xác nhận.</p>}
          </div>:<p role="status" className={styles.muted+' mt-3'}>Tổng phí sẽ hiển thị khi tất cả đơn được xác minh ({quoteList.length}/{configs.length}).</p>}
          {commitError&&<div className={styles.alert+' mt-3'} role="alert">{commitError} <Link href="/orders" className={styles.link}>Xem đơn hàng</Link></div>}
          <button data-testid="checkout-commit-btn" disabled={busy||!fullyQuoted||outOfBounds} className={styles.primary+' mt-4'} type="button" onClick={()=>void submit()}>{busy?'Đang gửi đơn…':configs.every(c=>c.draft.fulfillmentMethod==='SERVICE')?'Gửi yêu cầu hẹn lịch ('+configs.length+')':'Đặt hàng ('+configs.length+' đơn)'}</button>
          <p className={styles.muted+' mt-2 flex items-start gap-1.5'}><ShieldCheck size={16} className="shrink-0"/> Đặt hàng không có nghĩa là đã thanh toán. Nhà bán hàng sẽ xác nhận từng đơn.</p>
          <Link href="/cart" className={styles.link+' mt-3 block'}>Quay lại giỏ hàng</Link>
        </aside>
      </div>}
  </main>;
}
