
export type NeedKind='PRODUCT'|'SERVICE'|'RESALE';
export type Money={amount:number;currency:string};
export interface NeedRecord {
 id:string;title:string;description?:string;type:'PRODUCT'|'SERVICE';listingKind?:'STANDARD'|'RESALE';
 status?:string;moderationStatus?:string;categoryId:string;requestedQuantity?:number;
 budgetMinVnd?:number;budgetMaxVnd?:number;desiredOn?:string;imageCount?:number;areaLabel?:string;
 createdAt?:string;expiresAt?:string;radiusMeters?:number;responseCount?:number;fulfilledOrderId?:string;allowedActions?:string[];
 relatedOrders?:Array<{id:string;orderCode:string;status:string;createdAt?:string}>;hasMoreRelatedOrders?:boolean;
}
export interface QuoteItem {id:string;locationVariantId:string;catalogItemId:string;catalogItemName:string;variantId?:string;variantName?:string;priceAtResponse?:Money;currentPrice?:Money;available:boolean;actionable:boolean}
export interface NeedQuote {id:string;merchantId:string;merchantName:string;merchantLocationId:string;merchantLocationName:string;status:string;note?:string;version:number;createdAt?:string;items:QuoteItem[]}
export interface EligibleItem {locationVariantId:string;catalogItemId:string;variantId:string;catalogItemName:string;variantName?:string;currentPrice?:Money;available:boolean}
export interface MatchedNeed {need:NeedRecord;resolvedLocation:{id:string;name:string};buyerArea:{label?:string};distanceMeters?:number;alreadyResponded:boolean;responseConstraints?:{maxItems:number}}
export interface NeedPage<T> {items:T[];hasMore?:boolean;nextCursor?:string|null}
export const kinds:NeedKind[]=['PRODUCT','SERVICE','RESALE'];
export const kindLabel=(k:NeedKind)=>k==='SERVICE'?'Dịch vụ':k==='RESALE'?'Đồ thanh lý':'Sản phẩm';
export const needKind=(n:Pick<NeedRecord,'type'|'listingKind'>):NeedKind=>n.type==='SERVICE'?'SERVICE':n.listingKind==='RESALE'?'RESALE':'PRODUCT';
export function isOpen(n:NeedRecord,now=Date.now()){
 return n.status==='ACTIVE'&&(!n.expiresAt||Date.parse(n.expiresAt)>now)&&(!n.moderationStatus||['NOT_REQUIRED','APPROVED'].includes(n.moderationStatus));
}
export function needStatus(n:NeedRecord,now=Date.now()):{label:string;tone:'good'|'pending'|'danger'|'neutral'}{
 if(n.status==='FULFILLED')return {label:'Đã chuyển thành giao dịch',tone:'good'};
 if(n.status==='CANCELLED')return {label:'Đã dừng',tone:'neutral'};
 if(n.status==='EXPIRED'||n.expiresAt&&Date.parse(n.expiresAt)<=now)return {label:'Đã hết hạn',tone:'neutral'};
 if(n.moderationStatus==='PENDING')return {label:'Chờ duyệt',tone:'pending'};
 if(n.moderationStatus==='REJECTED')return {label:'Không được duyệt',tone:'danger'};
 if(n.moderationStatus==='HIDDEN')return {label:'Đã ẩn',tone:'neutral'};
 if(isOpen(n,now))return {label:'Đang nhận báo giá',tone:'good'};
 return {label:'Chưa xác định trạng thái',tone:'neutral'};
}
export function deriveNeedText(raw:string){
 const body=raw.trim();
 if(body.length<5||body.length>4000)throw new Error('Nội dung cần từ 5 đến 4.000 ký tự.');
 const compact=body.replace(/\s+/gu,' ');
 function clip(value:string,max:number){
  if(value.length<=max)return value;
  let prefix=value.slice(0,max-1).replace(/[\uD800-\uDBFF]$/u,'');
  const last=prefix.lastIndexOf(' ');if(last>max*.7)prefix=prefix.slice(0,last);
  return prefix.trimEnd()+'…';
 }
 return {title:clip(compact,220),queryText:clip(compact,500),description:body};
}
export function optionalWhole(raw:string,label:string,min=0){
 const s=raw.trim();
 if(!s)return undefined;
 if(!/^\d+$/u.test(s)||!Number.isSafeInteger(Number(s))||Number(s)<min)throw new Error(label+' phải là số nguyên hợp lệ.');
 return Number(s);
}
export function optionalBudget(minRaw:string,maxRaw:string){
 const budgetMinVnd=optionalWhole(minRaw,'Ngân sách thấp nhất'),budgetMaxVnd=optionalWhole(maxRaw,'Ngân sách cao nhất');
 if(budgetMinVnd!==undefined&&budgetMaxVnd!==undefined&&budgetMinVnd>budgetMaxVnd)throw new Error('Ngân sách thấp nhất không được vượt ngân sách cao nhất.');
 return {budgetMinVnd,budgetMaxVnd};
}
export const vnToday=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
export function needDate(iso?:string){if(!iso)return '';const d=new Date(iso);return Number.isFinite(d.getTime())?d.toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',dateStyle:'short',timeStyle:'short'}):''}
export function needDay(ymd?:string){return ymd&&/^\d{4}-\d{2}-\d{2}$/.test(ymd)?ymd.split('-').reverse().join('/'):''}
export function isVndPrice(p?:Money):p is Money{return p?.currency==='VND'&&Number.isSafeInteger(p.amount)&&p.amount>=0}
export function quoteActionable(need:NeedRecord,quote:NeedQuote,item:QuoteItem,now=Date.now()){return isOpen(need,now)&&quote.status==='ACTIVE'&&item.available===true&&item.actionable===true&&isVndPrice(item.currentPrice)}
export function pageItems<T>(value:NeedPage<T>|T[]):NeedPage<T>{return Array.isArray(value)?{items:value,hasMore:false}:value&&Array.isArray(value.items)?value:{items:[],hasMore:false}}
export function mergeById<T extends {id:string}>(old:T[],next:T[]){return [...new Map([...old,...next].map(x=>[x.id,x])).values()]}
export const referenceImagePath=(needId:string,index:number,merchantId?:string,locationId?:string)=>merchantId&&locationId
 ? '/api/v1/merchants/'+encodeURIComponent(merchantId)+'/need-requests/'+encodeURIComponent(needId)+'/images/'+index+'?locationId='+encodeURIComponent(locationId)
 : '/api/v1/me/need-requests/'+encodeURIComponent(needId)+'/images/'+index;

export function needError(response:{data:unknown;status:number},fallback:string){
 const code=(response.data as {error?:{code?:string}}|null)?.error?.code;
 const messages:Record<string,string>={
  NEED_ENHANCED_WRITES_DISABLED:'Tính năng bổ sung đang tạm dừng. Nội dung đã nhập của bạn vẫn được giữ.',
  NEED_CATEGORY_TYPE_MISMATCH:'Danh mục không phù hợp với loại nhu cầu. Vui lòng chọn lại.',
  NEED_EXPIRY_INVALID:'Thời gian nhận báo giá đã hết hạn. Vui lòng kiểm tra lại.',
  NEED_LOCATION_INVALID:'Không thể xác minh khu vực. Hãy chọn địa chỉ hoặc vị trí hiện tại khác.',
  NEED_STATE_CONFLICT:'Nhu cầu đã thay đổi. Vui lòng tải lại thông tin.',
  NEED_NOT_ACTIVE:'Nhu cầu không còn nhận báo giá.',
  NEED_RESPONSE_ALREADY_ACTIVE:'Chi nhánh đã có báo giá đang hiệu lực. Hãy kiểm tra báo giá trước khi gửi mới.',
  NEED_RESPONSE_STATE_CONFLICT:'Báo giá đã thay đổi. Hãy tải lại để xem trạng thái hiện tại.',
  NEED_RESPONSE_ITEM_LIMIT_EXCEEDED:'Bạn đã chọn quá nhiều mặt hàng cho một báo giá.',
  NEED_RESPONSE_ITEM_INVALID:'Một mặt hàng không còn đủ điều kiện báo giá. Kiểm tra và chọn lại.',
  NEED_RESPONSE_LOCATION_NOT_ELIGIBLE:'Chi nhánh không còn phù hợp với nhu cầu này.',
  NEED_SOURCE_INVALID:'Báo giá hoặc nhu cầu đã thay đổi. Vui lòng kiểm tra lại.',
  INSUFFICIENT_INVENTORY:'Mặt hàng không còn đủ số lượng khả dụng.',
  RESOURCE_NOT_FOUND:'Không tìm thấy thông tin hoặc tài khoản chưa được phép truy cập.',
  RATE_LIMIT_EXCEEDED:'Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau.',
  AUTHENTICATION_REQUIRED:'Phiên đăng nhập đã hết. Vui lòng đăng nhập lại.',
  VALIDATION_FAILED:'Thông tin chưa hợp lệ. Kiểm tra lại các trường và ảnh đã chọn.'
 };
 return code&&messages[code]?messages[code]:fallback;
}