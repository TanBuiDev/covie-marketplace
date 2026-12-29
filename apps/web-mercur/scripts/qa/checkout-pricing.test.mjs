import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validQuote,priceBreakdown,summarizeQuotes} from '../../src/lib/checkout-pricing.ts';
const base={checkoutToken:'fixture',expiresAt:new Date(Date.now()+60000).toISOString(),currency:'VND',fulfillmentMethod:'SELLER_DELIVERY',subtotal:360000,shippingFee:25000,knownTotal:385000,total:385000,promotion:{originalSubtotal:400000,itemDiscount:40000,shippingDiscount:0}};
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