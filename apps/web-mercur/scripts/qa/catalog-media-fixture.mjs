// Reproducible, read-only loopback fixtures. SVG geometric sentinels test fit/crop;
// production upload handling is unmodified, independent QA also uses actual JPEG/WebP/PNG.
import {createServer} from 'node:http';
const port=Number(process.env.COVIE_MEDIA_TEST_PORT||34996);
const cases=[
 ['qa-food-tall','PRODUCT','STANDARD',[[739,1600,'#d7aa77']],true],
 ['qa-appliance','PRODUCT','RESALE',[[1050,1400,'#424048']]],
 ['qa-keyboard','PRODUCT','RESALE',[[640,138,'#e6e6e6']]],
 ['qa-roast-wide','PRODUCT','STANDARD',[[590,332,'#d8ae81'],[590,590,'#d8ae81']]],
 ['qa-alpha','PRODUCT','STANDARD',[[900,1200,'none'],[1000,700,'white'],[640,1100,'#181818'],[1600,400,'#e0bcdc']]],
 ['qa-service','SERVICE','STANDARD',[[1200,900,'#efe4ca']]],
 ['qa-service-tall','SERVICE','STANDARD',[[600,1300,'#9ac9ad']]],
 ['qa-fallback-service','SERVICE','STANDARD',[]],
 ['qa-editorial','SERVICE','STANDARD',[]],
 ['qa-local','PRODUCT','STANDARD',[]],
 ['qa-broken','PRODUCT','STANDARD',[[600,450,'white']]]
];
const merchant={id:'qa-merchant',name:'QA Merchant',slug:'qa-merchant',status:'ACTIVE',currentUserRole:'OWNER'};
const money=amount=>({amount,currency:'VND'});
function product(row) {
 const [id,type,listingKind,imgs,promo]=row,now=Date.now(),priceFrom=money(60000);
 const media=imgs.map((_,i)=>({id:id+'-'+(i+1),url:'/api/v1/catalog/items/'+id+'/images/'+id+'-'+(i+1)}));
 const promotion=promo?{originalPrice:priceFrom,promotionalPrice:money(45000),startsAt:new Date(now-60000).toISOString(),endsAt:new Date(now+600000).toISOString(),evaluatedAt:new Date(now).toISOString()}:undefined;
 const local=id==='qa-editorial'?'/studio/item-cleaning.jpg':id==='qa-local'?'/studio/item-produce.png':undefined;
 return {id,name:id,slug:id,type,listingKind,merchant,priceFrom,media,primaryMedia:media[0],primaryImageUrl:local,variantId:id+'-v',variantName:'Fixture sample',locationId:'qa-location',inStock:true,promotion,resolvedLocation:{id:'qa-location',name:'Fixture',addressText:'Fixture'},variants:[{id:id+'-v',name:'Fixture sample',defaultVariant:true,optionValueIds:[],offer:{locationVariantId:id+'-offer',price:priceFrom,available:true,stockQuantity:3,promotion}}]};
}
function image(w,h,bg) {
 // Four colored edge/corner marks + centered unwarped circle; transparent case has no background.
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="${bg}"/><rect width="${w*.09}" height="${h*.09}" fill="#d62132"/><rect x="${w*.91}" width="${w*.09}" height="${h*.09}" fill="#11a177"/><rect y="${h*.91}" width="${w*.09}" height="${h*.09}" fill="#204fe0"/><rect x="${w*.91}" y="${h*.91}" width="${w*.09}" height="${h*.09}" fill="#eca700"/><circle cx="${w/2}" cy="${h/2}" r="${Math.min(w,h)*.2}" fill="#13305e" stroke="#ababab" stroke-width="4"/></svg>`;
}
createServer((req,res)=>{
 if(req.method!=='GET'){res.writeHead(405);return res.end();}
 const u=new URL(req.url,'http://127.0.0.1'),p=u.pathname,rows=cases.map(product);let data={};
 const photo=p.match(/^\/api\/v1\/catalog\/items\/([^/]+)\/images\/([^/]+)$/)||p.match(/^\/api\/v1\/merchants\/qa-merchant\/catalog-items\/([^/]+)\/images\/([^/]+)$/);
 if(photo){
  const row=cases.find(c=>c[0]===photo[1]),n=Number(photo[2].split('-').at(-1))-1,raw=row?.[3]?.[n];
  if(!raw||photo[1]==='qa-broken'){res.writeHead(404);return res.end();}
  res.setHeader('content-type','image/svg+xml');return res.end(image(...raw));
 }
 if(p.endsWith('/catalog/items')){const filtered=u.searchParams.get('q')==='broken'?rows.filter(x=>x.id==='qa-broken'):rows;data={page:{discoveryAsOf:u.searchParams.get('sort')==='DISCOVERY'?(u.searchParams.get('discoveryAsOf')||'2026-12-29T07:00:00Z'):null,items:filtered,pageNumber:1,pageSize:24,totalItems:filtered.length,totalPages:1,hasMore:false}};}
 if(p.match(/\/catalog\/items\/[^/]+$/))data=rows.find(x=>p.endsWith('/'+x.id))||null;
 if(p.endsWith('/categories')||p.endsWith('/categories/tree')||p.endsWith('/location-areas')||p.endsWith('/location-areas/browse')||p.endsWith('/suggestions')||p.endsWith('/chat/rooms'))data=[];
 if(p.endsWith('/catalog/items/ratings'))data=Object.fromEntries((u.searchParams.get('itemIds')||'').split(',').filter(Boolean).map(id=>[id,{reviewCount:0,averageRating:0}]));
 if(p.endsWith('/reviews'))data={items:[],rating:{reviewCount:0,averageRating:0}};
 if(p.endsWith('/catalog/deals')){const r=rows[0];data={enabled:true,serverNow:new Date().toISOString(),offers:[{deal:{id:'qa-deal',merchantId:merchant.id,merchantName:merchant.name,code:'QA',title:'QA only',kind:'SALE',discountType:'PERCENT',discountValue:25,minimum:0,minQuantity:1,state:'ACTIVE',startsAt:r.promotion.startsAt,endsAt:r.promotion.endsAt,itemIds:[r.id]},products:{[r.id]:r.name},productCards:[r]}]};}
 if(p.endsWith('/catalog/merchants/qa-merchant'))data={...merchant,description:'QA Fixture',locations:[],contacts:[]};
 if(p.endsWith('/catalog/merchants/qa-merchant/items'))data={page:{discoveryAsOf:u.searchParams.get('sort')==='DISCOVERY'?(u.searchParams.get('discoveryAsOf')||'2026-12-29T07:00:00Z'):null,items:rows}};
 if(p.endsWith('/catalog/merchants/qa-merchant/showcase'))data=null;
 // Read-only fake seller session for the actual seller preview route.
 const seller=String(req.headers.cookie||'').includes('qa_media_session=synthetic');
 if(p==='/api/v1/me') {if(seller)data={id:'qa-seller',email:'seller@example.test',displayName:'QA Seller',accountStatus:'ACTIVE'};else res.statusCode=401;}
 if(p==='/api/v1/me/merchants')data=seller?[merchant]:[];
 if(p.includes('/me/shopping/watches')||p.endsWith('/me/carts')||p.includes('/favorites'))data=[];
 if(p.endsWith('/session'))res.statusCode=401;
 if(p.match(/^\/api\/v1\/merchants\/qa-merchant\/catalog-items\/[^/]+$/)){
  if(!seller){res.writeHead(403);return res.end();}
  const row=rows.find(x=>p.endsWith('/'+x.id));
  if(row)data={...row,categoryId:'qa-category',attributes:[],tags:[],listingStatus:'ACTIVE',moderationStatus:'APPROVED',version:1,allowedActions:[],media:row.media.map(m=>({...m,status:'READY'})),variants:row.variants.map(v=>({...v,allowedActions:[],status:'ACTIVE',version:1})),locationOffers:[]};
  else res.statusCode=404;
 }
 res.setHeader('content-type','application/json');res.end(JSON.stringify(data));
}).listen(port,'127.0.0.1');
