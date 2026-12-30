'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, MapPin, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from '@/lib/notifications';
import { useStorefront } from '@/components/enterprise/StorefrontContext';
import { BuyerAccountShell } from '@/components/buyer/BuyerAccountShell';
import { BuyerAddressEditor, deleteBuyerAddress, listBuyerAddresses, setDefaultBuyerAddress, type SavedBuyerAddress } from '@/components/buyer/BuyerAddressEditor';

export default function BuyerAddressesPage() {
  const { user, isAuthLoading } = useStorefront();
  const owner = user?.id || user?.userId;
  if (!owner || isAuthLoading) return <BuyerAccountShell title="Sổ địa chỉ giao nhận">{null}</BuyerAccountShell>;
  return <AddressBook key={owner} owner={owner} recipient={user?.displayName} />;
}

function AddressBook({ owner, recipient }: { owner: string; recipient?: string }) {
  const [addresses, setAddresses] = useState<SavedBuyerAddress[] | null>(null);
  const [editor, setEditor] = useState<'new' | SavedBuyerAddress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);
  const load = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const res = await listBuyerAddresses(owner, controller.signal);
    if (controller.signal.aborted) return;
    if (res.ok && Array.isArray(res.data)) { setAddresses(res.data); setError(null); }
    else setError('Không thể tải sổ địa chỉ. Vui lòng thử lại.');
  }, [owner]);
  useEffect(() => {
    let active = true;
    queueMicrotask(() => { if (active) void load(); });
    return () => { active = false; request.current?.abort(); };
  }, [load]);

  async function makeDefault(address: SavedBuyerAddress) {
    if (busyId) return;
    setBusyId(address.id);
    const res = await setDefaultBuyerAddress(owner, address);
    setBusyId(null);
    if (!res.ok) { toast.error('Không thể đặt làm địa chỉ mặc định. Thử lại sau.'); return; }
    toast.success('Đã đặt làm địa chỉ mặc định.');
    void load();
  }
  async function remove(id: string) {
    if (busyId) return;
    setBusyId(id);
    const res = await deleteBuyerAddress(owner, id);
    setBusyId(null);
    if (!res.ok) { toast.error('Không thể xóa địa chỉ này.'); return; }
    toast.success('Đã xóa địa chỉ.');
    if (editor && editor !== 'new' && editor.id === id) setEditor(null);
    void load();
  }

  return (
    <BuyerAccountShell title="Sổ địa chỉ giao nhận" subtitle="Quản lý địa chỉ nhận hàng và vị trí đặt dịch vụ tận nơi theo địa bàn hoạt động của CoVie."
      actions={<button type="button" onClick={() => setEditor('new')} data-testid="buyer-add-address-btn"
        className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800">
        <Plus size={17} aria-hidden="true" /> Thêm địa chỉ mới
      </button>}>
      <div className="space-y-5" data-testid="buyer-addresses-page">
        {editor && <section className="rounded-[22px] border border-emerald-300 bg-white p-4 dark:border-emerald-800 dark:bg-stone-900 sm:p-6">
          <BuyerAddressEditor key={editor === 'new' ? 'new' : editor.id} ownerId={owner}
            address={editor === 'new' ? undefined : editor} recipient={recipient}
            defaultAddress={addresses?.length === 0} onCancel={() => setEditor(null)}
            onSaved={() => { toast.success('Đã lưu địa chỉ.'); setEditor(null); void load(); }} />
        </section>}
        <section className="rounded-[22px] border border-stone-200 bg-white p-4 dark:border-stone-700 dark:bg-stone-900 sm:p-6">
          <h2 className="flex items-center gap-2 text-base font-semibold text-stone-800 dark:text-stone-100">
            <MapPin size={17} className="text-emerald-700 dark:text-emerald-300" aria-hidden="true" /> Địa chỉ đã lưu {addresses ? '(' + addresses.length + ')' : ''}
          </h2>
          {error && <p role="alert" className="mt-3 text-sm text-amber-800 dark:text-amber-300">{error} <button type="button" onClick={() => void load()} className="underline">Thử lại</button></p>}
          {!addresses && !error && <p role="status" className="mt-4 text-sm">Đang tải sổ địa chỉ…</p>}
          {addresses?.length === 0 && <p className="mt-4 rounded-xl bg-stone-50 p-5 text-sm dark:bg-stone-800">Chưa có địa chỉ giao nhận nào. Nhấn “Thêm địa chỉ mới” để bắt đầu.</p>}
          {!!addresses?.length && <ul className="mt-4 space-y-3" data-testid="buyer-addresses-list">
            {addresses.map(address => <li key={address.id} data-testid={'buyer-address-row-' + address.id}
              className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50 p-4 dark:border-stone-700 dark:bg-stone-800">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-stone-900 dark:text-stone-100">
                  {address.label || 'Địa chỉ đã lưu'}
                  {address.defaultAddress && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"><CheckCircle2 size={14} aria-hidden="true" /> Mặc định</span>}
                </div>
                <p className="mt-1 break-words text-sm text-stone-800 dark:text-stone-200">{address.addressText}</p>
                <p className="break-words text-xs text-stone-600 dark:text-stone-300">{[address.recipientName, address.phone].filter(Boolean).join(' · ')}</p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {!address.defaultAddress && <button type="button" disabled={!!busyId} onClick={() => void makeDefault(address)} className="min-h-11 rounded-full border border-stone-300 px-3 text-xs font-semibold dark:border-stone-600">Đặt mặc định</button>}
                <button type="button" disabled={!!busyId} onClick={() => setEditor(address)} aria-label={'Sửa địa chỉ ' + (address.label ?? '')} className="flex h-11 w-11 items-center justify-center rounded-full border border-stone-300 dark:border-stone-600"><Pencil size={16} aria-hidden="true" /></button>
                <button type="button" disabled={!!busyId} onClick={() => void remove(address.id)} aria-label={'Xóa địa chỉ ' + (address.label ?? '')} className="flex h-11 w-11 items-center justify-center rounded-full border border-stone-300 text-red-700 dark:border-stone-600 dark:text-red-300"><Trash2 size={16} aria-hidden="true" /></button>
              </div>
            </li>)}
          </ul>}
        </section>
      </div>
    </BuyerAccountShell>
  );
}
