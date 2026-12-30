'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { Crosshair, MapPin, Search, Home, Building2, Tag, Plus, Check } from 'lucide-react';
import { clientApi } from '@/lib/covie-api';
import {
  addressKind, composeAddressText, parseAddressPoint, readAddressSuggestions,
  safeAddressAttribution, validAddressPoint, type AddressSuggestion, type GeoPoint, type AddressKind,
} from '@/lib/buyer-address-location';

const AddressMap = dynamic(() => import('./BuyerAddressMap'), {
  ssr: false,
  loading: () => <div role="status" className="grid h-[245px] place-items-center rounded-xl bg-stone-100 text-sm dark:bg-stone-800">Đang mở bản đồ…</div>,
});
class AddressMapBoundary extends React.Component<{onUnavailable:()=>void;children:React.ReactNode},{failed:boolean}> {
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true}}
  componentDidCatch(){this.props.onUnavailable()}
  render(){return this.state.failed?<p role="status" className="rounded-xl bg-stone-100 p-3 text-sm dark:bg-stone-800">Chưa thể mở bản đồ. Dùng vị trí hiện tại hoặc nhập tọa độ thủ công.</p>:this.props.children}
}

export type PinSource = 'GPS' | 'GEOCODED' | 'USER_ADJUSTED';
export interface SavedBuyerAddress {
  id: string;
  label?: string;
  recipientName?: string | null;
  phone?: string | null;
  addressText?: string;
  latitude: number;
  longitude: number;
  pinSource: PinSource;
  note?: string | null;
  defaultAddress?: boolean;
  version: number;
}
type AddressPayload = Omit<SavedBuyerAddress, 'id' | 'version'>;
export function addressPayload(address: SavedBuyerAddress, defaultAddress = Boolean(address.defaultAddress)): AddressPayload {
  return { label: address.label, recipientName: address.recipientName, phone: address.phone,
    addressText: address.addressText, latitude: address.latitude, longitude: address.longitude,
    pinSource: address.pinSource, note: address.note, defaultAddress };
}
export async function listBuyerAddresses(ownerId: string, signal?: AbortSignal) {
  return clientApi<SavedBuyerAddress[]>('/me/addresses', { signal, headers: { 'X-Address-Owner': ownerId } });
}
export async function setDefaultBuyerAddress(ownerId: string, address: SavedBuyerAddress) {
  return clientApi<SavedBuyerAddress>('/me/addresses/' + address.id, {
    method: 'PATCH', headers: { 'X-Address-Owner': ownerId, 'If-Match': '"v' + address.version + '"' }, body: addressPayload(address, true)
  });
}
export async function deleteBuyerAddress(ownerId: string, addressId: string) {
  return clientApi('/me/addresses/' + addressId, { method: 'DELETE', headers: { 'X-Address-Owner': ownerId } });
}

type Capabilities = { searchAvailable: boolean; reverseAvailable: boolean };
type Attribution = { attribution?: string; attributionUrl?: string; dataAttribution?: string; dataAttributionUrl?: string };
type GeocodeResponse = Attribution & { results?: unknown; addressText?: string };
type Credit = NonNullable<ReturnType<typeof safeAddressAttribution>>;
function credits(data: Attribution): Credit[] {
  return [
    safeAddressAttribution(data),
    safeAddressAttribution({attribution:data.dataAttribution,attributionUrl:data.dataAttributionUrl}),
  ].filter((credit):credit is Credit=>Boolean(credit));
}
const field = 'mt-1 min-h-11 w-full min-w-0 rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 dark:border-stone-600 dark:bg-stone-900 dark:text-stone-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600';
const labelClass = 'block min-w-0 text-sm font-medium text-stone-800 dark:text-stone-100';
const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-emerald-700 px-3 text-sm font-semibold text-emerald-800 disabled:opacity-50 dark:border-emerald-400 dark:text-emerald-300';
const subtle = 'text-xs leading-relaxed text-stone-600 dark:text-stone-300';
const heading = 'text-sm font-semibold text-stone-900 dark:text-stone-100';
const kinds = [{name:'Nhà riêng',icon:Home},{name:'Văn phòng',icon:Building2},{name:'Khác',icon:Tag}] as const;

export function BuyerAddressEditor({ ownerId, address, defaultAddress = false, recipient = '', onSaved, onCancel }: {
  ownerId: string; address?: SavedBuyerAddress; defaultAddress?: boolean; recipient?: string;
  onSaved: (address: SavedBuyerAddress) => void; onCancel: () => void;
}) {
  const formId=useId();
  const [label, setLabel] = useState(address?.label || 'Nhà riêng');
  const [kind, setKind] = useState<AddressKind>(addressKind(address?.label || 'Nhà riêng'));
  const [recipientName, setRecipient] = useState(address ? address.recipientName ?? '' : recipient);
  const [phone, setPhone] = useState(address?.phone ?? '');
  // Older addresses contain a complete address in one field. Preserve it verbatim
  // on edit; do not heuristically split house/floor details or discard existing text.
  const [addressText, setText] = useState(address?.addressText ?? '');
  const [details, setDetails] = useState('');
  const [note, setNote] = useState(address?.note ?? '');
  const [defaultValue, setDefault] = useState(address ? Boolean(address.defaultAddress) : defaultAddress);
  const existingPoint=address && validAddressPoint(address)?{latitude:address.latitude,longitude:address.longitude}:null;
  const [point,setPoint] = useState<GeoPoint|null>(existingPoint);
  const [lat, setLat] = useState(existingPoint?String(existingPoint.latitude):'');
  const [lng, setLng] = useState(existingPoint?String(existingPoint.longitude):'');
  const [pinSource, setPinSource] = useState<PinSource>(address?.pinSource ?? 'USER_ADJUSTED');
  const [confirmPoint, setConfirmPoint] = useState(Boolean(existingPoint));
  const [manual,setManual] = useState(false);
  const [capabilities,setCapabilities] = useState<Capabilities|null>(null);
  const [query,setQuery] = useState('');
  const [results,setResults] = useState<AddressSuggestion[]>([]);
  const [suggestion,setSuggestion] = useState('');
  const [attribution,setAttribution] = useState<Credit[]>([]);
  const [adoptedAttribution,setAdoptedAttribution] = useState<Credit[]>([]);
  const displayedAttribution = [...new Map([...attribution,...adoptedAttribution].map(c=>[c.label+'|'+(c.url??''),c])).values()];
  const [pending,setPending] = useState<'gps'|'search'|'reverse'|null>(null);
  const [accuracy,setAccuracy] = useState<number|null>(null);
  const [locationMessage,setLocationMessage] = useState('');
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState<string|null>(null);
  const generation = useRef(0);
  const controller = useRef<AbortController|null>(null);
  const locked = useRef(false);

  useEffect(()=>{
    const request=new AbortController();
    void clientApi<Capabilities>('/me/addresses/geocoding/capabilities',{signal:request.signal,headers:{'X-Address-Owner':ownerId}}).then(result=>{
      if(!request.signal.aborted)setCapabilities({
        searchAvailable: result.ok&&result.data?.searchAvailable===true,
        reverseAvailable:result.ok&&result.data?.reverseAvailable===true,
      });
    });
    return ()=>request.abort();
  },[ownerId]);
  useEffect(()=>()=>{
    generation.current++;controller.current?.abort();
  },[]);

  function cancelLookup(keepAttribution=false) {
    generation.current++;
    controller.current?.abort();controller.current=null;
    setPending(null);setResults([]);setSuggestion('');if(!keepAttribution)setAttribution([]);
  }
  function updatePoint(next: GeoPoint, source: PinSource, gpsAccuracy?: number) {
    if(locked.current||!validAddressPoint(next))return;
    cancelLookup();setError(null);
    setPoint(next);setLat(String(next.latitude));setLng(String(next.longitude));
    setPinSource(source);setConfirmPoint(false);
    setAccuracy(source==='GPS'&&Number.isFinite(gpsAccuracy)?gpsAccuracy!:null);
    setLocationMessage('');
  }
  function editCoordinate(which:'lat'|'lng',value:string){
    cancelLookup();setLocationMessage('');setAccuracy(null);setPoint(null);setConfirmPoint(false);
    if(which==='lat')setLat(value);else setLng(value);
    setPinSource('USER_ADJUSTED');
  }
  function applyCoordinates(){
    const p=parseAddressPoint(lat,lng);
    if(p)updatePoint(p,'USER_ADJUSTED');
    else setLocationMessage('Tọa độ chưa hợp lệ. Kiểm tra vĩ độ và kinh độ.');
  }
  function mapUnavailable(){setManual(true)}
  function changeText(value:string){
    cancelLookup(true);setText(value);if(!value.trim())setAdoptedAttribution([]);setConfirmPoint(false);
  }
  function changeDetails(value:string){
    cancelLookup(true);setDetails(value);setConfirmPoint(false);
  }
  function chooseKind(value:AddressKind){
    setKind(value);setLabel(value);
  }

  function requestGps(){
    if(locked.current)return;
    cancelLookup();setConfirmPoint(false);setError(null);setLocationMessage('');
    const version=++generation.current;
    const unavailable=()=>{
      if(generation.current!==version)return;
      setPending(null);setManual(true);
      setLocationMessage('Không lấy được vị trí thiết bị. Hãy chọn ghim trên bản đồ hoặc nhập tọa độ thủ công.');
    };
    if(!navigator.geolocation){unavailable();return}
    setPending('gps');
    try{
      navigator.geolocation.getCurrentPosition(position=>{
        if(generation.current!==version)return;
        const p={latitude:position.coords.latitude,longitude:position.coords.longitude};
        if(!validAddressPoint(p)){unavailable();return}
        updatePoint(p,'GPS',position.coords.accuracy);
        setLocationMessage('Đây là vị trí của thiết bị. Kiểm tra và điều chỉnh ghim nếu địa chỉ nhận hàng khác vị trí hiện tại.');
        // The GPS control explicitly discloses this one lookup when reverse capability is on.
        // Results are suggestions only; typed receiving-address text remains untouched.
        if(capabilities?.reverseAvailable)void reverseAddress(p);
      },unavailable,{enableHighAccuracy:true,maximumAge:0,timeout:15000});
    }catch{unavailable()}
  }
  function beginGeocode(kind:'search'|'reverse'){
    cancelLookup();setError(null);setLocationMessage('');
    setPending(kind);
    const request=new AbortController();controller.current=request;
    return {request,version:++generation.current};
  }
  async function searchAddress(){
    const keyword=query.trim();
    if(locked.current||!capabilities?.searchAvailable||keyword.length<3||keyword.length>200)return;
    const {request,version}=beginGeocode('search');
    const response=await clientApi<GeocodeResponse>('/me/addresses/geocoding/search',{
      method:'POST',signal:request.signal,headers:{'X-Address-Owner':ownerId},body:{query:keyword},
    });
    if(request.signal.aborted||version!==generation.current)return;
    setPending(null);
    if(!response.ok||!response.data){setLocationMessage(response.status===429?'Đã đạt giới hạn tra cứu. Hãy nhập địa chỉ, chọn ghim hoặc thử lại sau.':'Chưa thể tra cứu địa điểm. Bạn vẫn có thể nhập địa chỉ và chọn ghim trên bản đồ.');return}
    const list=readAddressSuggestions(response.data.results);
    setResults(list);setAttribution(credits(response.data));
    if(!list.length)setLocationMessage('Không tìm thấy kết quả phù hợp. Hãy thử từ khóa khác hoặc chọn ghim trên bản đồ.');
  }
  async function reverseAddress(requestedPoint:GeoPoint|null=point){
    if(locked.current||!capabilities?.reverseAvailable||!requestedPoint||!validAddressPoint(requestedPoint))return;
    const chosen={...requestedPoint};
    const {request,version}=beginGeocode('reverse');
    const response=await clientApi<GeocodeResponse>('/me/addresses/geocoding/reverse',{
      method:'POST',signal:request.signal,headers:{'X-Address-Owner':ownerId},body:chosen,
    });
    if(request.signal.aborted||version!==generation.current)return;
    setPending(null);
    if(!response.ok||typeof response.data?.addressText!=='string'||!response.data.addressText.trim()||response.data.addressText.length>1000){
      setLocationMessage(response.status===429?'Đã đạt giới hạn tra cứu. Hãy nhập địa chỉ thủ công hoặc thử lại sau.':'Không tìm được địa chỉ từ ghim. Hãy nhập địa chỉ theo thông tin của bạn.');return
    }
    setSuggestion(response.data.addressText);setAttribution(credits(response.data));
  }
  function pickSuggestion(item:AddressSuggestion){
    const source=attribution;
    updatePoint(item,'GEOCODED');
    setSuggestion(item.addressText);setAttribution(source);
  }
  function adoptSuggestion(){
    if(!suggestion)return;
    setAdoptedAttribution(attribution);setText(suggestion);setConfirmPoint(false);setSuggestion('');
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked.current || pending) return;
    setError(null);
    const completeText=composeAddressText(addressText,details);
    if (!label.trim() || !addressText.trim() || completeText.length>1000) { setError('Nhập địa chỉ nhận hàng đầy đủ, không quá 1.000 ký tự.'); return; }
    if (!recipientName.trim() || !phone.trim() || phone.replace(/[^0-9]/g, '').length < 7) {
      setError('Nhập tên và số điện thoại của người nhận.'); return;
    }
    if (!point || !validAddressPoint(point) || !confirmPoint) {
      setError('Chọn ghim đúng địa chỉ nhận hàng và xác nhận vị trí trước khi lưu.'); return;
    }
    locked.current = true;setSaving(true);
    const version=++generation.current;
    const body: AddressPayload = { label: label.trim(), recipientName: recipientName.trim(),
      phone: phone.trim(), addressText:completeText, latitude:point.latitude, longitude:point.longitude,
      pinSource, note, defaultAddress:defaultValue };
    const res = await clientApi<SavedBuyerAddress>('/me/addresses' + (address ? '/' + address.id : ''), {
      method: address ? 'PATCH' : 'POST', body, headers: { 'X-Address-Owner': ownerId, ...(address ? { 'If-Match': '"v' + address.version + '"' } : {}) }
    });
    if (generation.current !== version) return;
    locked.current = false; setSaving(false);
    if (!res.ok || !res.data?.id) {
      setError(res.status === 401 || res.status === 403
        ? 'Phiên đăng nhập đã thay đổi. Hãy đăng nhập lại bằng đúng tài khoản.'
        : res.status === 409 || res.status === 412 ? 'Địa chỉ vừa được cập nhật ở nơi khác. Hãy tải lại địa chỉ trước khi sửa.' : 'Chưa lưu được địa chỉ. Kiểm tra dữ liệu và thử lại.');
      return;
    }
    onSaved(res.data);
  }

  return (
    <form className="mx-auto w-full max-w-[660px] space-y-4" data-testid="buyer-address-form" onSubmit={submit}>
      <fieldset disabled={saving} className="min-w-0 space-y-5">
        <div>
          <h3 className="text-lg font-semibold text-stone-900 dark:text-stone-100">{address ? 'Chỉnh sửa địa chỉ nhận hàng' : 'Thêm địa chỉ nhận hàng'}</h3>
          <p className={subtle+' mt-1'}>Điền thông tin người nhận và kiểm tra vị trí giao hàng.</p>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className={labelClass}>Họ và tên người nhận <input id="addr-recipient" className={field} autoComplete="name" required maxLength={120} value={recipientName} onChange={e=>setRecipient(e.target.value)} placeholder="Họ và tên" /></label>
          <label className={labelClass}>Số điện thoại <input id="addr-phone" className={field} autoComplete="tel" type="tel" required maxLength={30} value={phone} onChange={e=>setPhone(e.target.value)} placeholder="Số điện thoại liên hệ" /></label>
        </div>
        <section className="space-y-3 rounded-2xl border border-stone-200 p-3 dark:border-stone-700 sm:p-4" aria-label="Vị trí giao nhận">
          <h4 className={heading+' flex items-center gap-2'}><MapPin size={18} className="text-emerald-700 dark:text-emerald-300" aria-hidden="true" /> Chọn vị trí trên bản đồ</h4>
          <div>
            <label className={labelClass} htmlFor="addr-search-query">Tìm đường, tòa nhà hoặc khu vực</label>
            <div className="mt-1 flex flex-col items-stretch gap-2 sm:flex-row">
              <input id="addr-search-query" value={query} maxLength={200} autoComplete="off" placeholder="Ví dụ: tên đường, phường, thành phố"
                className={field+' mt-0 sm:flex-1'} disabled={!capabilities?.searchAvailable}
                onChange={e=>{cancelLookup(true);setQuery(e.target.value);setLocationMessage('');}}
                onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();void searchAddress()}}} />
              <button type="button" className={button} disabled={!capabilities?.searchAvailable||query.trim().length<3||pending!==null} onClick={()=>void searchAddress()}>
                <Search size={16} aria-hidden="true"/>{pending==='search'?'Đang tìm…':'Tìm trên bản đồ'}
              </button>
            </div>
            {capabilities===null?<p className={subtle+' mt-1'} role="status">Đang kiểm tra khả năng tra cứu…</p>:!capabilities.searchAvailable
              ?<p className={subtle+' mt-1'}>Tra cứu tên địa điểm hiện chưa khả dụng. Nhập địa chỉ nhận hàng và chọn ghim trên bản đồ.</p>:null}
            {(capabilities?.searchAvailable||capabilities?.reverseAvailable)&&<p className={subtle+' mt-1'}>Khi bạn chọn tra cứu, CoVie gửi từ khóa hoặc tọa độ tới dịch vụ bản đồ đã cấu hình (như Geoapify). Không nhập tên, điện thoại, số căn hộ hay ghi chú vào ô tìm kiếm.</p>}
          </div>
          {!!results.length&&<ul className="max-h-44 space-y-1 overflow-y-auto rounded-xl border border-stone-200 p-2 dark:border-stone-700" data-testid="address-search-results">
            {results.map((item,i)=><li key={item.addressText+i}>
              <button type="button" onClick={()=>pickSuggestion(item)} className="flex min-h-11 w-full items-start gap-2 rounded-lg p-2 text-left text-sm text-stone-800 hover:bg-emerald-50 dark:text-stone-100 dark:hover:bg-stone-800" aria-label={'Chọn vị trí: '+item.addressText}>
                <MapPin size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-emerald-700 dark:text-emerald-300"/><span className="min-w-0 break-words">{item.addressText}</span>
              </button>
            </li>)}
          </ul>}
          <AddressMapBoundary onUnavailable={mapUnavailable}><AddressMap point={point} onPoint={p=>updatePoint(p,'USER_ADJUSTED')} disabled={saving} onUnavailable={mapUnavailable}/></AddressMapBoundary>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={pending!==null||saving} onClick={requestGps} className={button}>
              <Crosshair size={17} aria-hidden="true"/> {pending==='gps'?'Đang lấy vị trí…':'Dùng vị trí hiện tại'}
            </button>
            {capabilities?.reverseAvailable&&point&&<button type="button" className={button} disabled={pending!==null||saving} onClick={()=>void reverseAddress()}>{pending==='reverse'?'Đang tra cứu…':'Xem địa chỉ gợi ý'}</button>}
          </div>
          {capabilities?.reverseAvailable&&<p className={subtle}>Khi dùng vị trí hiện tại, CoVie sẽ tra địa chỉ từ tọa độ thiết bị và chỉ hiển thị gợi ý. Bạn tự chọn dùng địa chỉ gợi ý hoặc nhập thủ công.</p>}
          {pending&&<button type="button" className={button} onClick={()=>{cancelLookup(true);setLocationMessage('');}}>{pending==='gps'?'Hủy định vị':'Hủy tra cứu'}</button>}
          {locationMessage&&<p role="status" className={subtle}>{locationMessage}</p>}
          {accuracy!==null&&<p className={subtle}>Độ chính xác vị trí thiết bị khoảng {Math.round(accuracy)} m.</p>}
          {suggestion&&<div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm dark:border-emerald-800 dark:bg-stone-800">
            <p className={heading}>Địa chỉ gợi ý</p><p className="break-words text-stone-700 dark:text-stone-200">{suggestion}</p>
            <button type="button" className={button} onClick={adoptSuggestion}>Dùng địa chỉ gợi ý</button>
          </div>}
          {!!displayedAttribution.length&&<p className={subtle} data-testid="address-attribution">{displayedAttribution.map((credit,i)=><React.Fragment key={credit.label}>{i>0?' · ':''}{credit.url?<a href={credit.url} target="_blank" rel="noopener noreferrer" className="underline">{credit.label}</a>:credit.label}</React.Fragment>)}</p>}
          <button type="button" data-testid="address-manual-toggle" aria-expanded={manual} aria-controls={formId+'-coordinates'} className="min-h-9 text-left text-xs font-semibold text-emerald-800 underline underline-offset-2 dark:text-emerald-300" onClick={()=>setManual(v=>!v)}>Nhập tọa độ thủ công</button>
          {manual&&<div id={formId+'-coordinates'} className="space-y-2 rounded-xl border border-stone-200 p-3 dark:border-stone-700">
            <p className={subtle}>Dùng khi không chọn được ghim trên bản đồ. Kiểm tra kỹ vị trí chính xác.</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <label className={labelClass}>Vĩ độ <input id="addr-latitude" inputMode="decimal" maxLength={24} className={field} value={lat} onChange={e=>editCoordinate('lat',e.target.value)} /></label>
              <label className={labelClass}>Kinh độ <input id="addr-longitude" inputMode="decimal" maxLength={24} className={field} value={lng} onChange={e=>editCoordinate('lng',e.target.value)} /></label>
            </div>
            <button type="button" className={button} onClick={applyCoordinates}>Áp dụng tọa độ</button>
          </div>}
          {point&&<p className={subtle} role="status">{confirmPoint?'Ghim đã được xác nhận.':'Đã đặt ghim. Kiểm tra địa chỉ bên dưới và xác nhận vị trí.'}</p>}
        </section>
        <div className="space-y-3">
          <label className={labelClass}>Địa chỉ nhận hàng <input id="addr-text" required autoComplete="street-address" maxLength={1000} className={field} value={addressText} onChange={e=>changeText(e.target.value)} placeholder="Số nhà, tên đường, phường/xã, tỉnh/thành phố" /></label>
          <label className={labelClass}>Thông tin bổ sung (tùy chọn) <input id="addr-details" className={field} maxLength={200} value={details} onChange={e=>changeDetails(e.target.value)} placeholder="Căn hộ, tầng, tòa nhà, hẻm…" /></label>
          <label className={labelClass}>Ghi chú giao nhận (tùy chọn) <textarea id="addr-note" className={field} rows={2} maxLength={1000} value={note} onChange={e=>setNote(e.target.value)} placeholder="Chỉ dẫn giúp cửa hàng giao nhận dễ dàng hơn" /></label>
          <label className="flex min-h-11 items-start gap-2 rounded-xl bg-stone-50 p-3 text-sm text-stone-800 dark:bg-stone-800 dark:text-stone-100">
            <input id="addr-confirm-point" type="checkbox" disabled={!point||pending!==null} checked={confirmPoint} onChange={e=>setConfirmPoint(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-emerald-700"/>
            <span>{point?(confirmPoint?'Đã xác nhận vị trí nhận hàng.':'Xác nhận ghim ở đúng địa chỉ nhận hàng.'):'Chọn vị trí nhận hàng trước khi xác nhận.'}</span>
          </label>
        </div>
        <fieldset className="space-y-2">
          <legend className={heading}>Loại địa chỉ</legend>
          <div className="grid grid-cols-3 gap-2">
            {kinds.map(({name,icon:Icon})=><label key={name} className={'flex min-h-11 cursor-pointer flex-wrap items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-sm font-medium text-center '+(kind===name?'border-emerald-700 bg-emerald-50 text-emerald-800 dark:border-emerald-400 dark:bg-emerald-950 dark:text-emerald-300':'border-stone-300 text-stone-700 dark:border-stone-600 dark:text-stone-200')}>
              <input type="radio" name={formId+'-kind'} value={name} checked={kind===name} onChange={()=>chooseKind(name)} className="sr-only peer"/>
              <Icon size={16} aria-hidden="true"/><span className="peer-focus-visible:underline">{name}</span>
            </label>)}
          </div>
          {kind==='Khác'&&<label className={labelClass}>Tên địa chỉ (tùy chọn) <input id="addr-label" className={field} maxLength={80} value={label==='Khác'?'':label} onChange={e=>setLabel(e.target.value||'Khác')} placeholder="Ví dụ: Nhà người thân"/></label>}
        </fieldset>
        <label className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-stone-200 p-3 text-sm font-medium text-stone-800 dark:border-stone-700 dark:text-stone-100">
          <span>Đặt làm địa chỉ mặc định</span>
          <span className="relative flex shrink-0 items-center">
            <input id="addr-default" type="checkbox" role="switch" checked={defaultValue} onChange={e=>setDefault(e.target.checked)} className="peer sr-only"/>
            <span className="h-6 w-11 rounded-full bg-stone-300 transition-colors peer-checked:bg-emerald-700 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 dark:bg-stone-600" aria-hidden="true"/>
            <span className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform peer-checked:translate-x-5 motion-reduce:transition-none" aria-hidden="true"/>
          </span>
        </label>
        {error&&<p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">{error}</p>}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-stone-200 pt-4 dark:border-stone-700">
          <button type="button" disabled={saving} onClick={onCancel} className="min-h-11 rounded-full border border-stone-300 px-4 text-sm font-medium text-stone-700 dark:border-stone-600 dark:text-stone-200">Hủy</button>
          <button type="submit" disabled={saving||pending!==null||!point||!confirmPoint} data-testid="buyer-address-save-btn" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-emerald-700 px-5 text-sm font-semibold text-white disabled:opacity-50">{address?<Check size={17} aria-hidden="true"/>:<Plus size={17} aria-hidden="true"/>}{saving?'Đang lưu…':'Lưu địa chỉ'}</button>
        </div>
      </fieldset>
    </form>
  );
}
