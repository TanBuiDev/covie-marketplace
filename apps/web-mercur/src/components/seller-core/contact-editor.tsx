'use client';

import { useState } from 'react';

import { toast } from '@/lib/notifications';

import { Button } from '@/components/atoms/Button/Button';

import { sellerApi } from './seller-api';

const kinds: Record<string, string> = { PHONE: 'Điện thoại', ZALO_LINK: 'Zalo', MESSENGER_LINK: 'Messenger' };
export type Contact = {
  id: string;
  version: number;
  contactType: string;
  value?: string;
  publicContact: boolean;
  primary: boolean;
  merchantLocationId?: string;
};
const field = 'h-10 w-full rounded-md border border-[var(--ms-border-strong)] bg-[var(--ms-bg-field)] px-3';
function normalize(type: string, input: string) {
  const raw = input.trim();
  const phone = raw.replace(/[ ().-]/g, '');
  if (type === 'PHONE') return /^\+?\d{8,15}$/.test(phone) ? phone : null;
  if (type === 'ZALO_LINK' && /^\+?\d{8,15}$/.test(phone))
    return 'https://zalo.me/' + phone.replace(/^\+/, '');
  const hosts =
    type === 'ZALO_LINK' ? ['zalo.me', 'www.zalo.me'] : ['m.me', 'www.messenger.com', 'messenger.com'];
  try {
    const url = new URL(raw.includes('://') ? raw : 'https://' + raw);
    if (
      url.protocol === 'https:' &&
      hosts.includes(url.hostname) &&
      !url.username &&
      !url.password &&
      !url.port &&
      url.pathname.length > 1
    )
      return url.href;
  } catch {
    return null;
  }
  return null;
}
export function ContactEditor({
  merchant,
  rows,
  refresh
}: {
  merchant: string;
  rows: Contact[];
  refresh: () => void;
}) {
  const [draft, set] = useState<Contact | null>(null);
  const [busy, lock] = useState(false);
  async function save(c: Contact, remove = false) {
    if (remove && !confirm('Xóa kênh liên hệ này khỏi cửa hàng?')) return;
    const value = remove ? '' : normalize(c.contactType, c.value || '');
    if (!remove && !value)
      return toast.error('Kiểm tra số điện thoại hoặc liên kết Zalo, Messenger theo mẫu.');
    lock(true);
    const res = await sellerApi(merchant, '/contacts' + (c.id ? '/' + c.id : ''), {
      method: remove ? 'DELETE' : c.id ? 'PATCH' : 'POST',
      headers: c.id ? { 'If-Match': '"v' + c.version + '"' } : {},
      body: remove
        ? undefined
        : {
            contactType: c.contactType,
            value,
            merchantLocationId: c.merchantLocationId,
            primary: c.primary,
            publicContact: c.publicContact
          }
    });
    lock(false);
    if (!res.ok) return toast.error(res.error || 'Không lưu được liên hệ');
    toast.success(remove ? 'Đã xóa liên hệ' : 'Đã lưu liên hệ');
    set(null);
    refresh();
  }
  return (
    <div className="space-y-4 p-5 text-[13px]">
      <p>Kênh công khai hiển thị trên gian hàng và trang sản phẩm.</p>
      {rows.map(c => (
        <div
          key={c.id}
          className="flex flex-wrap items-center gap-2 border-b border-[var(--ms-border-base)] pb-3"
        >
          <div className="min-w-0 flex-1 basis-48">
            <strong>{kinds[c.contactType] || c.contactType}</strong> · {c.publicContact ? 'Công khai' : 'Ẩn'}
            {c.primary ? ' · Chính' : ''}
            {c.merchantLocationId ? ' · Chi nhánh' : ''}
            <p className="break-all">{c.value}</p>
          </div>
          {Object.hasOwn(kinds, c.contactType) && (
            <Button
              variant="tonal"
              disabled={!!draft || busy}
              onClick={() => set(c)}
            >
              Sửa
            </Button>
          )}
          <Button
            variant="text"
            className="text-red-700"
            disabled={!!draft || busy}
            onClick={() => save(c, true)}
          >
            Xóa
          </Button>
        </div>
      ))}
      {!draft ? (
        <Button
          variant="tonal"
          onClick={() =>
            set({ id: '', version: 0, contactType: 'PHONE', publicContact: true, primary: false })
          }
        >
          Thêm liên hệ
        </Button>
      ) : (
        <form
          className="space-y-3"
          onSubmit={e => {
            e.preventDefault();
            void save(draft);
          }}
        >
          <div className="grid gap-3 sm:grid-cols-[145px_1fr]">
            <label>
              Kênh
              <select
                className={field}
                value={draft.contactType}
                onChange={e => set({ ...draft, contactType: e.target.value, value: '' })}
              >
                {Object.entries(kinds).map(([k, n]) => (
                  <option
                    key={k}
                    value={k}
                  >
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {draft.contactType === 'PHONE'
                ? 'Số điện thoại'
                : draft.contactType === 'ZALO_LINK'
                  ? 'Số Zalo hoặc liên kết'
                  : 'Liên kết Messenger'}
              <input
                className={field}
                required
                maxLength={255}
                value={draft.value || ''}
                onChange={e => set({ ...draft, value: e.target.value })}
                placeholder={
                  draft.contactType === 'PHONE'
                    ? '09xx xxx xxx'
                    : draft.contactType === 'ZALO_LINK'
                      ? 'https://zalo.me/…'
                      : 'https://m.me/…'
                }
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-4">
            <label>
              <input
                type="checkbox"
                checked={draft.publicContact}
                onChange={e => set({ ...draft, publicContact: e.target.checked })}
              />{' '}
              Công khai
            </label>
            <label>
              <input
                type="checkbox"
                checked={draft.primary}
                onChange={e => set({ ...draft, primary: e.target.checked })}
              />{' '}
              Kênh chính của loại này
            </label>
          </div>
          <Button
            type="submit"
            disabled={busy}
            className="bg-emerald-700 text-white"
          >
            Lưu liên hệ
          </Button>{' '}
          <Button
            type="button"
            disabled={busy}
            variant="text"
            onClick={() => set(null)}
          >
            Hủy
          </Button>
        </form>
      )}
    </div>
  );
}
