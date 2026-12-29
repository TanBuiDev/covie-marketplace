// Ephemeral loopback GET-only catalog; no production or provider calls.
import {createServer} from 'node:http';
const root={id:'qa-root',slug:'cong-nghe',name:'Công nghệ QA',catalogType:'BOTH',sortOrder:0};
const child={id:'qa-child',slug:'man-hinh',name:'Màn hình QA',catalogType:'PRODUCT',parentId:root.id,sortOrder:1};
const merchant={id:'qa-shop',name:'QA Shop',slug:'qa-shop',description:'Fixture only',locations:[],contacts:[]};
const money=amount=>({amount,currency:'VND'});
const rows=Array.from({length:51},(_,i)=>({id:'qa-'+(i+1),slug:'qa-'+(i+1),name:'Sản phẩm QA '+(i+1),type:'PRODUCT',listingKind:'STANDARD',merchant,priceFrom:money(100000+i),primaryImage:{url:'/studio/cat-home-care.jpg'},inStock:true}));
const calls=[], seen=new Map();
let treeMode='ok';
function failure(mode,n){
 if(mode==='short'&&n===1)return {status:429,retry:'1'};
 if(mode==='manual'&&n===1)return {status:429,retry:'2'};
 if(mode==='persistent')return {status:429,retry:'2'};
 if(mode==='server-once'&&n===1)return {status:503};
 if(mode==='server-persistent')return {status:503};
 if(mode==='malformed')return {status:200,body:'{bad'};
 if(mode==='invalid')return {status:200,body:'{}'};
 return null;
}
createServer((req,res)=>{
 if(req.method!=='GET'){res.writeHead(405);return res.end()}
 const url=new URL(req.url,'http://127.0.0.1'),p=url.pathname,q=url.searchParams;
 if(p==='/qa/report')return res.end(JSON.stringify(calls));
 if(p==='/qa/reset'){calls.length=0;seen.clear();treeMode='ok';return res.end('ok')}
 if(p==='/qa/tree'){treeMode=q.get('mode')||'ok';return res.end('ok')}
 calls.push({path:p,query:q.toString(),xff:req.headers['x-forwarded-for']||null,hasCookie:!!req.headers.cookie,hasAuth:!!req.headers.authorization});
 const key=p+'?'+q.toString(),n=(seen.get(key)||0)+1;seen.set(key,n);
 let data={},state=null;
 if(p.endsWith('/categories/tree')){
   state=failure(treeMode,n);data=[{...root,children:[child,{id:'qa-both-child',slug:'qa-both-child',name:'QA Both',catalogType:'BOTH',parentId:root.id,sortOrder:2},{id:'qa-service-child',slug:'qa-service-child',name:'QA Service',catalogType:'SERVICE',parentId:root.id,sortOrder:3}]}];
 }
 if(p.endsWith('/location-areas/browse'))data=[];
 if(p.endsWith('/catalog/items')){
   state=failure(q.get('q'),n);const items=q.get('q')==='empty'?[]:rows;
   const size=Number(q.get('limit')||24),totalItems=items.length,totalPages=Math.ceil(totalItems/size),pageNumber=Math.max(1,Math.min(Number(q.get('page')||1),totalPages));
   data={page:{discoveryAsOf:q.get('sort')==='DISCOVERY'?(q.get('discoveryAsOf')||'2026-12-29T07:00:00Z'):null,items:items.slice((pageNumber-1)*size,pageNumber*size),pageNumber,pageSize:size,totalItems,totalPages,hasMore:pageNumber<totalPages,nextCursor:null}};
 }
 if(p.endsWith('/catalog/items/ratings'))data=Object.fromEntries((q.get('itemIds')||'').split(',').filter(Boolean).map(id=>[id,{averageRating:0,reviewCount:0}]));
 if(p.match(/\/catalog\/items\/qa-\d+$/)){
   const id=p.split('/').at(-1),row=rows.find(r=>r.id===id);
   data=row?{...row,description:'QA detail',media:[],variants:[{id:id+'-v',name:'QA',defaultVariant:true,optionValueIds:[],offer:{locationVariantId:id+'-lv',available:true,stockQuantity:7,price:row.priceFrom}}]}:null;
   if(!row)res.statusCode=404;
 }
 if(p.endsWith('/catalog/items/qa-failed'))state=failure('persistent',n);
 if(p.endsWith('/reviews'))data={items:[],rating:{reviewCount:0,averageRating:0}};
 if(p.endsWith('/suggestions'))data=[];
 if(p.endsWith('/catalog/deals')){
   const mode=q.get('merchantId');state=failure(mode,n);
   const now=Date.now(),d={id:'qa-deal',merchantId:merchant.id,merchantName:merchant.name,code:'QA-SALE',title:'QA sale',kind:'SALE',discountType:'PERCENT',discountValue:10,minimum:0,minQuantity:1,startsAt:new Date(now-60000).toISOString(),endsAt:new Date(now+600000).toISOString(),state:'ACTIVE',itemIds:['qa-1']};
   data={enabled:mode!=='disabled',offers:mode==='empty'||mode==='disabled'?[]:[{deal:d,products:{'qa-1':rows[0].name},productCards:[{...rows[0],variantId:'qa-v',variantName:'QA variant',locationId:'qa-location',promotion:{originalPrice:money(100000),promotionalPrice:money(90000),startsAt:d.startsAt,endsAt:d.endsAt,evaluatedAt:new Date(now).toISOString()}}]}],serverNow:new Date(now).toISOString()};
 }
 if(p.endsWith('/storefront/cms'))data={blocks:[],seo:{}};
 if(p.endsWith('/me')||p.endsWith('/session'))res.statusCode=401;
 res.setHeader('content-type','application/json');
 if(state){res.statusCode=state.status;if(state.retry)res.setHeader('Retry-After',state.retry);return res.end(state.body||JSON.stringify({error:{message:'fixture failure'}}))}
 res.end(JSON.stringify(data));
}).listen(35041,'127.0.0.1',()=>console.log('Catalog recovery fixture ready'));
