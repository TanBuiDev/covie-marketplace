'use client';
import React,{useCallback,useEffect,useId,useState} from 'react';
import { Store, Truck, Wallet, CalendarClock } from 'lucide-react';
import { clientApi,CovieCart,formatVnd } from '@/lib/covie-api';
import { CheckoutOffers } from '@/components/deals/offers';
import { SlotPicker } from '@/components/appointments/booking';
import type { CheckoutDraftGroup } from '@/lib/checkout-draft';
import { validQuote,normalizeQuote,priceBreakdown,type CheckoutQuote } from '@/lib/checkout-pricing';
import { checkoutErrorMessage } from '@/lib/checkout-messages';
import { CheckoutLine } from './CheckoutLine';
import styles from './checkout.module.css';

export type GroupQuote={key:string;data?:CheckoutQuote;error?:string};
export type GroupConfig={cartId:string;isNeed?:boolean;cart?:CovieCart;draft:CheckoutDraftGroup;key:string;body:Record<string,unknown>;eligible:boolean;addressNeeded:boolean};

export function availableModes(cart?:CovieCart):NonNullable<CheckoutDraftGroup['fulfillmentMethod']>[]{
  if(cart?.cartType==='SERVICE')return cart.serviceEnabled===false?[]:['SERVICE'];
  return [...(cart?.sellerDeliveryEnabled===false?[]:['SELLER_DELIVERY'] as const),...(cart?.pickupEnabled===false?[]:['PICKUP'] as const)];
}
export function defaultGroup(cart:CovieCart, ids:string[],existing?:CheckoutDraftGroup):CheckoutDraftGroup {
  const modes=availableModes(cart);
  const method=existing?.fulfillmentMethod&&modes.includes(existing.fulfillmentMethod)?existing.fulfillmentMethod:modes[0];
  return {...existing,cartId:cart.id,cartItemIds:ids,fulfillmentMethod:method,paymentMethod:existing?.paymentMethod??'COD'};
}

const queue:(()=>void)[]=[];
let activePreviews=0;
function withPreviewSlot<T>(signal:AbortSignal,work:()=>Promise<T>):Promise<T|undefined>{
  return new Promise(resolve=>{
    const start=()=>{
      if(signal.aborted){resolve(undefined);drain();return}
      activePreviews++;
      void work().then(resolve,()=>resolve(undefined)).finally(()=>{activePreviews--;drain()});
    };
    queue.push(start);drain();
  });
}
function drain(){while(activePreviews<4&&queue.length)queue.shift()!();}
function QuoteRunner({config,onQuote,revision}: {config:GroupConfig;onQuote:(id:string,q:GroupQuote)=>void;revision:number}) {
  const [renew,refresh]=useState(0);
  const {key,cartId,eligible}=config;
  // Key includes serialized body, address revision, cart revision and user.
  const bodyString=JSON.stringify(config.body);
  const pickupAvailable=availableModes(config.cart).includes('PICKUP');
  useEffect(()=>{
    if(!eligible)return;
    const controller=new AbortController();
    let expires:ReturnType<typeof setTimeout>|undefined;
    const timer=setTimeout(async()=>{
      const result=await withPreviewSlot(controller.signal,()=>clientApi<CheckoutQuote>('/checkouts/preview',{method:'POST',body:JSON.parse(bodyString),signal:controller.signal}));
      if(controller.signal.aborted)return;
      const normalized=result?.ok?normalizeQuote(result.data):null;
      if(!normalized||normalized.fulfillmentMethod!==JSON.parse(bodyString).fulfillmentMethod){
        onQuote(cartId,{key,error:checkoutErrorMessage(result,{pickupAvailable})});
        return;
      }
      const quote=normalized;
      onQuote(cartId,{key,data:quote});
      expires=setTimeout(()=>{onQuote(cartId,{key});refresh(x=>x+1)},Math.max(100,Date.parse(quote.expiresAt)-Date.now()));
    },600);
    return ()=>{controller.abort();clearTimeout(timer);if(expires)clearTimeout(expires)};
  },[eligible,bodyString,key,cartId,onQuote,revision,renew,pickupAvailable]);
  return null;
}

export function Pricing({quote}: {quote:CheckoutQuote}) {
  const p=priceBreakdown(quote);
  return <div className={styles.pricing} data-testid="checkout-preview-summary">
    <div className={styles.amountRow}><span>Tiền hàng / dịch vụ</span><span>{formatVnd(p.goods)}</span></div>
    <div className={styles.amountRow}><span>Ưu đãi</span><span>{p.discount?'-'+formatVnd(p.discount):formatVnd(0)}</span></div>
    <div className={styles.amountRow}><span>Phí giao nhận</span><span>{p.delivery!==null?formatVnd(p.delivery):p.pending?'Chờ cửa hàng báo phí':'Không áp dụng'}</span></div>
    <div className={styles.amountRow+' '+styles.totalRow}><span>{p.pending?'Tạm tính chưa gồm phí':'Tổng đơn hàng'}</span><span>{formatVnd(p.known)}</span></div>
    {p.pending&&<p className={styles.muted}>Chi phí giao nhận chưa được xác định. Cửa hàng sẽ xác nhận với bạn trước khi hoàn tất giao dịch.</p>}
  </div>;
}

export function CheckoutGroup({config,quote,onQuote,change,onSlot,disabled,quoteRevision,failedMessage}: {config:GroupConfig;quote?:GroupQuote;onQuote:(id:string,q:GroupQuote)=>void;change:(patch:Partial<CheckoutDraftGroup>)=>void;onSlot:(id:string,start:string,required:boolean)=>void;disabled:boolean;quoteRevision:number;failedMessage?:string}){
  const {cart,draft,eligible,cartId,key,addressNeeded}=config;
  const groupField=useId();
  const [revision,retry]=useState(0);
  const modes=availableModes(cart);
  const service=cart?.cartType==='SERVICE';
  // Retain persisted requested slot while the calendar performs its own availability check.
  const slotChange=useCallback((start:string,required:boolean)=>{onSlot(cartId,start,required)},[cartId,onSlot]);
  const current=quote?.key===key?quote:undefined;
  const currentQuote=current?.data&&validQuote(current.data)?current.data:undefined;
  return <section className={styles.panel} data-checkout-group={cartId} id={"checkout-group-"+cartId} tabIndex={-1}>
    <header className={styles.groupHead}>
      <div><h2 className={styles.title}><Store/>{cart?.merchantName||cart?.locationName||(cart?'Cửa hàng':'Đơn từ báo giá nhu cầu')}</h2>
      {cart?.locationName&&cart.locationName!==cart.merchantName&&<p className={styles.muted}>{cart.locationName}</p>}
      {cart&&<p className={styles.muted}>{service?'Dịch vụ':'Sản phẩm'} · {draft.cartItemIds.length} mặt hàng</p>}</div>
    </header>
    {failedMessage&&<p className={styles.alert+" mt-3"} role="alert">{failedMessage}</p>}
    {cart?<div>{cart.items.filter(i=>draft.cartItemIds.includes(i.id)).map(i=><CheckoutLine key={i.id} cart={cart} item={i} quoted={currentQuote?.items?.find(line=>line.locationVariantId===i.locationVariantId)}/>)}</div>:<p className={styles.muted+' mt-3'}>Đơn hàng dựa trên báo giá đã chọn cho nhu cầu tìm mua.</p>}
    <QuoteRunner config={{...config,eligible:eligible&&!disabled}} onQuote={onQuote} revision={revision+quoteRevision}/>
    {!config.isNeed&&cart?.merchantLocationId&&<CheckoutOffers location={cart.merchantLocationId} code={draft.voucherCode||''} disabled={disabled} choose={v=>change({voucherCode:v})}/>}
    <fieldset className={styles.section} disabled={disabled}>
      <legend className={styles.title+' mb-2'}>{service?<CalendarClock/>:<Truck/>}{service?'Thực hiện dịch vụ':'Hình thức giao nhận'}</legend>
      {modes.length===0&&<p className={styles.notice}>Chi nhánh chưa có hình thức nhận hàng phù hợp. Chưa thể đặt đơn.</p>}
      {!service&&cart?.sellerDeliveryEnabled===false&&modes.length===1&&modes[0]==='PICKUP'&&<p className={styles.muted+' mb-2'}>Chi nhánh hiện chỉ hỗ trợ tự đến lấy tại cửa hàng.</p>}
      {modes.map(mode=> <label className={styles.option} key={mode}>
        <input type="radio" name={groupField+'-fulfillment'} checked={draft.fulfillmentMethod===mode} onChange={()=>change({fulfillmentMethod:mode})}/>
        <span>{mode==='SERVICE'?'Thực hiện dịch vụ tại địa chỉ đã chọn':mode==='PICKUP'?'Tự đến lấy tại cửa hàng':'Cửa hàng giao tận nơi'}
          {draft.fulfillmentMethod===mode&&currentQuote&&mode!=='SERVICE'&&<span className={styles.muted+' block'}>{currentQuote.shippingFee===null?'Cần thỏa thuận phí':currentQuote.shippingFee===0?'Không thu phí giao nhận':formatVnd(currentQuote.shippingFee)}</span>}
        </span>
      </label>)}
      {addressNeeded&&!eligible&&!service&&<p className={styles.muted+' mt-2'}>Cần địa chỉ nhận hàng hợp lệ để kiểm tra giao nhận.</p>}
      {service&&cart?.merchantLocationId&&<div className="mt-3"><SlotPicker location={cart.merchantLocationId} onChange={slotChange} initial={draft.appointmentStart} refresh={revision+quoteRevision}/></div>}
    </fieldset>
    <fieldset className={styles.section} disabled={disabled}>
      <legend className={styles.title+' mb-2'}><Wallet/>Phương thức thanh toán</legend>
      {(['COD','BANK_TRANSFER_NEGOTIATED'] as const).map(method=><label key={method} className={styles.option}>
        <input type="radio" name={groupField+'-payment'} checked={draft.paymentMethod===method} onChange={()=>change({paymentMethod:method})}/>
        <span>{method==='COD'?'Thanh toán khi nhận / hoàn tất (COD)':'Chuyển khoản thỏa thuận'}<span className={styles.muted+' block'}>{method==='COD'?'Thanh toán trực tiếp khi giao dịch hoàn tất.':'Thống nhất với cửa hàng; không chuyển tiền tại bước này.'}</span></span>
      </label>)}
    </fieldset>
    {<div className={styles.section}><label className={styles.title+' mb-2'} htmlFor={groupField+'-note'}>Ghi chú cho cửa hàng (không bắt buộc)</label>
      <textarea id={groupField+'-note'} className={styles.note} maxLength={500} disabled={disabled} value={draft.buyerNote||''} onChange={e=>change({buyerNote:e.target.value})} placeholder="Lưu ý khi giao nhận hoặc thực hiện dịch vụ"/></div>}
    {currentQuote?<Pricing quote={currentQuote}/>:current?.error?<div role="alert" className={styles.alert+' mt-4'}>{current.error} <button className={styles.link} type="button" disabled={disabled} onClick={()=>{onQuote(cartId,{key});retry(i=>i+1)}}>Thử lại</button></div>:<p role="status" className={styles.muted+' mt-4'}>{eligible?'Đang cập nhật báo giá…':'Chọn đầy đủ thông tin để kiểm tra chi phí.'}</p>}
  </section>;
}
