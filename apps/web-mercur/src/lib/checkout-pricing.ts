import type { Saving } from './deals';

export interface CheckoutQuote {
  checkoutToken:string;
  expiresAt:string;
  merchantLocationId?:string;
  subtotal:number;
  shippingFee:number|null;
  total:number|null;
  knownTotal:number;
  currency:string;
  fulfillmentMethod:string;
  promotion?:Saving|null;
  items?:Array<{locationVariantId:string;quantity:number;unitPrice:number;lineTotal:number}>;
}
export function validQuote(input: unknown): input is CheckoutQuote {
  if(!input||typeof input!=='object') return false;
  const q=input as CheckoutQuote;
  const money=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
  return typeof q.checkoutToken==='string'&&q.checkoutToken.length>0&&
    typeof q.expiresAt==='string'&&Number.isFinite(Date.parse(q.expiresAt))&&Date.parse(q.expiresAt)>Date.now()&&
    money(q.subtotal)&&money(q.knownTotal)&&(q.total===null||money(q.total))&&(q.shippingFee===null||money(q.shippingFee))&&q.currency==='VND';
}
export function priceBreakdown(q:CheckoutQuote) {
  return {goods:q.promotion?.originalSubtotal??q.subtotal,discount:(q.promotion?.itemDiscount??0)+(q.promotion?.shippingDiscount??0),
    delivery:q.shippingFee===null ? null : (q.promotion?.originalFee??q.shippingFee),
    known:q.knownTotal,total:q.total,pending:q.total===null};
}
export function summarizeQuotes(quotes:CheckoutQuote[]) {
  let goods=0, discount=0, delivery=0, known=0, pending=0;
  for(const q of quotes){const p=priceBreakdown(q);goods+=p.goods;discount+=p.discount;delivery+=p.delivery??0;known+=q.knownTotal;if(p.pending)pending++;}
  return {goods,discount,delivery,known,pending,total:pending?null:known};
}
