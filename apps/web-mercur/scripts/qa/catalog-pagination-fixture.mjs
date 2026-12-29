// Read-only loopback fixture for catalog-pagination-browser.mjs. Not production data.
import { createServer } from 'node:http';
const root={id:'root',slug:'cong-nghe',name:'Công nghệ',catalogType:'PRODUCT'};
const child={id:'child',slug:'man-hinh',name:'Màn hình',catalogType:'PRODUCT',parentId:'root'};
const names=['Bộ bàn làm việc','Bộ tấm ốp tường','Màn hình máy tính','Thiết bị văn phòng'];
const products=Array.from({length:242},(_,i)=>({id:'test-'+(i+1),slug:'sp-'+(i+1),name:names[i%4]+' '+(i+1),type:'PRODUCT',listingKind:'RESALE',categoryId:i<50?'child':'other',merchant:{id:'demo',name:'Cửa hàng Chợ Xanh',slug:'demo'},priceFrom:{amount:100000+i,currency:'VND'},primaryImage:{url:'/studio/cat-home-care.jpg'}}));
const server=createServer((req,res)=>{
 const {pathname,searchParams:s}=new URL(req.url,'http://127.0.0.1');
 let data={};if(req.method!=='GET'){res.writeHead(405);return res.end();}
 if(pathname.endsWith('/categories/tree')) data=[{...root,children:[child]}];
 if(pathname.endsWith('/catalog/items/ratings')) data=Object.fromEntries((s.get('itemIds')||'').split(',').filter(Boolean).map(id=>[id,{averageRating:0,reviewCount:0}]));
 if(pathname.endsWith('/categories')) data=!s.has('parentId')?[root]:s.get('parentId')==='root'?[child]:[];
 if(pathname.endsWith('/location-areas')||pathname.endsWith('/location-areas/browse'))data=[];
 if(pathname.endsWith('/catalog/items')){
  const c=s.get('categoryId'),q=s.get('q'),size=Number(s.get('limit')||24),wanted=Number(s.get('page')||1);
  let items=products.filter(p=>(!c||(['root','child'].includes(c)&&p.categoryId==='child'))&&(!q||p.name.toLocaleLowerCase('vi').includes(q.toLocaleLowerCase('vi'))));
  if(s.get('sort')==='PRICE_DESC')items=items.toReversed();
  const totalItems=items.length,totalPages=Math.ceil(totalItems/size),pageNumber=Math.max(1,Math.min(wanted,totalPages));
  data={page:{discoveryAsOf:s.get('sort')==='DISCOVERY'?(s.get('discoveryAsOf')||'2026-12-29T07:00:00Z'):null,items:items.slice((pageNumber-1)*size,pageNumber*size),hasMore:pageNumber<totalPages,nextCursor:null,pageNumber,pageSize:size,totalItems,totalPages}};
 }
 if(pathname.endsWith('/reviews')) data={items:[],rating:{averageRating:0,reviewCount:0}};
 if(pathname.endsWith('/me')||pathname.endsWith('/session'))res.statusCode=401;
 res.setHeader('content-type','application/json');res.end(JSON.stringify(data));
});
server.listen(Number(process.env.COVIE_TEST_API_PORT||34876),'127.0.0.1');
