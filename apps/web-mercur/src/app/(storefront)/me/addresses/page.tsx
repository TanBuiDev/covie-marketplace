'use client';

import React, { useEffect, useState } from 'react';
import { CheckCircle2, MapPin, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { clientApi } from '@/lib/covie-api';
import { COVIE_AREA_PRESETS } from '@/lib/covie-areas';
import { useStorefront } from '@/components/enterprise/StorefrontContext';
import { BuyerAccountShell } from '@/components/buyer/BuyerAccountShell';

interface SavedAddress {
  id: string;
  label?: string;
  recipientName?: string;
  phone?: string;
  addressText?: string;
  latitude?: number;
  longitude?: number;
  defaultAddress?: boolean;
}

export default function BuyerAddressesPage() {
  const { user, refreshSession } = useStorefront();
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshTick, setRefreshTick] = useState(0);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [label, setLabel] = useState('Nhà riêng');
  const [recipientName, setRecipientName] = useState('');
  const [phone, setPhone] = useState('');
  const [addressText, setAddressText] = useState('');
  const [areaPresetId, setAreaPresetId] = useState('vinhomes-grand-park');
  const [isDefault, setIsDefault] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    let active = true;
    const controller = new AbortController();
    clientApi<SavedAddress[]>('/me/addresses', { signal: controller.signal }).then((res) => {
      if (!active) return;
      if (res.ok && Array.isArray(res.data)) setAddresses(res.data);
      setLoading(false);
    });
    return () => {
      active = false;
      controller.abort();
    };
  }, [user, refreshTick]);

  const openCreate = () => {
    setEditingId(null);
    setLabel('Nhà riêng');
    setRecipientName(user?.displayName || '');
    setPhone('');
    setAddressText('');
    setIsDefault(addresses.length === 0);
    setShowForm(true);
  };

  const openEdit = (a: SavedAddress) => {
    setEditingId(a.id);
    setLabel(a.label || 'Địa chỉ');
    setRecipientName(a.recipientName || '');
    setPhone(a.phone || '');
    setAddressText(a.addressText || '');
    setIsDefault(Boolean(a.defaultAddress));
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addressText.trim()) {
      toast.error('Vui lòng nhập địa chỉ chi tiết.');
      return;
    }
    setSaving(true);
    const preset = COVIE_AREA_PRESETS.find((p) => p.id === areaPresetId) || COVIE_AREA_PRESETS[0];
    const body = {
      label: label.trim() || 'Địa chỉ',
      recipientName: recipientName.trim() || user?.displayName || 'Người nhận',
      phone: phone.trim() || '0909000111',
      addressText: addressText.trim(),
      latitude: preset.lat,
      longitude: preset.lng,
      pinSource: 'USER_ADJUSTED',
      note: '',
      defaultAddress: isDefault,
    };

    const res = editingId
      ? await clientApi<SavedAddress>(`/me/addresses/${editingId}`, { method: 'PATCH', body })
      : await clientApi<SavedAddress>('/me/addresses', { method: 'POST', body });
    setSaving(false);

    if (!res.ok) {
      toast.error(res.error || 'Không thể lưu địa chỉ.');
      return;
    }
    toast.success(editingId ? 'Đã cập nhật địa chỉ.' : 'Đã thêm địa chỉ mới.');
    setShowForm(false);
    setEditingId(null);
    setRefreshTick((t) => t + 1);
    await refreshSession();
  };

  const handleSetDefault = async (a: SavedAddress) => {
    const res = await clientApi(`/me/addresses/${a.id}`, {
      method: 'PATCH',
      body: { defaultAddress: true },
    });
    if (!res.ok) {
      toast.error(res.error || 'Không thể đặt làm địa chỉ mặc định.');
      return;
    }
    toast.success('Đã đặt làm địa chỉ mặc định.');
    setRefreshTick((t) => t + 1);
  };

  const handleDelete = async (id: string) => {
    const res = await clientApi(`/me/addresses/${id}`, { method: 'DELETE' });
    if (!res.ok) {
      toast.error(res.error || 'Không thể xóa địa chỉ này.');
      return;
    }
    toast.success('Đã xóa địa chỉ.');
    setRefreshTick((t) => t + 1);
  };

  return (
    <BuyerAccountShell
      title="Sổ địa chỉ giao nhận"
      subtitle="Quản lý địa chỉ nhận hàng và vị trí đặt dịch vụ tận nơi theo địa bàn hoạt động của CoVie."
      actions={
        <button
          type="button"
          onClick={openCreate}
          data-testid="buyer-add-address-btn"
          className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#047857] px-4 text-[13px] font-semibold text-white hover:bg-[#065F46]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Thêm địa chỉ mới</span>
        </button>
      }
    >
      <div className="space-y-5" data-testid="buyer-addresses-page">
        {showForm && (
          <form
            onSubmit={(e) => void handleSubmit(e)}
            data-testid="buyer-address-form"
            className="space-y-4 rounded-[22px] border border-[#86C9A5] bg-white p-6"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-bold text-[#252824]">
                {editingId ? 'Chỉnh sửa địa chỉ' : 'Thêm địa chỉ giao nhận mới'}
              </h2>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="text-[13px] font-semibold text-[#555C54] hover:text-[#252824]"
              >
                Hủy
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="addr-label" className="mb-1 block text-[12px] font-semibold text-[#252824]">
                  Nhãn địa chỉ
                </label>
                <input
                  id="addr-label"
                  type="text"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="Nhà riêng, Văn phòng..."
                  className="h-10 w-full rounded-xl border border-[#797F75] bg-white px-3 text-[14px]"
                />
              </div>
              <div>
                <label htmlFor="addr-recipient" className="mb-1 block text-[12px] font-semibold text-[#252824]">
                  Người nhận
                </label>
                <input
                  id="addr-recipient"
                  type="text"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  placeholder="Họ tên người nhận"
                  className="h-10 w-full rounded-xl border border-[#797F75] bg-white px-3 text-[14px]"
                />
              </div>
              <div>
                <label htmlFor="addr-phone" className="mb-1 block text-[12px] font-semibold text-[#252824]">
                  Số điện thoại
                </label>
                <input
                  id="addr-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0909 000 111"
                  className="h-10 w-full rounded-xl border border-[#797F75] bg-white px-3 text-[14px]"
                />
              </div>
              <div>
                <label htmlFor="addr-area" className="mb-1 block text-[12px] font-semibold text-[#252824]">
                  Khu vực / Tọa độ gần nhất
                </label>
                <select
                  id="addr-area"
                  value={areaPresetId}
                  onChange={(e) => setAreaPresetId(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#797F75] bg-white px-3 text-[14px]"
                >
                  {COVIE_AREA_PRESETS.filter((p) => p.inCoverage).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="addr-text" className="mb-1 block text-[12px] font-semibold text-[#252824]">
                Địa chỉ chi tiết (số nhà, tòa nhà, đường, phường/xã) *
              </label>
              <input
                id="addr-text"
                type="text"
                required
                value={addressText}
                onChange={(e) => setAddressText(e.target.value)}
                placeholder="VD: Căn hộ S5.03-1208, Vinhomes Grand Park, TP. Thủ Đức"
                className="h-10 w-full rounded-xl border border-[#797F75] bg-white px-3 text-[14px]"
              />
            </div>

            <label className="flex items-center gap-2 text-[13px] font-medium text-[#252824]">
              <input
                type="checkbox"
                checked={isDefault}
                onChange={(e) => setIsDefault(e.target.checked)}
                className="h-4 w-4 accent-[#047857]"
              />
              <span>Đặt làm địa chỉ giao nhận mặc định</span>
            </label>

            <button
              type="submit"
              disabled={saving}
              data-testid="buyer-address-save-btn"
              className="inline-flex h-10 items-center rounded-full bg-[#047857] px-5 text-[13px] font-semibold text-white hover:bg-[#065F46] disabled:opacity-50"
            >
              {saving ? 'Đang lưu...' : editingId ? 'Cập nhật địa chỉ' : 'Lưu địa chỉ mới'}
            </button>
          </form>
        )}

        <section className="rounded-[22px] border border-[#DEDAD1] bg-white p-6">
          <h2 className="flex items-center gap-2 text-[16px] font-bold text-[#252824]">
            <MapPin className="h-4 w-4 text-[#047857]" aria-hidden="true" />
            <span>Địa chỉ đã lưu ({addresses.length})</span>
          </h2>

          {loading ? (
            <p className="mt-4 text-[14px] text-[#555C54]">Đang tải sổ địa chỉ...</p>
          ) : addresses.length === 0 ? (
            <p className="mt-4 rounded-xl bg-[#FAF8F4] p-5 text-[14px] text-[#555C54]">
              Chưa có địa chỉ giao nhận nào. Nhấn &ldquo;Thêm địa chỉ mới&rdquo; để bắt đầu.
            </p>
          ) : (
            <ul className="mt-4 space-y-3" data-testid="buyer-addresses-list">
              {addresses.map((a) => (
                <li
                  key={a.id}
                  data-testid={`buyer-address-row-${a.id}`}
                  className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-[#DEDAD1] bg-[#FAF8F4] p-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[14px] font-bold text-[#252824]">
                        {a.label || 'Địa chỉ đã lưu'}
                      </span>
                      {a.defaultAddress && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F3EB] px-2.5 py-0.5 text-[11px] font-semibold text-[#047857]">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" /> Mặc định
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[13px] text-[#252824]">{a.addressText}</p>
                    {(a.recipientName || a.phone) && (
                      <p className="mt-0.5 text-[12px] text-[#555C54]">
                        {[a.recipientName, a.phone].filter(Boolean).join(' · ')}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {!a.defaultAddress && (
                      <button
                        type="button"
                        onClick={() => void handleSetDefault(a)}
                        className="rounded-full border border-[#DEDAD1] bg-white px-3 py-1.5 text-[12px] font-semibold text-[#252824] hover:border-[#047857] hover:text-[#047857]"
                      >
                        Đặt mặc định
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openEdit(a)}
                      aria-label={`Sửa địa chỉ ${a.label || ''}`}
                      className="flex h-9 w-9 items-center justify-center rounded-full border border-[#DEDAD1] bg-white text-[#555C54] hover:text-[#047857]"
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(a.id)}
                      aria-label={`Xóa địa chỉ ${a.label || ''}`}
                      className="flex h-9 w-9 items-center justify-center rounded-full border border-[#DEDAD1] bg-white text-[#555C54] hover:bg-[#FCEBE7] hover:text-[#942F28]"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </BuyerAccountShell>
  );
}
