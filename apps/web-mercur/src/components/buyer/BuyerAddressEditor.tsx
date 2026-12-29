'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Crosshair, MapPin } from 'lucide-react';
import { clientApi } from '@/lib/covie-api';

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
  // PATCH is a full update on this API. Preserve the actual note, phone and location.
  return clientApi<SavedBuyerAddress>('/me/addresses/' + address.id, {
    method: 'PATCH', headers: { 'X-Address-Owner': ownerId, 'If-Match': '"v' + address.version + '"' }, body: addressPayload(address, true)
  });
}
export async function deleteBuyerAddress(ownerId: string, addressId: string) {
  return clientApi('/me/addresses/' + addressId, { method: 'DELETE', headers: { 'X-Address-Owner': ownerId } });
}

const field = 'mt-1 min-h-11 w-full min-w-0 rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 dark:border-stone-600 dark:bg-stone-900 dark:text-stone-100';
const labelClass = 'text-sm font-medium text-stone-800 dark:text-stone-100';
const selectButton = 'inline-flex min-h-11 items-center gap-2 rounded-xl border border-emerald-700 px-3 text-sm font-semibold text-emerald-800 dark:border-emerald-400 dark:text-emerald-300';

export function BuyerAddressEditor({ ownerId, address, defaultAddress = false, recipient = '', onSaved, onCancel }: {
  ownerId: string; address?: SavedBuyerAddress; defaultAddress?: boolean; recipient?: string;
  onSaved: (address: SavedBuyerAddress) => void; onCancel: () => void;
}) {
  const [label, setLabel] = useState(address?.label || 'Nhà riêng');
  const [recipientName, setRecipient] = useState(address ? address.recipientName ?? '' : recipient);
  const [phone, setPhone] = useState(address?.phone ?? '');
  const [addressText, setText] = useState(address?.addressText ?? '');
  const [note, setNote] = useState(address?.note ?? '');
  const [defaultValue, setDefault] = useState(address ? Boolean(address.defaultAddress) : defaultAddress);
  const [lat, setLat] = useState(address && Number.isFinite(address.latitude) ? String(address.latitude) : '');
  const [lng, setLng] = useState(address && Number.isFinite(address.longitude) ? String(address.longitude) : '');
  const [pinSource, setPinSource] = useState<PinSource>(address?.pinSource ?? 'USER_ADJUSTED');
  const [confirmPoint, setConfirmPoint] = useState(Boolean(address));
  const [gpsPending, setGpsPending] = useState(false);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const generation = useRef(0);
  const locked = useRef(false);
  useEffect(() => () => { generation.current++; }, []);

  function updatePoint(which: 'lat' | 'lng', value: string) {
    generation.current++;
    setGpsPending(false); setAccuracy(null);
    if (which === 'lat') setLat(value); else setLng(value);
    setPinSource('USER_ADJUSTED'); setConfirmPoint(false);
  }

  function requestGps() {
    setError(null);
    if (!navigator.geolocation) {
      setError('Thiết bị không hỗ trợ GPS. Hãy nhập tọa độ chính xác bên dưới.');
      return;
    }
    const version = ++generation.current;
    setGpsPending(true);
    navigator.geolocation.getCurrentPosition(position => {
      if (generation.current !== version) return;
      setLat(String(position.coords.latitude)); setLng(String(position.coords.longitude));
      setPinSource('GPS'); setAccuracy(position.coords.accuracy); setGpsPending(false);
      // GPS describes where the device is now, not necessarily the written receiving address.
      setConfirmPoint(false);
    }, () => {
      if (generation.current !== version) return;
      setGpsPending(false); setError('Không lấy được GPS. Cho phép truy cập vị trí, thử lại hoặc nhập tọa độ chính xác.');
    }, { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 });
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked.current) return;
    setError(null);
    const latitude = Number(lat); const longitude = Number(lng);
    if (!label.trim() || !addressText.trim()) { setError('Nhập nhãn và địa chỉ chi tiết.'); return; }
    if (!recipientName.trim() || !phone.trim() || phone.replace(/[^0-9]/g, '').length < 7) {
      setError('Nhập tên và số điện thoại thật của người nhận.'); return;
    }
    if (!lat.trim() || !lng.trim() || !Number.isFinite(latitude) || !Number.isFinite(longitude)
        || Math.abs(latitude) > 90 || Math.abs(longitude) > 180 || !confirmPoint) {
      setError('Xác định và kiểm tra tọa độ của đúng địa chỉ nhận hàng.'); return;
    }
    locked.current = true;
    setSaving(true);
    const version = ++generation.current;
    const body: AddressPayload = { label: label.trim(), recipientName: recipientName.trim(),
      phone: phone.trim(), addressText: addressText.trim(), latitude, longitude, pinSource,
      note, defaultAddress: defaultValue };
    const res = await clientApi<SavedBuyerAddress>('/me/addresses' + (address ? '/' + address.id : ''), {
      method: address ? 'PATCH' : 'POST', body, headers: { 'X-Address-Owner': ownerId, ...(address ? { 'If-Match': '"v' + address.version + '"' } : {}) }
    });
    if (generation.current !== version) return;
    locked.current = false; setSaving(false);
    if (!res.ok || !res.data?.id) {
      setError(res.status === 401 || res.status === 403
        ? 'Phiên đăng nhập đã thay đổi. Hãy đăng nhập lại bằng đúng tài khoản.'
        : res.status === 409 ? 'Địa chỉ vừa được cập nhật ở nơi khác. Hãy tải lại địa chỉ trước khi sửa.' : 'Chưa lưu được địa chỉ. Kiểm tra dữ liệu và thử lại.');
      return;
    }
    onSaved(res.data);
  }

  return (
    <form className="space-y-4" data-testid="buyer-address-form" onSubmit={submit}>
      <fieldset disabled={saving} className="min-w-0 space-y-4">
      <h3 className="text-base font-semibold text-stone-900 dark:text-stone-100">{address ? 'Chỉnh sửa địa chỉ' : 'Thêm địa chỉ giao nhận mới'}</h3>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className={labelClass}>Nhãn địa chỉ <input id="addr-label" className={field} maxLength={80} required value={label} onChange={e => setLabel(e.target.value)} /></label>
        <label className={labelClass}>Người nhận <input id="addr-recipient" className={field} autoComplete="name" required maxLength={120} value={recipientName} onChange={e => setRecipient(e.target.value)} /></label>
        <label className={labelClass}>Số điện thoại <input id="addr-phone" className={field} autoComplete="tel" type="tel" required maxLength={30} value={phone} onChange={e => setPhone(e.target.value)} /></label>
        <label className={labelClass}>Địa chỉ chi tiết <input id="addr-text" className={field} autoComplete="street-address" required maxLength={1000} value={addressText} onChange={e => { setText(e.target.value); setConfirmPoint(false); }} /></label>
      </div>
      <div className="space-y-3 rounded-xl border border-stone-200 p-3 dark:border-stone-700">
        <h4 className="flex items-center gap-2 text-sm font-semibold text-stone-900 dark:text-stone-100"><MapPin size={17} aria-hidden="true" /> Vị trí giao nhận</h4>
        <p className="text-xs leading-relaxed text-stone-600 dark:text-stone-300">Dùng vị trí thiết bị nếu bạn đang có mặt ở địa chỉ nhận hàng, hoặc nhập tọa độ chính xác. CoVie dùng vị trí này để kiểm tra phạm vi giao hàng của từng cửa hàng.</p>
        <button type="button" disabled={gpsPending || saving} onClick={requestGps} className={selectButton}>
          <Crosshair size={17} aria-hidden="true" /> {gpsPending ? 'Đang lấy GPS…' : 'Dùng vị trí hiện tại'}
        </button>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className={labelClass}>Vĩ độ <input id="addr-latitude" inputMode="decimal" maxLength={24} className={field} required value={lat} onChange={e => updatePoint('lat', e.target.value)} /></label>
          <label className={labelClass}>Kinh độ <input id="addr-longitude" inputMode="decimal" maxLength={24} className={field} required value={lng} onChange={e => updatePoint('lng', e.target.value)} /></label>
        </div>
        {accuracy !== null && <p className="text-xs text-stone-600 dark:text-stone-300">Độ chính xác GPS khoảng {Math.round(accuracy)} m.</p>}
        <label className="flex items-start gap-2 text-sm text-stone-700 dark:text-stone-200">
          <input id="addr-confirm-point" type="checkbox" checked={confirmPoint} onChange={e => setConfirmPoint(e.target.checked)} className="mt-1 h-4 w-4 accent-emerald-700" />
          Tọa độ trên là vị trí của đúng địa chỉ nhận hàng.
        </label>
      </div>
      <label className={labelClass}>Ghi chú giao nhận <textarea className={field} rows={2} maxLength={1000} value={note} onChange={e => setNote(e.target.value)} /></label>
      <label className="flex items-center gap-2 text-sm text-stone-700 dark:text-stone-200">
        <input type="checkbox" checked={defaultValue} onChange={e => setDefault(e.target.checked)} className="h-4 w-4 accent-emerald-700" />
        Đặt làm địa chỉ mặc định
      </label>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">{error}</p>}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <button type="button" onClick={onCancel} disabled={saving} className="min-h-11 rounded-full border border-stone-300 px-4 text-sm font-medium text-stone-700 dark:text-stone-200">Hủy</button>
        <button type="submit" disabled={saving || gpsPending} data-testid="buyer-address-save-btn" className="min-h-11 rounded-full bg-emerald-700 px-5 text-sm font-semibold text-white disabled:opacity-50">{saving ? 'Đang lưu…' : 'Lưu địa chỉ'}</button>
      </div>
      </fieldset>
    </form>
  );
}
