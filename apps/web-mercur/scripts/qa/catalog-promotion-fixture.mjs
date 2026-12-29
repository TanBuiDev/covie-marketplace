// Read-only loopback fixture. Every amount below is synthetic test data, never production.
import { createServer } from 'node:http';
const currency='VND',merchant={id:'merchant',name:'Cửa hàng mẫu QA',slug:'merchant'};
const money=amount=>({amount,currency});
const ids=['sale','normal','expired','mismatch'];
const quotes=(now,start,end,price=45000,old=60000)=>({evaluatedAt:new Date(now).toISOString(),startsAt:new Date(start).toISOString(),endsAt:new Date(end).toISOString(),originalPrice:money(old),promotionalPrice:money(price)});
function rows(short=false) {
 const now=Date.now();
 return ids.map((id,index)=>({id,slug:id,name:['Trái cây hộp','Rau củ tươi','Trái cây hộp hết hạn','Trái cây hộp giá thay đổi'][index],type:'PRODUCT',listingKind:'STANDARD',inStock:true,variantId:id+'-v1',variantName:'Hộp tiêu chuẩn',locationId:'location',merchant,priceFrom:money(60000),primaryImage:{url:'/studio/item-fruits.jpg'},...(id==='sale'?{promotion:quotes(now,now-60000,now+(short?10000:600000))}:id==='expired'?{promotion:quotes(now,now-60000,now-1)}:id==='mismatch'?{promotion:quotes(now,now-60000,now+600000,45000,65000)}:{})}));
}
createServer((req,res)=>{
 if(req.method!=='GET'){res.writeHead(405);return res.end()}
 const u=new URL(req.url,'http://127.0.0.1'),path=u.pathname;
 let data={};if(path.endsWith('/categories')||path.endsWith('/location-areas')||path.endsWith('/categories/tree')||path.endsWith('/location-areas/browse'))data=[];
 if(path.endsWith('/catalog/items')){const items=rows(u.searchParams.get('q')==='expiry');data={page:{items,hasMore:false,pageNumber:1,pageSize:24,totalItems:items.length,totalPages:1}}}
 if(path.match(/\/catalog\/items\/[^/]+$/)){
   const id=path.split('/').at(-1),r=rows().find(x=>x.id===id)||rows()[0];
   data={...r,description:'Dữ liệu kiểm thử',resolvedLocation:{id:'location',name:'Chi nhánh mẫu',addressText:'Mẫu QA'},media:[{url:'/studio/item-fruits.jpg'}],variants:[{id:'sale-v1',name:'Hộp tiêu chuẩn',defaultVariant:true,optionValueIds:[],offer:{locationVariantId:'lv1',available:true,price:money(60000),stockQuantity:10,promotion:r.promotion}},{id:'sale-v2',name:'Hộp khác',defaultVariant:false,optionValueIds:[],offer:{locationVariantId:'lv2',available:true,price:money(30000),stockQuantity:10}}]};
 }
 if(path.endsWith('/catalog/items/ratings'))data=Object.fromEntries(rows().map(item=>[item.id,{averageRating:0,reviewCount:0}]));
 if(path.endsWith('/catalog/merchants/merchant'))data={...merchant,description:'Cửa hàng mẫu',locations:[{id:'location',name:'Chi nhánh QA',addressText:'Mẫu QA'}],contacts:[],reputation:{eligibleOrders:0,completedOrders:0,completionRateBasisPoints:0}};
 if(path.endsWith('/catalog/merchants/merchant/items'))data={page:{discoveryAsOf:u.searchParams.get('sort')==='DISCOVERY'?(u.searchParams.get('discoveryAsOf')||'2026-12-29T07:00:00Z'):null,items:rows()}};
 if(path.endsWith('/catalog/merchants/merchant/showcase'))data=null;
 if(path.endsWith('/reviews'))data={items:[],averageRating:0,reviewCount:0};
 if(path.endsWith('/suggestions'))data=[];
 if(path.endsWith('/me')||path.endsWith('/session'))res.statusCode=401;
 res.setHeader('content-type','application/json');res.end(JSON.stringify(data));
}).listen(34986,'127.0.0.1');
