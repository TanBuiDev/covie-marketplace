'use client';

import { useEffect, useRef, useState } from 'react';

import { ArrowDown, ArrowUp, Upload, X } from 'lucide-react';
import Link from 'next/link';
import { toast } from '@/lib/notifications';

import { Button } from '@/components/atoms/Button/Button';
import { ShopTools } from '@/components/enterprise/ShopTools';
import { clientApi } from '@/lib/covie-api';
import { brand, themes, type Design } from '@/lib/showcase';

import { sellerApi } from './seller-api';

type Editor = { profile: { version: number; logoMediaId?: string; coverMediaId?: string }; design: Design };
type Item = { id: string; name: string; listingStatus: string };
type ImageKey = 'logo' | 'cover';
const input = 'w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900';
async function upload(file: File, key: ImageKey) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || !file.size || file.size > 10485760)
    throw Error('Chọn ảnh JPG, PNG hoặc WebP tối đa 10 MB.');
  const r = await clientApi<{
    mediaId: string;
    uploadUrl: string;
    requiredHeaders?: Record<string, string>;
    method?: string;
  }>('/media/uploads', {
    method: 'POST',
    body: {
      purpose: key === 'logo' ? 'MERCHANT_LOGO' : 'MERCHANT_COVER',
      fileSize: file.size,
      contentType: file.type
    }
  });
  if (!r.ok || !r.data?.uploadUrl) throw Error(r.error || 'Không thể khởi tạo tải ảnh.');
  const { mediaId, uploadUrl, requiredHeaders, method } = r.data;
  const sent = await fetch(uploadUrl, {
    method: method || 'PUT',
    headers: requiredHeaders || { 'Content-Type': file.type },
    body: file
  });
  if (!sent.ok) throw Error('Không thể tải ảnh.');
  const ready = await clientApi('/media/' + mediaId + '/complete', {
    method: 'POST',
    headers: { 'Idempotency-Key': crypto.randomUUID() }
  });
  if (!ready.ok) throw Error(ready.error || 'Không xác thực được ảnh.');
  return mediaId;
}
function Picker({
  items,
  selected,
  limit,
  change
}: {
  items: Item[];
  selected: string[];
  limit: number;
  change: (ids: string[]) => void;
}) {
  const [query, search] = useState('');
  const byId = new Map(items.map(it => [it.id, it.name]));
  function move(i: number, n: number) {
    const copy = [...selected];
    copy.splice(i + n, 0, ...copy.splice(i, 1));
    change(copy);
  }
  return (
    <div className="space-y-2">
      {selected.map((id, i) => (
        <div
          key={id}
          className="flex items-center gap-1 rounded-lg bg-emerald-50 px-2 text-emerald-950"
        >
          <span className="min-w-0 flex-1 truncate">
            {i + 1}. {byId.get(id) || 'Mặt hàng không còn trong danh mục'}
          </span>
          <Button
            type="button"
            variant="text"
            className="px-2"
            disabled={!i}
            aria-label="Đưa lên"
            onClick={() => move(i, -1)}
          >
            <ArrowUp size={15} />
          </Button>
          <Button
            type="button"
            variant="text"
            className="px-2"
            disabled={i === selected.length - 1}
            aria-label="Đưa xuống"
            onClick={() => move(i, 1)}
          >
            <ArrowDown size={15} />
          </Button>
          <Button
            type="button"
            variant="text"
            className="px-2"
            aria-label="Bỏ mặt hàng"
            onClick={() => change(selected.filter(v => v !== id))}
          >
            <X size={15} />
          </Button>
        </div>
      ))}
      <details>
        <summary className="cursor-pointer py-2 font-semibold text-emerald-800">
          Chọn mặt hàng ({selected.length}/{limit})
        </summary>
        <input
          className={input}
          aria-label="Tìm mặt hàng"
          value={query}
          onChange={e => search(e.target.value)}
          placeholder="Tìm trong danh mục"
        />
        <div className="max-h-52 overflow-auto py-2">
          {items
            .filter(
              it =>
                it.listingStatus === 'ACTIVE' && it.name.toLowerCase().includes(query.trim().toLowerCase())
            )
            .map(it => (
              <label
                key={it.id}
                className="flex cursor-pointer gap-2 p-2 hover:bg-stone-50"
              >
                <input
                  type="checkbox"
                  className="accent-emerald-700"
                  checked={selected.includes(it.id)}
                  disabled={!selected.includes(it.id) && selected.length >= limit}
                  onChange={e =>
                    change(e.target.checked ? [...selected, it.id] : selected.filter(v => v !== it.id))
                  }
                />
                {it.name}
              </label>
            ))}
          {!items.some(it => it.listingStatus === 'ACTIVE') && <p>Chưa có mặt hàng đang bán.</p>}
        </div>
      </details>
    </div>
  );
}

export function ShowcaseEditor({
  id,
  name,
  onSaved,
  version
}: {
  version: number;
  id: string;
  name: string;
  onSaved: (version: number) => void;
}) {
  const [state, set] = useState<Editor>();
  const [items, list] = useState<Item[]>([]);
  const [error, fail] = useState('');
  const [busy, lock] = useState(false);
  const [previewUrls, updateUrls] = useState(new Map<string,string>());
  const previews = useRef(new Map<string, string>());
  useEffect(() => {
    const urls = previews.current;
    const c = new AbortController();
    Promise.all([
      sellerApi<Editor>(id, '/showcase', { signal: c.signal }),
      sellerApi<Item[]>(id, '/catalog-items', { signal: c.signal })
    ]).then(([a, b]) => {
      if (c.signal.aborted) return;
      if (!a.ok || !a.data || !b.ok || !Array.isArray(b.data))
        return fail(a.error || b.error || 'Không tải được giao diện cửa hàng.');
      set(a.data);
      list(b.data);
    });
    return () => {
      c.abort();
      urls.forEach(url => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, [id]);
  if (!state) return <p className="p-4">{error || 'Đang tải giao diện…'}</p>;
  const { profile, design } = state;
  const [, accent, tint] = themes[design.theme];
  const src = (image?: string) => image && (previewUrls.get(image) || brand(id, image, true));
  const patch = (d: Partial<Design>) => set({ ...state, design: { ...design, ...d } });
  const image = (key: ImageKey, value?: string) =>
    set({ ...state, profile: { ...profile, [key + 'MediaId']: value } });
  const collections = design.collections;
  async function save() {
    if (!state) return;
    lock(true);
    const r = await sellerApi<Editor>(id, '/showcase', {
      method: 'PUT',
      headers: { 'If-Match': '"v' + version + '"' },
      body: { design, logo: profile.logoMediaId || null, cover: profile.coverMediaId || null }
    });
    lock(false);
    if (!r.ok || !r.data) return fail(r.error || 'Không thể lưu. Hãy tải lại nếu hồ sơ vừa thay đổi.');
    set(r.data);
    onSaved(r.data.profile.version);
    fail('');
    toast.success('Đã lưu giao diện cửa hàng.');
  }
  return (
    <section
      id="showcase"
      className="space-y-4 bg-white p-5 text-sm text-stone-900"
    >
      <div className="flex flex-wrap justify-between gap-2">
        <h2 className="font-bold">Giao diện cửa hàng</h2>
        <Link
          className="text-emerald-800 underline"
          target="_blank"
          href={'/sellers/' + id}
        >
          Xem trang công khai
        </Link>
      </div>
      <div
        className="overflow-hidden rounded-2xl"
        style={{ backgroundColor: tint, color: accent }}
      >
        <div
          className="h-32 bg-cover bg-center"
          style={{
            backgroundColor: accent,
            backgroundImage: profile.coverMediaId ? 'url(' + src(profile.coverMediaId) + ')' : undefined
          }}
        />
        <div className="flex items-center gap-3 px-4 pb-4">
          <div
            className="-mt-8 grid size-20 shrink-0 place-items-center rounded-2xl border-4 border-white bg-cover bg-center text-2xl text-white"
            style={{
              backgroundColor: accent,
              backgroundImage: profile.logoMediaId ? 'url(' + src(profile.logoMediaId) + ')' : undefined
            }}
          >
            {!profile.logoMediaId && name[0]}
          </div>
          <strong className="break-words">{name}</strong>
        </div>
      </div>
      <fieldset
        disabled={busy}
        className="min-w-0 space-y-4"
      >
        {(['cover', 'logo'] as const).map(k => (
          <div
            key={k}
            className="flex flex-wrap items-center gap-2"
          >
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 font-semibold">
              <Upload size={15} />
              {k === 'logo' ? 'Logo / ảnh đại diện' : 'Ảnh bìa'}
              <input
                type="file"
                className="sr-only"
                accept="image/jpeg,image/png,image/webp"
                onChange={async e => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  lock(true);
                  fail('');
                  try {
                    const media = await upload(file, k);
                    previews.current.set(media, URL.createObjectURL(file));
                    updateUrls(new Map(previews.current));
                    image(k, media);
                  } catch (e) {
                    fail((e as Error).message);
                  } finally {
                    lock(false);
                  }
                }}
              />
            </label>
            <span className="text-xs text-stone-500">
              {k === 'logo' ? 'Vuông · 400 × 400' : 'Ngang · 1600 × 400'}
            </span>
            {profile[(k + 'MediaId') as 'logoMediaId' | 'coverMediaId'] && (
              <Button
                variant="text"
                onClick={() => image(k)}
              >
                Gỡ ảnh
              </Button>
            )}
          </div>
        ))}
        <p className="text-xs">
          JPG, PNG hoặc WebP · tối đa 10 MB mỗi ảnh. Ảnh bìa được căn giữa trên điện thoại.
        </p>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(themes) as Design['theme'][]).map(t => (
            <Button
              key={t}
              variant="text"
              aria-pressed={design.theme === t}
              className="rounded-full border text-xs"
              style={{
                backgroundColor: themes[t][2],
                color: themes[t][1],
                borderColor: t === design.theme ? themes[t][1] : 'transparent'
              }}
              onClick={() => patch({ theme: t })}
            >
              {themes[t][0]}
            </Button>
          ))}
        </div>
        <h3 className="border-t pt-4 font-semibold">Sản phẩm nổi bật</h3>
        <Picker
          items={items}
          selected={design.featured}
          limit={8}
          change={featured => patch({ featured })}
        />
        <h3 className="border-t pt-4 font-semibold">Bộ sưu tập ({collections.length}/8)</h3>
        {collections.map((s, i) => (
          <div
            key={i}
            className="space-y-2 rounded-xl border p-3"
          >
            <input
              className={input}
              maxLength={60}
              value={s.title}
              aria-label="Tên bộ sưu tập"
              placeholder="Ví dụ: Quà tặng cuối tuần"
              onChange={e =>
                patch({
                  collections: collections.map((v, n) => (n === i ? { ...v, title: e.target.value } : v))
                })
              }
            />
            <Picker
              items={items}
              limit={24}
              selected={s.items}
              change={ids =>
                patch({ collections: collections.map((v, n) => (n === i ? { ...v, items: ids } : v)) })
              }
            />
            <Button
              variant="text"
              onClick={() => patch({ collections: collections.filter((_, n) => n !== i) })}
            >
              Bỏ bộ sưu tập
            </Button>
          </div>
        ))}
        <Button
          variant="tonal"
          disabled={collections.length >= 8}
          onClick={() => patch({ collections: [...collections, { title: '', items: [] }] })}
        >
          Thêm bộ sưu tập
        </Button>
        <p className="text-xs">
          Chỉ mặt hàng đang bán công khai mới xuất hiện. Mỗi bộ sưu tập cần tên riêng và ít nhất một mặt hàng.
        </p>
      </fieldset>
      {error && (
        <p
          role="alert"
          className="text-red-700"
        >
          {error}
        </p>
      )}
      <Button
        className="rounded-xl bg-emerald-700 text-white"
        disabled={busy}
        onClick={save}
      >
        {busy ? 'Đang xử lý…' : 'Lưu giao diện'}
      </Button>
      <ShopTools
        id={id}
        name={name}
      />
      <Link
        href="/seller/locations"
        className="block text-emerald-800 underline"
      >
        Quản lý chi nhánh và giờ mở cửa
      </Link>
    </section>
  );
}
