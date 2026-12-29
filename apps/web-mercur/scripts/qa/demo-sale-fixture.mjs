// Local-only seller/sale fixture. No persistent writes; browser intercepts synthetic POST.
import {createServer} from 'node:http';
export const berry='01a2a860-3897-71f0-9ed2-c24db634c4af',cinnamon='01a2a437-9186-719b-a83b-af675fbce467';
export const bVariant='01a2a860-3898-7ebd-b817-09844615a28e',cVariant='01a2a437-918d-7284-ad85-7f66b795bccd',cream='01a2a437-918f-7dd9-b722-bfd18d4bb91a';
const merchant={id:'qa-demo',name:'QA demo',slug:'qa-demo',status:'ACTIVE',currentUserRole:'OWNER'};
const other={id:'qa-ordinary',name:'QA ordinary',slug:'qa-ordinary',status:'ACTIVE',currentUserRole:'OWNER'};
const all=[{id:berry,name:'Việt quất Úc đóng hộp',listingStatus:'ACTIVE'},{id:cinnamon,name:'Bánh cuộn quế',listingStatus:'ACTIVE'},{id:'unauthorized',name:'Không được phép',listingStatus:'ACTIVE'},{id:'inactive',name:'Không mở bán',listingStatus:'DRAFT'}];
const money=amount=>({amount,currency:'VND'});
const drafts=[{id:'good',status:'DRAFT',code:'DEMO-APPROVED',title:'DEMO hợp lệ',discountType:'PERCENT',discountValue:15,minOrderVnd:0,version:1},{id:'bad',status:'DRAFT',code:'VOUCHER',title:'Voucher thường',discountType:'FIXED_VND',discountValue:10000,minOrderVnd:100000,version:1},{id:'big',status:'DRAFT',code:'DEMO-TOO-HIGH',title:'DEMO quá mức',discountType:'PERCENT',discountValue:31,minOrderVnd:0,version:1}];
function items(live) {
 const now=Date.now();return all.slice(0,2).map((it,index)=>{
  const v=index===0?bVariant:cVariant,amount=index===0?60000:35000,price=money(amount),promo={originalPrice:price,promotionalPrice:money(amount*0.8),startsAt:new Date(now-60000).toISOString(),endsAt:new Date(now+600000).toISOString(),evaluatedAt:new Date(now).toISOString()};
  const offer={locationVariantId:'offer-'+v,available:live,stockQuantity:live?7:0,price,...(live?{promotion:promo}:{})};
  return {...it,slug:it.id,type:'PRODUCT',listingKind:'STANDARD',inStock:live,merchant,priceFrom:price,variantId:v,locationId:live?'active':'zero',resolvedLocation:{id:live?'active':'zero',name:'QA branch',addressText:'Fixture'},media:[{url:'/studio/item-fruits.jpg'}],description:'Fixture',...(live?{promotion:promo}:{}),variants:[{id:v,name:index===0?'Hộp':'Thường',defaultVariant:true,optionValueIds:[],offer},...(index===1?[{id:cream,name:'Thêm kem phô mai',optionValueIds:[],offer:{locationVariantId:'offer-cream',available:false,stockQuantity:0,price:money(45000)}}]:[])]};
 });
}
if(process.argv.includes('--fixture')){
 createServer((req,res)=>{
  if(req.method!=='GET'){res.writeHead(405);return res.end('No writes accepted by fixture');}
  const u=new URL(req.url,'http://127.0.0.1'),p=u.pathname;let data={};
  if(p==='/api/v1/me')data={id:'qa-user',displayName:'QA seller',email:'qa@example.test',accountStatus:'ACTIVE',roles:['BUYER']};
  if(p==='/api/v1/me/merchants')data=[merchant,other];
  if(p==='/api/v1/me/shopping/watches'||p==='/api/v1/chat/rooms'||p==='/api/v1/me/carts'||p.includes('/favorites')||p.endsWith('/location-areas')||p.endsWith('/categories')||p.endsWith('/location-areas/browse')||p.endsWith('/categories/tree'))data=[];
  if(p.endsWith('/auth/csrf'))data={token:'fixture-csrf'};
  if(p.match(/\/merchants\/qa-(demo|ordinary)\/deals$/))data={enabled:true,demoSaleOnly:p.includes('qa-demo'),allowedItemIds:[berry,cinnamon,'inactive'],deals:[],reports:[]};
  if(p.match(/\/merchants\/qa-(demo|ordinary)\/catalog-items$/))data=all;
  if(p.match(/\/merchants\/qa-(demo|ordinary)\/promotion-drafts$/))data=drafts;
  if(p.endsWith('/catalog/items')){const rows=items(u.searchParams.get('q')!=='zero');data={page:{discoveryAsOf:u.searchParams.get('sort')==='DISCOVERY'?(u.searchParams.get('discoveryAsOf')||'2026-12-29T07:00:00Z'):null,items:rows,hasMore:false,pageNumber:1,pageSize:24,totalItems:rows.length,totalPages:1}}}
  if(p.match(/\/catalog\/items\/[^/]+$/))data=items(u.searchParams.get('locationId')!=='zero').find(it=>p.endsWith('/'+it.id))||null;
  if(p.endsWith('/catalog/items/ratings'))data=Object.fromEntries(items(true).map(item=>[item.id,{averageRating:0,reviewCount:0}]));
  if(p.endsWith('/reviews'))data={items:[],rating:{averageRating:0,reviewCount:0}};
  if(p.endsWith('/suggestions'))data=[];
  res.setHeader('content-type','application/json');res.end(JSON.stringify(data));
 }).listen(35016,'127.0.0.1');
}
