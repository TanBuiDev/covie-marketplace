import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validQuote,normalizeQuote,priceBreakdown,summarizeQuotes,checkoutWithinLimits} from '../../src/lib/checkout-pricing.ts';
import {checkoutErrorMessage} from '../../src/lib/checkout-messages.ts';
const base={checkoutToken:'fixture',expiresAt:new Date(Date.now()+60000).toISOString(),currency:'VND',fulfillmentMethod:'SELLER_DELIVERY',subtotal:360000,shippingFee:25000,knownTotal:385000,total:385000,promotion:{originalSubtotal:400000,itemDiscount:40000,shippingDiscount:0}};
test('shipping policy failure is localized, actionable, and distinct from unavailable branch or unknown error',()=>{
 const missing={status:422,data:{error:{code:'CHECKOUT_LOCATION_UNAVAILABLE',message:'Shipping policy unavailable.'}}};
 assert.match(checkoutErrorMessage(missing,{pickupAvailable:true}),/chưa thiết lập chính sách giao tận nơi.+tự đến lấy/);
 assert.doesNotMatch(checkoutErrorMessage(missing,{pickupAvailable:false}),/tự đến lấy|Shipping policy/);
 assert.match(checkoutErrorMessage({status:422,data:{error:{code:'CHECKOUT_LOCATION_UNAVAILABLE',message:'Location unavailable.'}}}),/Chi nhánh này/);
 assert.match(checkoutErrorMessage({status:422,data:{error:{code:'CHECKOUT_FULFILLMENT_NOT_SUPPORTED',message:'Destination is outside the supported coverage area.'}}}),/ngoài khu vực/);
 assert.doesNotMatch(checkoutErrorMessage({status:500,error:'SQLSTATE: 500 internal details'}),/SQLSTATE|internal/);
 assert.match(checkoutErrorMessage(undefined,{fallback:'Thông tin đơn hàng đã thay đổi.'}),/Thông tin đơn hàng/);
 assert.equal(normalizeQuote(missing.data),null);
});
test('aggregate fixed prices and per-shop discounts without double deduction',()=>{
 const b={...base,fulfillmentMethod:'PICKUP',subtotal:300000,shippingFee:0,knownTotal:300000,total:300000,promotion:{originalSubtotal:320000,itemDiscount:20000,shippingDiscount:0}};
 assert.deepEqual(summarizeQuotes([base,b]),{goods:720000,discount:60000,delivery:25000,known:685000,pending:0,total:685000});
});
test('negotiated fee remains unknown despite other priced orders',()=>{
 const b={...base,shippingFee:null,total:null,knownTotal:360000};
 assert.equal(priceBreakdown(b).delivery,null);
 assert.equal(summarizeQuotes([base,b]).total,null);
 assert.equal(summarizeQuotes([base,b]).pending,1);
});
test('service fee not applicable is not negotiated; explicit zero valid',()=>{
 const s={...base,fulfillmentMethod:'SERVICE',shippingFee:null,total:360000,knownTotal:360000};
 assert.equal(priceBreakdown(s).pending,false);
 assert.equal(validQuote({...base,shippingFee:0,knownTotal:360000,total:360000}),true);
});
test('reject absent, expired, malformed and non-VND quotes',()=>{
 assert.equal(validQuote(base),true);
 for(const q of [null,{}, {...base,expiresAt:'2020-01-01'}, {...base,total:undefined},{...base,currency:'USD'},{...base,knownTotal:-1},{...base,shippingFee:NaN}])assert.equal(validQuote(q),false);
});
test('shipping voucher shows original fee and subtracts discount once',()=>{
 const q={...base,shippingFee:5000,knownTotal:365000,total:365000,promotion:{...base.promotion,originalFee:25000,shippingDiscount:20000}};
 assert.deepEqual(priceBreakdown(q),{goods:400000,discount:60000,delivery:25000,known:365000,total:365000,pending:false});
});
test('Spring NON_NULL wire shape normalizes negotiated delivery and service without inventing zero',()=>{
 const {shippingFee,total,...rest}=base;
 const negotiated=normalizeQuote({...rest,knownTotal:360000});
 assert.equal(negotiated.shippingFee,null);assert.equal(negotiated.total,null);
 assert.equal(priceBreakdown(negotiated).pending,true);
 const service=normalizeQuote({...rest,fulfillmentMethod:'SERVICE',knownTotal:360000,total:360000});
 assert.equal(service.shippingFee,null);assert.equal(priceBreakdown(service).pending,false);
 assert.equal(normalizeQuote({...rest,fulfillmentMethod:'PICKUP'}),null);
 assert.equal(normalizeQuote({...rest,total:385000}),null);
 assert.equal(normalizeQuote({...rest,shippingFee:25000}),null);
});
test('batch limits match backend: 20 groups, 50 rows per group, 100 overall',()=>{
 assert.equal(checkoutWithinLimits([50,50]),true);
 assert.equal(checkoutWithinLimits(Array(20).fill(5)),true);
 for(const spans of [[],[51],[50,50,1],Array(21).fill(1),[0],[2.5]])assert.equal(checkoutWithinLimits(spans),false);
});