'use client';

import React,{useCallback,useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {RefreshCw,Send,MessageSquare,Store} from 'lucide-react';
import {clientApi,formatVnd} from '@/lib/covie-api';
import {useSeller} from '@/components/seller-core/seller-context';
import {MercurBadge,MercurContainer,MercurPageHeader,SingleColumnPage} from '@/components/seller-core/page-layouts';
import {kindLabel,kinds,needKind,needDate,needError,isVndPrice,pageItems,type NeedKind,type MatchedNeed,type EligibleItem,type NeedQuote,type NeedPage} from '@/lib/need-ui';
import {NeedMeta,NeedImages} from '@/components/needs/NeedShared';

const ui={ink:'var(--ms-fg-base)',muted:'var(--ms-fg-subtle)',surface:'var(--ms-bg-base)',border:'var(--ms-border-base)',brand:'var(--ms-brand)'};
const button='inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-semibold disabled:opacity-50';
const primary=button+' bg-emerald-700 border-emerald-700 text-white hover:bg-emerald-800';
const field='min-h-10 w-full min-w-0 rounded-lg border px-3 py-2 text-sm';
const fieldStyle={backgroundColor:ui.surface,borderColor:ui.border,color:ui.ink};
type EligiblePage=NeedPage<EligibleItem>&{maxResponseItems:number};
function keyOf(n:MatchedNeed){return n.need.id+':'+n.resolvedLocation.id;}
export default function SellerNeedsPage(){
 const {activeMerchant,scopeVersion}=useSeller();
 if(!activeMerchant?.id)return null;
 return <SellerNeedsWorkspace key={activeMerchant.id+':'+scopeVersion} merchantId={activeMerchant.id}/>;
}
function SellerNeedsWorkspace({merchantId}:{merchantId:string}){
 const [needs,setNeeds]=useState<MatchedNeed[]>([]);
 const [cursor,setCursor]=useState<string|null>(null);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');
 const [statusFilter,setStatusFilter]=useState<'ALL'|'OPEN'|'RESPONDED'>('ALL');
 const [kindFilter,setKindFilter]=useState<'ALL'|NeedKind>('ALL');
 const [selected,setSelected]=useState<MatchedNeed|null>(null);
 const [items,setItems]=useState<EligibleItem[]>([]);
 const [itemCursor,setItemCursor]=useState<string|null>(null);
 const [maxItems,setMaxItems]=useState(0);
 const [selectedIds,setSelectedIds]=useState<string[]>([]);
 const [note,setNote]=useState('');
 const [existing,setExisting]=useState<NeedQuote|null>(null);
 const [loadingQuote,setLoadingQuote]=useState(false);
 const [quoteError,setQuoteError]=useState('');
 const [sending,setSending]=useState(false);
 const [uncertain,setUncertain]=useState(false);
 const [confirmWithdraw,setConfirmWithdraw]=useState(false);
 const [notice,setNotice]=useState('');
 const alive=useRef(false);
 const listController=useRef<AbortController|null>(null);
 const quoteController=useRef<AbortController|null>(null);
 const submitLock=useRef(false);
 const formRef=useRef<HTMLDivElement>(null);
 const attempt=useRef<{key:string;payload:{merchantLocationId:string;locationVariantIds:string[];note?:string};identity:string}|null>(null);
 const withdrawKey=useRef<string|null>(null);
 const list=useCallback(async(next?:string)=>{
  listController.current?.abort();const c=new AbortController();listController.current=c;setLoading(true);setError('');
  const res=await clientApi<NeedPage<MatchedNeed>>('/merchants/'+encodeURIComponent(merchantId)+'/need-requests?limit=30'+(next?'&cursor='+encodeURIComponent(next):''),{signal:c.signal});
  if(c.signal.aborted)return;
  if(!res.ok||!res.data||!Array.isArray(res.data.items))setError(needError(res,'Không tải được nhu cầu phù hợp của cửa hàng.'));
  else{
   const p=pageItems(res.data);const valid=p.items.filter(n=>n?.need?.id&&n?.resolvedLocation?.id);
   setNeeds(old=>next?[...new Map([...old,...valid].map(n=>[keyOf(n),n])).values()]:valid);
   setCursor(p.hasMore&&p.nextCursor?p.nextCursor:null);
  }
  setLoading(false);
 },[merchantId]);
 useEffect(()=>{alive.current=true;const timer=setTimeout(()=>void list(),0);return()=>{clearTimeout(timer);alive.current=false;listController.current?.abort();quoteController.current?.abort()}},[list]);

 function requestBase(n:MatchedNeed){return '/merchants/'+encodeURIComponent(merchantId)+'/need-requests/'+encodeURIComponent(n.need.id)}
 async function open(n:MatchedNeed,next?:string,preserve=false){
  if(submitLock.current||!n.resolvedLocation?.id)return;
  quoteController.current?.abort();const c=new AbortController();quoteController.current=c;
  if(!next&&!preserve){setSelected(n);setItems([]);setSelectedIds([]);setNote('');setExisting(null);setConfirmWithdraw(false);setNotice('');setUncertain(false);attempt.current=null;withdrawKey.current=null;setMaxItems(0)}
  setQuoteError('');setLoadingQuote(true);
  const base=requestBase(n),loc=encodeURIComponent(n.resolvedLocation.id);
  const [r,s]=await Promise.all([
   clientApi<EligiblePage>(base+'/eligible-items?locationId='+loc+'&limit=20'+(next?'&cursor='+encodeURIComponent(next):''),{signal:c.signal}),
   n.alreadyResponded&&!next?clientApi<NeedQuote>(base+'/response?locationId='+loc,{signal:c.signal}):Promise.resolve(null)
  ]);
  if(c.signal.aborted)return;
  if(!r.ok||!r.data||!Array.isArray(r.data.items))setQuoteError(needError(r,'Không tải được danh sách mặt hàng đủ điều kiện.'));
  else{
   const data=r.data;setItems(old=>next?[...new Map([...old,...data.items].map(i=>[i.locationVariantId,i])).values()]:data.items);
   setItemCursor(data.hasMore&&data.nextCursor?data.nextCursor:null);
   setMaxItems(data.maxResponseItems||n.responseConstraints?.maxItems||0);
  }
  if(s){
   if(s.ok&&s.data?.id&&s.data.merchantLocationId===n.resolvedLocation.id){
    setExisting(s.data);if(!preserve){setNote(s.data.note||'');setSelectedIds((s.data.items??[]).map(i=>i.locationVariantId));}
   }else setQuoteError(needError(s,'Không xác minh được báo giá đã gửi. Vui lòng thử lại.'));
  }
  setLoadingQuote(false);
  if(!next)requestAnimationFrame(()=>formRef.current?.scrollIntoView({block:'nearest',behavior:'smooth'}));
 }

 function toggle(id:string,on:boolean){
  setSelectedIds(old=>on?old.includes(id)||old.length>=maxItems?old:[...old,id]:old.filter(x=>x!==id));
 }
 async function verifyResponse(){
  if(!selected)return;
  const res=await clientApi<NeedQuote>(requestBase(selected)+'/response?locationId='+encodeURIComponent(selected.resolvedLocation.id));
  if(!alive.current)return;
  if(res.ok&&res.data?.id&&res.data.merchantLocationId===selected.resolvedLocation.id){
   setExisting(res.data);setNote(res.data.note||'');setSelectedIds((res.data.items??[]).map(i=>i.locationVariantId));setUncertain(false);attempt.current=null;setNotice('Đã tải lại báo giá còn lưu trên hệ thống.');void list();
  }else setQuoteError(needError(res,'Chưa xác nhận được báo giá. Hãy kiểm tra lại trước khi gửi mới.'));
 }
 async function submit(e:React.FormEvent){
  e.preventDefault();
  if(!selected||submitLock.current||loadingQuote||!maxItems||!selectedIds.length||selectedIds.length>maxItems||selected.alreadyResponded&&!existing||uncertain&&existing?.status==="ACTIVE")return;
  const needId=selected.need.id,locationId=selected.resolvedLocation.id;
  if(!locationId)return;
  // Newly chosen offers must be currently eligible at exactly this branch; an omitted paginated
  // existing item may be removed explicitly but never substituted with another branch's offer.
  const invalid=selectedIds.some(id=>!items.some(i=>i.locationVariantId===id&&i.available===true&&isVndPrice(i.currentPrice)));
  if(invalid&&!uncertain){setQuoteError('Có mặt hàng đã chọn chưa được xác minh hoặc không còn khả dụng. Hãy kiểm tra và chọn lại mặt hàng phù hợp.');return;}
  if(note.length>2000)return;
  submitLock.current=true;setSending(true);setQuoteError('');setNotice('');
  try{
   const payload={merchantLocationId:locationId,locationVariantIds:[...selectedIds],note:note.trim()||undefined};
   const path='/need-requests/'+encodeURIComponent(needId)+'/responses';
   let res;
   if(existing?.status==='ACTIVE'){
    res=await clientApi<NeedQuote>(path+'/'+encodeURIComponent(existing.id),{method:'PUT',headers:{'If-Match':'"v'+existing.version+'"'},body:{locationVariantIds:payload.locationVariantIds,note:payload.note}});
   }else{
    const signature=JSON.stringify(payload);
    if(!attempt.current||attempt.current.identity!==signature)attempt.current={key:crypto.randomUUID(),payload,identity:signature};
    res=await clientApi<NeedQuote>(path,{method:'POST',headers:{'Idempotency-Key':attempt.current.key},body:attempt.current.payload});
   }
   if(!alive.current)return;
   if(res.ok&&res.data?.id){
    setExisting(res.data);setUncertain(false);attempt.current=null;setNotice('Đã ghi nhận báo giá. Khách hàng có thể xem và nhắn cửa hàng.');void list();
   }else{
    const unknown=res.status===0||res.status>=500||(res.ok&&!res.data?.id);setUncertain(unknown);
    setQuoteError(unknown?'Chưa xác nhận được kết quả. Kiểm tra báo giá đã gửi trước khi sửa hoặc gửi mới.':needError(res,'Không gửi được báo giá. Hãy tải lại thông tin.'));
    if(!unknown&&existing?.status!=='ACTIVE')attempt.current=null;
   }
  }finally{submitLock.current=false;if(alive.current)setSending(false)}
 }
 async function withdraw(){
  if(!selected||!existing||existing.status!=='ACTIVE'||submitLock.current)return;
  submitLock.current=true;setSending(true);setQuoteError('');withdrawKey.current??=crypto.randomUUID();
  try{
   const res=await clientApi<NeedQuote>('/need-requests/'+encodeURIComponent(selected.need.id)+'/responses/'+encodeURIComponent(existing.id)+'/withdraw',{method:'POST',headers:{'Idempotency-Key':withdrawKey.current}});
   if(!alive.current)return;
   if(res.ok&&res.data){setExisting(res.data);setConfirmWithdraw(false);setNotice('Đã rút báo giá.');withdrawKey.current=null;void list();}
   else setQuoteError(needError(res,'Chưa xác nhận được việc rút báo giá.'));
  }finally{submitLock.current=false;if(alive.current)setSending(false)}
 }
 const visible=needs.filter(n=>(kindFilter==='ALL'||needKind(n.need)===kindFilter)&&(statusFilter==='ALL'||(statusFilter==='RESPONDED'?n.alreadyResponded:!n.alreadyResponded)));
 const unresolved=selectedIds.filter(id=>!items.some(i=>i.locationVariantId===id&&i.available===true&&isVndPrice(i.currentPrice)));
 return <SingleColumnPage>
  <MercurPageHeader title="Nhu cầu tìm mua" subtitle="Tiếp cận nhu cầu phù hợp với danh mục và phạm vi phục vụ của mỗi chi nhánh. Báo giá dựa trên mặt hàng đang bán." actions={<button type="button" className={button} style={fieldStyle} disabled={loading} onClick={()=>void list()}><RefreshCw size={15}/> Làm mới</button>}/>
  <div className={'grid gap-4 items-start '+(selected?'xl:grid-cols-[minmax(0,1fr)_minmax(320px,42%)]':'')}>
   <MercurContainer>
    <div className="flex flex-wrap justify-between items-center gap-2 p-4 border-b" style={{borderColor:ui.border}}>
     <div role="group" aria-label="Trạng thái báo giá" className="flex flex-wrap gap-1.5">{([['ALL','Tất cả'],['OPEN','Chưa báo giá'],['RESPONDED','Đã báo giá']] as const).map(([f,label])=><button key={f} type="button" aria-pressed={statusFilter===f} className="rounded-md border px-3 py-2 text-xs font-medium" style={{borderColor:ui.border,color:ui.ink,background:statusFilter===f?'var(--ms-bg-component)':'transparent'}} onClick={()=>setStatusFilter(f)}>{label}</button>)}</div>
     <label className="flex items-center gap-2 text-sm">Loại nhu cầu <select aria-label="Lọc loại nhu cầu" className={field+' !w-auto'} style={fieldStyle} value={kindFilter} onChange={e=>setKindFilter(e.target.value as 'ALL'|NeedKind)}><option value="ALL">Tất cả</option>{kinds.map(k=><option key={k} value={k}>{kindLabel(k)}</option>)}</select></label>
    </div>
    {loading&&<p role="status" className="p-4 text-sm" style={{color:ui.muted}}>Đang tải danh sách…</p>}
    {error&&<p role="alert" className="m-4 rounded-lg border p-3 text-sm" style={{borderColor:ui.border,color:'var(--ms-tag-red-text)'}}>{error} <button className="underline" onClick={()=>void list()}>Thử lại</button></p>}
    {!loading&&!error&&visible.length===0&&<p className="p-8 text-center text-sm" style={{color:ui.muted}}>Chưa có nhu cầu phù hợp với bộ lọc này.</p>}
    <div data-testid="seller-needs-list" className="divide-y" style={{borderColor:ui.border}}>
     {visible.map(n=><article key={keyOf(n)} data-testid={'seller-need-row-'+n.need.id} className="p-4 sm:p-5 min-w-0 grid gap-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
       <h2 className="text-base font-semibold break-words min-w-0 flex-1" style={{color:ui.ink}}>{n.need.title}</h2>
       <MercurBadge tone={n.alreadyResponded?'green':'blue'}>{n.alreadyResponded?'Đã báo giá':'Chưa báo giá'}</MercurBadge>
      </div>
      {n.need.description&&n.need.description!==n.need.title&&<p className="whitespace-pre-wrap break-words text-sm" style={{color:ui.muted}}>{n.need.description}</p>}
      <div style={{color:ui.muted}}><NeedMeta need={{...n.need,areaLabel:n.buyerArea?.label}}/></div>
      <p className="flex items-center gap-1.5 text-sm font-medium" style={{color:ui.ink}}><Store size={15}/> Chi nhánh phù hợp: {n.resolvedLocation.name}</p>
      {typeof n.distanceMeters==='number'&&<p className="text-xs" style={{color:ui.muted}}>Khoảng {Math.round(n.distanceMeters/1000)} km{n.need.expiresAt?' · Hạn báo giá '+needDate(n.need.expiresAt):''}</p>}
      <NeedImages need={n.need} merchantId={merchantId} locationId={n.resolvedLocation.id}/>
      <button className={n.alreadyResponded?button:primary} style={n.alreadyResponded?fieldStyle:undefined} data-testid={'seller-quote-btn-'+n.need.id} disabled={sending||Boolean(selected&&uncertain)} type="button" onClick={()=>void open(n)}><Send size={16}/>{n.alreadyResponded?'Xem / cập nhật báo giá':'Gửi báo giá'}</button>
     </article>)}
    </div>
    {cursor&&<div className="p-4"><button className={button+' w-full'} style={fieldStyle} disabled={loading} onClick={()=>void list(cursor)}>Xem thêm nhu cầu</button></div>}
   </MercurContainer>
   {selected&&<div ref={formRef} className="min-w-0 scroll-mt-4">
    <MercurContainer>
     <form onSubmit={submit} data-testid="seller-quote-form" className="space-y-4 p-4 sm:p-5 min-w-0">
      <header className="flex flex-wrap items-start justify-between gap-2">
       <div className="min-w-0 flex-1"><h2 className="font-semibold text-base break-words">{existing?.status==='ACTIVE'?'Cập nhật báo giá':'Gửi báo giá'}</h2><p className="text-sm break-words" style={{color:ui.muted}}>{selected.need.title}</p><p className="text-sm" style={{color:ui.muted}}>Chi nhánh: {selected.resolvedLocation.name}</p></div>
       <button type="button" className={button} style={fieldStyle} disabled={sending||uncertain} onClick={()=>{quoteController.current?.abort();setSelected(null)}}>Đóng</button>
      </header>
      {notice&&<p role="status" className="rounded-lg p-3 text-sm bg-emerald-50 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">{notice}</p>}
      {quoteError&&<div className="rounded-lg border p-3 text-sm" role="alert" style={{borderColor:ui.border,color:'var(--ms-tag-red-text)'}}>{quoteError} <button type="button" className="underline" disabled={sending} onClick={()=>uncertain?void verifyResponse():void open(selected,undefined,true)}>Kiểm tra lại</button></div>}
      {existing?.status==='ACTIVE'&&<Link className={button+' w-full'} style={fieldStyle} href="/seller/messages"><MessageSquare size={16}/> Hộp thư của cửa hàng</Link>}
      <fieldset disabled={sending||uncertain||loadingQuote} className="space-y-3">
       <legend className="text-sm font-semibold">Mặt hàng phù hợp {maxItems>0?'('+selectedIds.length+'/'+maxItems+')':''}</legend>
       {loadingQuote&&<p role="status" className="text-sm">Đang kiểm tra mặt hàng…</p>}
       {!loadingQuote&&!quoteError&&items.length===0&&<p className="text-sm" style={{color:ui.muted}}>Chi nhánh hiện không có mặt hàng đủ điều kiện để gửi báo giá.</p>}
       {items.map(i=>{const available=i.available===true&&isVndPrice(i.currentPrice);return <label key={i.locationVariantId} className="flex items-start gap-3 rounded-lg border p-3 min-w-0" style={{borderColor:ui.border}}>
        <input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-emerald-700" checked={selectedIds.includes(i.locationVariantId)} disabled={!available||(!selectedIds.includes(i.locationVariantId)&&selectedIds.length>=maxItems)} onChange={e=>toggle(i.locationVariantId,e.target.checked)}/>
        <span className="min-w-0 flex-1"><span className="block break-words font-medium text-sm">{i.catalogItemName}</span><span className="block text-xs break-words" style={{color:ui.muted}}>{i.variantName}</span><span className="block font-semibold text-sm">{available?'Đơn giá: '+formatVnd(i.currentPrice!.amount):'Chưa khả dụng'}</span></span>
       </label>})}
       {itemCursor&&<button type="button" className={button+' w-full'} style={fieldStyle} disabled={loadingQuote} onClick={()=>void open(selected,itemCursor)}>Xem thêm mặt hàng</button>}
       {unresolved.length>0&&<div className="space-y-2 rounded-lg border p-3 text-sm" style={{borderColor:ui.border}}>Có {unresolved.length} mặt hàng từ lựa chọn trước chưa được xác minh. Tải thêm mặt hàng hoặc bỏ khỏi báo giá:
        {unresolved.map(id=><button type="button" className={button+' block w-full text-left'} style={fieldStyle} key={id} onClick={()=>toggle(id,false)}>Bỏ {existing?.items.find(i=>i.locationVariantId===id)?.catalogItemName||'mặt hàng chưa xác minh'}</button>)}
       </div>}
       <label className="block text-sm font-medium">Ghi chú báo giá (tùy chọn)<textarea className={field+' mt-1 min-h-[88px] resize-y'} style={fieldStyle} value={note} maxLength={2000} onChange={e=>setNote(e.target.value)} placeholder="Ghi rõ điều kiện giao nhận hoặc tình trạng mặt hàng nếu có."/></label>
       <p className="text-xs" style={{color:ui.muted}}>Giá và tồn kho được kiểm tra lại từ chi nhánh khi khách hàng đặt. Không cam kết giao ngay nếu bạn chưa xác nhận khả năng giao hàng.</p>
      </fieldset>
      <button type="submit" className={primary+' w-full'} data-testid="seller-quote-submit" disabled={sending||loadingQuote||!selectedIds.length||selectedIds.length>maxItems||(!uncertain&&unresolved.length>0)||(selected.alreadyResponded&&!existing)||(uncertain&&existing?.status==="ACTIVE")}><Send size={16}/>{sending?'Đang gửi…':uncertain?'Thử lại yêu cầu trước':existing?.status==='ACTIVE'?'Lưu báo giá':'Gửi báo giá'}</button>
      {existing?.status==='ACTIVE'&&!uncertain&&(confirmWithdraw?<div className="rounded-lg border p-3 text-sm" style={{borderColor:ui.border}}>Rút báo giá này? Khách sẽ không thể đặt theo báo giá đã rút.<div className="flex gap-2 mt-2"><button type="button" className={button} style={fieldStyle} onClick={()=>setConfirmWithdraw(false)}>Giữ báo giá</button><button type="button" className={button} style={fieldStyle} disabled={sending} onClick={()=>void withdraw()}>Xác nhận rút</button></div></div>:<button type="button" className={button+' w-full'} style={fieldStyle} disabled={sending} onClick={()=>setConfirmWithdraw(true)}>Rút báo giá</button>)}
     </form>
    </MercurContainer>
   </div>}
  </div>
 </SingleColumnPage>;
}
