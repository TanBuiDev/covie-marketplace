'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, MapPin, Pencil, Plus } from 'lucide-react';
import { AccessibleDialog } from '@/components/enterprise/AccessibleDialog';
import { BuyerAddressEditor, listBuyerAddresses, type SavedBuyerAddress } from './BuyerAddressEditor';

export type { SavedBuyerAddress } from './BuyerAddressEditor';

interface Props {
  ownerId: string;
  selectedId?: string | null;
  onChange: (address: SavedBuyerAddress | null) => void;
  recipient?: string;
}
export function CheckoutAddressPicker(props: Props) {
  // No address data from one buyer survives an account switch.
  return <Picker key={props.ownerId} {...props} />;
}
function Picker({ ownerId, selectedId, onChange, recipient }: Props) {
  const [addresses, setAddresses] = useState<SavedBuyerAddress[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [editor, setEditor] = useState<'add' | SavedBuyerAddress | null>(null);
  const [missing, setMissing] = useState(false);
  const lastEmitted = useRef('');
  const controller = useRef<AbortController | null>(null);
  const latest = useRef(onChange);
  useEffect(() => { latest.current = onChange; }, [onChange]);

  const load = useCallback(async () => {
    controller.current?.abort();
    const request = new AbortController();
    controller.current = request;
    const res = await listBuyerAddresses(ownerId, request.signal);
    if (request.signal.aborted) return;
    if (res.ok && Array.isArray(res.data)) { setAddresses(res.data); setError(null); }
    else setError('Không tải được địa chỉ. Hãy thử lại; lựa chọn trước đó chưa bị xóa.');
  }, [ownerId]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => { if (active) void load(); });
    return () => { active = false; controller.current?.abort(); };
  }, [load]);

  useEffect(() => {
    if (!addresses || error) return;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      const current = addresses.find(a => a.id === selectedId);
      let chosen = current;
      if (selectedId && !current) {
        setMissing(true); // A saved address was removed; don't silently swap to another.
      } else if (!selectedId && !missing) {
        chosen = addresses.find(a => a.defaultAddress) ?? addresses[0];
      }
      const signature = chosen ? chosen.id + ':' + chosen.version : 'missing:' + (selectedId ?? '');
      if (signature === lastEmitted.current) return;
      lastEmitted.current = signature;
      latest.current(chosen ?? null);
    });
    return () => { active = false; };
  }, [addresses, selectedId, missing, error]);

  const close = useCallback(() => { setOpen(false); setEditor(null); }, []);
  const show = () => { setEditor(null); setOpen(true); void load(); };
  const select = (address: SavedBuyerAddress) => {
    setMissing(false); lastEmitted.current = address.id + ':' + address.version;
    latest.current(address);
    close();
  };
  const saved = (address: SavedBuyerAddress) => {
    setAddresses(previous => [address, ...(previous ?? []).filter(a => a.id !== address.id)]);
    setError(null);
    select(address);
    void load();
  };
  const chosen = addresses?.find(a => a.id === selectedId);
  return (
    <div className="space-y-3" data-testid="checkout-address-picker">
      {!addresses && !error && <p role="status" className="text-sm text-stone-600 dark:text-stone-300">Đang tải địa chỉ…</p>}
      {chosen && !missing && (
        <div className="space-y-1">
          <div className="flex flex-wrap gap-2 text-sm font-semibold text-stone-900 dark:text-stone-50">
            {[chosen.recipientName, chosen.phone].filter(Boolean).join(' · ') || chosen.label}
            {chosen.defaultAddress && <span className="rounded-full border border-emerald-600 px-2 py-0.5 text-xs text-emerald-800 dark:text-emerald-300">Mặc định</span>}
          </div>
          <p className="break-words text-sm text-stone-700 dark:text-stone-200">{chosen.addressText}</p>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-amber-800 dark:text-amber-300">{error} <button type="button" onClick={() => void load()} className="font-semibold underline">Thử lại</button></p>}
      {missing && <p role="alert" className="text-sm text-amber-800 dark:text-amber-300">Địa chỉ trước đó không còn. Hãy chọn địa chỉ nhận hàng khác.</p>}
      {!chosen && !missing && addresses && <p className="text-sm text-stone-600 dark:text-stone-300">Chọn hoặc thêm địa chỉ nhận hàng.</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={show} className="min-h-11 rounded-full border border-emerald-700 px-4 text-sm font-semibold text-emerald-800 dark:border-emerald-400 dark:text-emerald-300">{chosen ? 'Thay đổi địa chỉ' : 'Chọn địa chỉ'}</button>
        <button type="button" onClick={() => { setEditor('add'); setOpen(true); }} className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-stone-300 px-4 text-sm font-semibold text-stone-700 dark:text-stone-200">
          <Plus size={16} aria-hidden="true" /> Thêm địa chỉ
        </button>
      </div>
      <AccessibleDialog open={open} onClose={close} title="Địa chỉ nhận hàng" icon={<MapPin size={20} className="text-emerald-700" />} maxWidthClass={editor?'max-w-[680px]':'max-w-[560px]'} addressEditor testId="checkout-address-dialog">
        {editor ? <BuyerAddressEditor key={editor === 'add' ? 'add' : editor.id} ownerId={ownerId}
          address={editor === 'add' ? undefined : editor} defaultAddress={!addresses?.length} recipient={recipient}
          onSaved={saved} onCancel={() => setEditor(null)} /> : (
          <div className="space-y-3">
            {!addresses && !error && <p role="status" className="text-sm">Đang tải địa chỉ…</p>}
            {error && <p role="alert" className="text-sm text-amber-800">{error} <button type="button" onClick={() => void load()} className="underline">Thử lại</button></p>}
            {addresses?.map(address => (
              <div key={address.id} className="flex items-start gap-2 rounded-xl border border-stone-200 p-3 dark:border-stone-700">
                <button type="button" onClick={() => select(address)} aria-pressed={address.id === selectedId} className="flex min-h-11 min-w-0 flex-1 items-start gap-2 text-left">
                  <CheckCircle2 aria-hidden="true" size={19} className={'mt-0.5 shrink-0 ' + (address.id === selectedId ? 'text-emerald-700' : 'text-stone-300')} />
                  <span className="min-w-0">
                    <span className="block break-words text-sm font-semibold">{address.label}{address.defaultAddress ? ' · Mặc định' : ''}</span>
                    <span className="block break-words text-sm">{[address.recipientName,address.phone].filter(Boolean).join(' · ')}</span>
                    <span className="block break-words text-sm text-stone-600 dark:text-stone-300">{address.addressText}</span>
                  </span>
                </button>
                <button type="button" onClick={() => setEditor(address)} aria-label={'Sửa địa chỉ ' + (address.label ?? '')} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-stone-200 dark:border-stone-600"><Pencil size={17} aria-hidden="true" /></button>
              </div>
            ))}
            {addresses?.length === 0 && <p className="text-sm">Bạn chưa có địa chỉ đã lưu.</p>}
            <button type="button" onClick={() => setEditor('add')} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-emerald-700 px-4 text-sm font-semibold text-white"><Plus size={16} aria-hidden="true" /> Thêm địa chỉ mới</button>
          </div>
        )}
      </AccessibleDialog>
    </div>
  );
}
