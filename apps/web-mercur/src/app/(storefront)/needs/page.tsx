'use client';

import React,{useCallback,useEffect,useMemo,useRef,useState} from 'react';
import Link from 'next/link';
import {ArrowRight,ImagePlus,MapPin,Send,X} from 'lucide-react';
import {clientApi, CovieCategory,getCanonicalRootCategories} from '@/lib/covie-api';
import {useStorefront} from '@/components/enterprise/StorefrontContext';
import {deriveNeedText,optionalBudget,optionalWhole,kindLabel,kinds,needKind,needStatus,needDate,needError,pageItems,mergeById,vnToday,type NeedKind,type NeedRecord,type NeedPage} from '@/lib/need-ui';
import {normalizeNeedImage,MAX_NEED_IMAGES} from '@/lib/need-image';
import {NeedIcon,NeedImages,NeedMeta,NeedStatusBadge} from '@/components/needs/NeedShared';
import styles from '@/components/needs/needs.module.css';

type SavedAddress={id:string;label?:string;addressText?:string;defaultAddress?:boolean};
type Point={lat:number;lng:number};
function usableCategories(tree:CovieCategory[],kind:NeedKind){
 const target=kind==='SERVICE'?'SERVICE':'PRODUCT';
 const out:{id:string;name:string}[]=[];
 function visit(c:CovieCategory,path:string){
  const name=path?path+' / '+c.name:c.name;
  if(c.catalogType===target||c.catalogType==='BOTH')out.push({id:c.id,name});
  for(const child of c.children??[])visit(child,name);
 }
 getCanonicalRootCategories(tree).forEach(c=>visit(c,''));
 return out;
}
export default function NeedsPage(){
 const {user,isAuthLoading}=useStorefront();
 const owner=user?.id||user?.userId;
 return <main id="main-content" className={'mercur-container py-6 sm:py-9 '+styles.shell}>
  <h1 className={styles.heading}>Đăng nhu cầu</h1>
  <p className={styles.sub+' mt-1'}>Tìm mua sản phẩm, đồ thanh lý hoặc nhận báo giá dịch vụ từ các cửa hàng phù hợp.</p>
  {isAuthLoading?<p role="status" className={styles.panel+' mt-5'}>Đang kiểm tra tài khoản…</p>:owner?<NeedsWorkspace key={owner}/>:<section className={styles.panel+' mt-5 max-w-xl'} data-testid="needs-guest-card">
    <h2 className={styles.title}>Đăng nhập để đăng nhu cầu</h2>
    <p className={styles.sub+' mt-2'}>Bạn có thể mô tả điều mình cần và nhận báo giá trực tiếp từ các cửa hàng phù hợp trong khu vực.</p>
    <Link className={styles.primary+' mt-4'} href="/login?next=/needs">Đăng nhập để tạo yêu cầu <ArrowRight size={16}/></Link>
  </section>}
 </main>;
}

function NeedsWorkspace(){
 const [capability,setCapability]=useState<{enabled:boolean;error?:string}|null>(null);
 const [kind,setKind]=useState<NeedKind>('PRODUCT');
 const [body,setBody]=useState('');
 const [category,setCategory]=useState('');
 const [tree,setTree]=useState<CovieCategory[]>([]);
 const [categoriesError,setCategoriesError]=useState('');
 const [categoriesReady,setCategoriesReady]=useState(false);
 const [addresses,setAddresses]=useState<SavedAddress[]>([]);
 const [addressError,setAddressError]=useState('');
 const [addressReady,setAddressReady]=useState(false);
 const [location,setLocation]=useState('');
 const [point,setPoint]=useState<Point|null>(null);
 const [locating,setLocating]=useState(false);
 const [radius,setRadius]=useState('10');
 const [expiry,setExpiry]=useState('3');
 const [minBudget,setMinBudget]=useState('');
 const [maxBudget,setMaxBudget]=useState('');
 const [quantity,setQuantity]=useState('');
 const [desired,setDesired]=useState('');
 const [images,setImages]=useState<string[]>([]);
 const [imageError,setImageError]=useState('');
 const [processing,setProcessing]=useState(false);
 const [formError,setFormError]=useState('');
 const [submitting,setSubmitting]=useState(false);
 const [ambiguous,setAmbiguous]=useState(false);
 const [published,setPublished]=useState<NeedRecord|null>(null);
 const [needs,setNeeds]=useState<NeedRecord[]>([]);
 const [cursor,setCursor]=useState<string|null>(null);
 const [loadingRecent,setLoadingRecent]=useState(true);
 const [recentError,setRecentError]=useState('');
 const fileRef=useRef<HTMLInputElement>(null);
 const imageLock=useRef(false);
 const submitLock=useRef(false);
 const alive=useRef(false);
 const gpsSeq=useRef(0);
 const attempt=useRef<{key:string;request:Record<string,unknown>;identity:string}|null>(null);
 const recentController=useRef<AbortController|null>(null);
 const categoryController=useRef<AbortController|null>(null);
 const capabilityController=useRef<AbortController|null>(null);
 const addressController=useRef<AbortController|null>(null);
 const enhanced=capability?.enabled===true;
 const hasEnhancedDraft=kind==="RESALE"||Boolean(minBudget||maxBudget||desired||images.length);
 const categories=useMemo(()=>usableCategories(tree,kind),[tree,kind]);

 const loadCapability=useCallback(async()=>{
  capabilityController.current?.abort();const c=new AbortController();capabilityController.current=c;
  const r=await clientApi<{enhancedWritesEnabled:boolean}>('/me/need-requests/composer-capabilities',{signal:c.signal});
  if(c.signal.aborted)return;
  if(r.ok&&typeof r.data?.enhancedWritesEnabled==='boolean')setCapability({enabled:r.data.enhancedWritesEnabled});
  else setCapability({enabled:false,error:'Chưa kiểm tra được tính năng bổ sung. Bạn vẫn có thể đăng nhu cầu cơ bản.'});
 },[]);
 const loadCategories=useCallback(async()=>{
  categoryController.current?.abort();const c=new AbortController();categoryController.current=c;
  setCategoriesError('');
  const res=await clientApi<CovieCategory[]>('/categories/tree',{signal:c.signal});
  if(c.signal.aborted)return;
  if(res.ok&&Array.isArray(res.data)){setTree(res.data);setCategoriesReady(true);if(!res.data.length)setCategoriesError("Chưa có danh mục để đăng nhu cầu.")}
  else{setCategoriesReady(true);setCategoriesError(needError(res,'Không tải được danh mục.'))}
 },[]);
 const loadAddresses=useCallback(async()=>{
  addressController.current?.abort();const c=new AbortController();addressController.current=c;
  setAddressError('');
  const res=await clientApi<SavedAddress[]>('/me/addresses',{signal:c.signal});
  if(c.signal.aborted)return;
  if(res.ok&&Array.isArray(res.data))setAddresses(res.data);
  else setAddressError(needError(res,'Không tải được địa chỉ đã lưu.'));
  setAddressReady(true);
 },[]);
 const loadRecent=useCallback(async(next?:string)=>{
  recentController.current?.abort();const c=new AbortController();recentController.current=c;
  setLoadingRecent(true);setRecentError('');
  const res=await clientApi<NeedPage<NeedRecord>|NeedRecord[]>('/me/need-requests?limit=10'+(next?'&cursor='+encodeURIComponent(next):''),{signal:c.signal});
  if(c.signal.aborted)return;
  if(res.ok&&res.data&&(Array.isArray(res.data)||Array.isArray(res.data.items))){const p=pageItems(res.data);setNeeds(old=>next?mergeById(old,p.items):p.items);setCursor(p.hasMore&&p.nextCursor?p.nextCursor:null);}
  else setRecentError(needError(res,'Không tải được nhu cầu đã đăng.'));
  setLoadingRecent(false);
 },[]);
 useEffect(()=>{
  alive.current=true;const timer=setTimeout(()=>{void loadCapability();void loadCategories();void loadAddresses();void loadRecent()},0);
  return ()=>{clearTimeout(timer);alive.current=false;recentController.current?.abort();categoryController.current?.abort();addressController.current?.abort();capabilityController.current?.abort()};
 },[loadCapability,loadCategories,loadAddresses,loadRecent]);

 function locate(){
  if(!navigator.geolocation){setAddressError('Thiết bị không hỗ trợ định vị. Hãy chọn địa chỉ đã lưu.');return}
  setLocating(true);setAddressError('');const seq=++gpsSeq.current;
  navigator.geolocation.getCurrentPosition(p=>{
   if(seq!==gpsSeq.current||!alive.current)return;
   setPoint({lat:p.coords.latitude,lng:p.coords.longitude});setLocation('device');setLocating(false);
  },()=>{
   if(seq!==gpsSeq.current||!alive.current)return;
   setLocating(false);setAddressError('Chưa lấy được vị trí. Hãy cho phép định vị hoặc chọn địa chỉ của bạn.');
  },{enableHighAccuracy:false,timeout:12000,maximumAge:60000});
 }
 async function attach(files:FileList|null){
  if(!files||imageLock.current)return;
  const list=Array.from(files),free=MAX_NEED_IMAGES-images.length;
  if(list.length>free){setImageError('Bạn chỉ có thể thêm tối đa 3 ảnh.');if(fileRef.current)fileRef.current.value="";return;}
  imageLock.current=true;setProcessing(true);setImageError('');
  const added:string[]=[];
  try{for(const file of list)added.push(await normalizeNeedImage(file));if(alive.current)setImages(old=>[...old,...added].slice(0,MAX_NEED_IMAGES));}
  catch(error){if(alive.current)setImageError(error instanceof Error?error.message:'Không xử lý được ảnh.');}
  finally{imageLock.current=false;if(alive.current)setProcessing(false);if(fileRef.current)fileRef.current.value=''}
 }
 function buildRequest(){
  if(!enhanced&&hasEnhancedDraft)throw new Error("Tính năng bổ sung chưa khả dụng. Kiểm tra lại hoặc chủ động bỏ phần bổ sung trước khi đăng.");
  if(!category||!categories.some(c=>c.id===category))throw new Error('Chọn danh mục để cửa hàng tìm thấy nhu cầu phù hợp.');
  if(!location||location==='device'&&!point||location!=='device'&&!addresses.some(a=>a.id===location))throw new Error('Chọn địa chỉ đã lưu hoặc dùng vị trí hiện tại để tìm cửa hàng.');
  if(desired&&desired<vnToday())throw new Error('Ngày mong muốn không thể trước hôm nay.');
  const needType=kind==='SERVICE'?'SERVICE':'PRODUCT';
  return {...deriveNeedText(body),type:needType,listingKind:enhanced&&needType==='PRODUCT'?(kind==='RESALE'?'RESALE':'STANDARD'):undefined,categoryId:category,
   ...(enhanced?optionalBudget(minBudget,maxBudget):{}),requestedQuantity:kind==='SERVICE'?undefined:optionalWhole(quantity,'Số lượng',1),desiredOn:enhanced?desired||undefined:undefined,
   ...(location==='device'?point!:{addressId:location}),radiusMeters:Number(radius)*1000,referenceImages:enhanced&&images.length?images:undefined};
 }
 async function submit(e:React.FormEvent){
  e.preventDefault();if(submitLock.current||processing)return;
  setFormError('');setPublished(null);
  let request:Record<string,unknown>,key:string;
  try{
   if(ambiguous&&attempt.current){({request,key}=attempt.current);}
   else{
    const value=buildRequest(),identity=JSON.stringify([value,expiry]);
    if(!attempt.current||attempt.current.identity!==identity)attempt.current={key:crypto.randomUUID(),identity,request:{...value,expiresAt:new Date(Date.now()+Number(expiry)*86400000).toISOString()}};
    ({request,key}=attempt.current);
   }
  }catch(err){setFormError(err instanceof Error?err.message:'Kiểm tra lại thông tin nhu cầu.');return}
  submitLock.current=true;setSubmitting(true);
  try{
   const res=await clientApi<NeedRecord>('/me/need-requests',{method:'POST',headers:{'Idempotency-Key':key},body:request});
   if(!alive.current)return;
   if(res.ok&&res.data?.id){
    setPublished(res.data);setBody('');setImages([]);setMinBudget('');setMaxBudget('');setQuantity('');setDesired('');setAmbiguous(false);attempt.current=null;void loadRecent();
   }else{
    const blocked=(res.data as unknown as {error?:{code?:string}}|null)?.error?.code==="NEED_ENHANCED_WRITES_DISABLED";if(blocked)setCapability({enabled:false,error:"Tính năng bổ sung đang tạm dừng. Nội dung và ảnh của bạn vẫn được giữ nguyên."});
    const uncertain=!blocked&&(res.status===0||res.status>=500||(res.ok&&!res.data?.id));
    setAmbiguous(uncertain);
    setFormError(uncertain?'Chưa xác nhận được kết quả đăng. Thử lại cùng yêu cầu để tránh tạo bài trùng.':needError(res,'Chưa đăng được nhu cầu. Vui lòng kiểm tra lại.'));
    if(!uncertain)attempt.current=null;
   }
  }finally{submitLock.current=false;if(alive.current)setSubmitting(false)}
 }
 return <div className={styles.layout}>
  <section className={styles.panel} aria-label="Soạn nhu cầu">
    <form className="space-y-4" onSubmit={submit} noValidate>
     {published&&<div role="status" className={styles.good+' rounded-xl p-3 text-sm'}>Đã đăng nhu cầu. {needStatus(published).label}. <Link className={styles.link} href={'/needs/'+encodeURIComponent(published.id)}>Xem chi tiết</Link></div>}
     {formError&&<p role="alert" className={styles.alert}>{formError}</p>}
     <fieldset className="space-y-3 [&>legend+*]:mt-0" disabled={submitting||ambiguous}>
      <legend className="sr-only">Nội dung nhu cầu</legend>
      {capability&&!enhanced&&<div className={styles.notice}>{capability.error||"Hiện hỗ trợ đăng nhu cầu sản phẩm và dịch vụ cơ bản. Ảnh, ngân sách và đồ thanh lý chưa khả dụng."} <button className={styles.link} type="button" onClick={()=>void loadCapability()}>Kiểm tra lại</button>{hasEnhancedDraft&&<button className={styles.link+" block mt-2"} type="button" onClick={()=>{if(kind==="RESALE"){setKind("PRODUCT");setCategory("")}setImages([]);setMinBudget("");setMaxBudget("");setDesired("")}}>Bỏ phần bổ sung chưa được hỗ trợ</button>}</div>}
      <div className={styles.typeGrid} style={{gridTemplateColumns:"repeat("+(enhanced||kind==="RESALE"?3:2)+",minmax(0,1fr))"}} role="radiogroup" aria-label="Loại nhu cầu">
       {kinds.filter(k=>k!=="RESALE"||enhanced||kind==="RESALE").map(k=><label key={k} className={styles.typeButton}><input type="radio" name="need-kind" className="sr-only" checked={kind===k} onChange={()=>{setKind(k);setCategory('');if(k==='SERVICE')setQuantity('')}}/><NeedIcon kind={k}/>{kindLabel(k)}</label>)}
      </div>
      <div><label htmlFor="need-title" className="sr-only">Bạn cần tìm gì?</label><textarea id="need-title" maxLength={4000} className={styles.textArea} value={body} onChange={e=>setBody(e.target.value)} placeholder={kind==='SERVICE'?'Bạn cần dịch vụ gì? Mô tả địa điểm, yêu cầu và thời gian mong muốn…':kind==='RESALE'?'Bạn cần tìm đồ thanh lý nào? Mô tả mẫu mã, tình trạng hoặc yêu cầu…':'Bạn cần tìm gì? Mô tả sản phẩm, mẫu mã, số lượng hoặc yêu cầu…'}/><p className={styles.sub+' mt-1 text-right'}>{body.length}/4000</p></div>
      <div><label className={styles.label} htmlFor="need-category">Danh mục phù hợp</label><select className={styles.field} id="need-category" value={category} onChange={e=>setCategory(e.target.value)} required disabled={!categoriesReady||Boolean(categoriesError)}>
       <option value="">{categoriesReady?'Chọn danh mục':'Đang tải danh mục…'}</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
      </select>{categoriesError&&<p role="alert" className={styles.alert+' mt-2'}>{categoriesError} <button type="button" className={styles.link} onClick={()=>void loadCategories()}>Thử lại</button></p>}</div>
      <div><label className={styles.label} htmlFor="need-location"><MapPin size={15} className="mr-1 inline"/>Khu vực tìm mua</label>
       <div className={styles.locationRow}>
        <select id="need-location" className={styles.field} value={location} onChange={e=>{gpsSeq.current++;setLocating(false);setLocation(e.target.value)}} disabled={!addressReady}>
         <option value="">Chọn địa chỉ của bạn</option>{addresses.map(a=><option key={a.id} value={a.id}>{[a.label,a.addressText].filter(Boolean).join(' · ')||'Địa chỉ đã lưu'}</option>)}{point&&<option value="device">Vị trí thiết bị đã xác nhận</option>}
        </select>
        <button className={styles.secondary} type="button" onClick={locate} disabled={locating}>{locating?'Đang định vị…':'Dùng vị trí hiện tại'}</button>
       </div>
       {addressError&&<p role="alert" className={styles.notice+' mt-2'}>{addressError}</p>}
       {addressReady&&addresses.length===0&&<p className={styles.sub+' mt-2'}><Link className={styles.link} target="_blank" rel="noopener noreferrer" href="/me/addresses">Thêm địa chỉ mới</Link> · <button className={styles.link} type="button" onClick={()=>void loadAddresses()}>Tải lại địa chỉ</button></p>}
       <div className="mt-2 flex flex-wrap items-center gap-2"><label htmlFor="need-radius" className={styles.sub}>Tìm trong bán kính</label><select id="need-radius" className={styles.field+' !w-auto'} value={radius} onChange={e=>setRadius(e.target.value)}>{[5,10,15,25].map(r=><option value={r} key={r}>{r} km</option>)}</select></div>
       <p className={styles.sub+' mt-1'}>Cửa hàng chỉ thấy khu vực phù hợp, không thấy địa chỉ hoặc tọa độ riêng tư của bạn ở bài đăng.</p>
      </div>
      <div className={styles.optionalGrid}>
       {(enhanced||minBudget||maxBudget)&&<details className={styles.details}><summary>Ngân sách (tùy chọn){(minBudget||maxBudget)&&' · Đã nhập'}</summary><div className="mt-2 space-y-2"><label className={styles.label}>Từ (VNĐ)<input className={styles.field+' mt-1'} inputMode="numeric" value={minBudget} onChange={e=>setMinBudget(e.target.value)} placeholder="Không bắt buộc"/></label><label className={styles.label}>Đến (VNĐ)<input className={styles.field+' mt-1'} inputMode="numeric" value={maxBudget} onChange={e=>setMaxBudget(e.target.value)} placeholder="Không bắt buộc"/></label></div></details>}
       <details className={styles.details}><summary>Thời gian{desired?' · Đã chọn':''}</summary><div className="mt-2 space-y-2">{(enhanced||desired)&&<label className={styles.label}>Ngày mong muốn (tùy chọn)<input type="date" className={styles.field+' mt-1'} min={vnToday()} value={desired} onChange={e=>setDesired(e.target.value)}/></label>}<label className={styles.label}>Thời gian nhận báo giá<select className={styles.field+' mt-1'} value={expiry} onChange={e=>setExpiry(e.target.value)}>{[1,3,7].map(d=><option value={d} key={d}>{d} ngày</option>)}</select></label><p className={styles.sub}>Khác với ngày mong muốn mua hoặc thực hiện dịch vụ.</p></div></details>
       {kind!=='SERVICE'&&<details className={styles.details}><summary>Số lượng (tùy chọn){quantity?' · Đã nhập':''}</summary><label className={styles.label+' mt-2'}>Số lượng cần mua<input className={styles.field+' mt-1'} inputMode="numeric" value={quantity} onChange={e=>setQuantity(e.target.value)} placeholder="Chưa xác định"/></label></details>}
      </div>
      <p className={styles.sub}>Bài đăng nhận báo giá trong {expiry} ngày kể từ khi đăng.</p>
      {(enhanced||images.length>0)&&<div>
       <input type="file" accept="image/jpeg,image/png,image/webp" multiple hidden ref={fileRef} onChange={e=>void attach(e.currentTarget.files)}/>
       <button type="button" className={styles.secondary+' border-dashed'} disabled={!enhanced||processing||images.length>=MAX_NEED_IMAGES} onClick={()=>fileRef.current?.click()}><ImagePlus size={19}/>{processing?'Đang xử lý ảnh…':'Thêm ảnh tham khảo'} ({images.length}/3)</button>
       <p className={styles.sub+' mt-1'}>Ảnh chỉ được chia sẻ với cửa hàng phù hợp. Không đính kèm giấy tờ hoặc thông tin cá nhân.</p>
       {imageError&&<p role="alert" className={styles.alert+' mt-2'}>{imageError}</p>}
       {images.length>0&&<div className={styles.imageGrid}>{images.map((img,i)=><div key={i} className={styles.imageTile}><img src={'data:image/jpeg;base64,'+img} alt={'Ảnh tham khảo '+(i+1)}/><button className={styles.imageRemove} type="button" disabled={processing} aria-label={'Bỏ ảnh '+(i+1)} onClick={()=>setImages(old=>old.filter((_,j)=>j!==i))}><X size={15}/></button></div>)}</div>}
      </div>}
     </fieldset>
     <button className={styles.primary+' w-full'} data-testid="need-submit-btn" disabled={submitting||processing||!capability} type="submit"><Send size={18}/>{submitting?'Đang đăng…':ambiguous?'Kiểm tra lại lần đăng trước':'Đăng nhu cầu'}</button>
     {ambiguous&&<div className={styles.notice}><button className={styles.link} type="button" onClick={()=>void loadRecent()}>Kiểm tra danh sách nhu cầu</button>{' · '}<button className={styles.link} type="button" onClick={()=>{setAmbiguous(false);attempt.current=null;setFormError('')}}>Tôi đã kiểm tra, sửa bài</button></div>}
    </form>
  </section>
  <aside className={styles.stack}>
   <header className="flex flex-wrap items-center justify-between gap-2"><h2 className={styles.title}>Nhu cầu gần đây</h2><button className={styles.link} type="button" disabled={loadingRecent} onClick={()=>void loadRecent()}>Làm mới</button></header>
   {recentError&&<p role="alert" className={styles.alert}>{recentError} <button className={styles.link} onClick={()=>void loadRecent()}>Thử lại</button></p>}
   {loadingRecent&&<p role="status" className={styles.sub}>Đang tải nhu cầu…</p>}
   {!loadingRecent&&!recentError&&needs.length===0&&<p className={styles.panel+' '+styles.sub}>Bạn chưa đăng nhu cầu nào. Bài đăng và báo giá của bạn sẽ xuất hiện ở đây.</p>}
   {needs.map(n=><Link key={n.id} data-testid={'need-card-'+n.id} className={styles.card} href={'/needs/'+encodeURIComponent(n.id)}>
    <span className={styles.cardMedia}>{n.imageCount?<NeedImages need={n} single/>:<NeedIcon kind={needKind(n)} size={27}/>}</span>
    <div className={styles.cardMain}>
     <div className={styles.cardHead}><h3 className={styles.cardTitle}>{n.title}</h3><NeedStatusBadge need={n}/></div>
     {n.description&&n.description!==n.title&&<p className={styles.sub+' mt-1 line-clamp-2'}>{n.description}</p>}
     <div className="mt-1"><NeedMeta need={n}/></div>
     {n.expiresAt&&<p className={styles.sub+" mt-1"}>Hạn nhận báo giá: {needDate(n.expiresAt)}</p>}
     <p className="mt-2 text-sm font-semibold" style={{color:'var(--covie-accent-primary)'}}>{typeof n.responseCount==='number'?n.responseCount+' báo giá đang hiệu lực':'Xem báo giá'} <ArrowRight size={14} className="inline"/></p>
    </div>
   </Link>)}
   {cursor&&<button className={styles.secondary+' w-full'} type="button" disabled={loadingRecent} onClick={()=>void loadRecent(cursor)}>Xem thêm nhu cầu</button>}
  </aside>
 </div>
}
