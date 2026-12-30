'use client';

import { NotificationSlot } from './NotificationHost';

import { useRef, useState } from 'react';

import { Copy, QrCode, Share2, Star, X } from 'lucide-react';
import { toast } from '@/lib/notifications';

import { Button } from '@/components/atoms/Button/Button';
import {EnterpriseProductCard} from './EnterpriseProductCard'
import { clientApi, type CovieReview,type CovieCatalogItem } from '@/lib/covie-api';

export function ShopTools({ id, name }: { id: string; name: string }) {
  const modal = useRef<HTMLDialogElement>(null);
  const [code, set] = useState('');
  const [url, link] = useState('');
  const address = () => window.location.origin + '/sellers/' + encodeURIComponent(id);
  async function copy() {
    try {
      await navigator.clipboard.writeText(address());
      toast.success('Đã sao chép đường dẫn.');
    } catch {
      await openQR();
      toast.info('Chọn đường dẫn bên dưới để sao chép.');
    }
  }
  async function openQR() {
    link(address());
    modal.current?.showModal();
    try {
      const qr = await import('qrcode');
      set(await qr.toDataURL(address(), { width: 480, margin: 4, errorCorrectionLevel: 'M' }));
    } catch {
      toast.error('Không tạo được mã QR.');
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant="text"
        className="inline-flex items-center gap-2 rounded-full border border-emerald-700/30 text-sm text-emerald-800"
        onClick={async () => {
          if (!navigator.share) return copy();
          try {
            await navigator.share({ title: name, url: address() });
          } catch (e) {
            if ((e as Error).name !== 'AbortError') await copy();
          }
        }}
      >
        <Share2 size={15} />
        Chia sẻ
      </Button>
      <Button
        type="button"
        variant="text"
        className="inline-flex items-center gap-2 rounded-full border border-emerald-700/30 text-sm text-emerald-800"
        onClick={openQR}
      >
        <QrCode size={16} />
        Mã QR
      </Button>
      <dialog
        ref={modal}
        aria-label="Mã QR cửa hàng"
        className="fixed inset-0 m-auto w-[min(90vw,360px)] rounded-3xl bg-white p-5 text-center text-stone-900 backdrop:bg-black/50"
      >
        <div className="flex items-center justify-between gap-2">
          <strong>{name}</strong>
          <Button
            variant="text"
            className="rounded-full text-stone-700" aria-label="Đóng"
            onClick={() => modal.current?.close()}
          >
            <X size={18} />
          </Button>
        </div>
        <NotificationSlot />
        {code && (
          <a
            download={'CoVie-' + id + '.png'}
            href={code}
            className="font-semibold text-emerald-800"
          >
            <span
              role="img"
              aria-label="Mã QR"
              className="mx-auto block aspect-square w-full bg-contain"
              style={{ backgroundImage: 'url(' + code + ')' }}
            />
            Tải mã QR
          </a>
        )}
        <input
          readOnly
          aria-label="Đường dẫn cửa hàng"
          onFocus={e => e.target.select()}
          value={url}
          className="my-4 w-full rounded-lg border p-2 text-xs"
        />
        <Button
          variant="tonal"
          className="inline-flex gap-2"
          onClick={copy}
        >
          <Copy size={16} />
          Sao chép liên kết
        </Button>
      </dialog>
    </div>
  );
}
export function ShopReviews({
  id,
  items,
  nextCursor
}: {
  id: string;
  items: CovieReview[];
  nextCursor?: string;
}) {
  const [rows, append] = useState(items),
    [cursor, next] = useState(nextCursor),
    [busy, lock] = useState(false);
  return (
    <>
      <div className="grid gap-4 md:grid-cols-2">
        {rows.map(r => (
          <article
            className="space-y-2 rounded-2xl border border-stone-200 bg-white p-5 text-sm text-stone-900"
            key={r.id}
          >
            <div className="flex flex-wrap justify-between gap-2">
              <strong>{r.reviewer?.displayName || 'Khách hàng CoVie'}</strong>
              <span className="flex items-center gap-1">
                <Star
                  size={15}
                  fill="#f9ad29"
                  color="#f9ad29"
                />
                {r.rating}/5
              </span>
            </div>
            <p className="whitespace-pre-line break-words">{r.comment}</p>
            <p className="text-xs text-stone-500">
              {new Date(r.createdAt).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}
              {r.verifiedPurchase ? ' · Đã mua hàng' : ''}
            </p>
          </article>
        ))}
      </div>
      {!rows.length && <p>Chưa có đánh giá.</p>}
      {cursor && (
        <Button
          disabled={busy}
          variant="tonal"
          onClick={async () => {
            lock(true);
            const r = await clientApi<{ items: CovieReview[]; page: { nextCursor?: string } }>(
              '/merchants/' + id + '/reviews?cursor=' + encodeURIComponent(cursor)
            );
            lock(false);
            if (!r.ok || !r.data) return toast.error('Không tải được đánh giá.');
            append([...rows, ...r.data.items]);
            next(r.data.page?.nextCursor);
          }}
        >
          Xem thêm đánh giá
        </Button>
      )}
    </>
  );
}

export function MoreItems({merchant,initial}:{merchant:CovieCatalogItem['merchant'];initial?:string}){
 const [items,list]=useState<CovieCatalogItem[]>([])
 const [cursor,next]=useState(initial)
 const [busy,lock]=useState(false)
 return <><div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 lg:gap-5">
 {items.map(it=><EnterpriseProductCard key={it.id} item={{...it,merchant}} hideMerchantName/>)}
 </div>
 {cursor&&<Button disabled={busy} variant="tonal" onClick={async()=>{
 lock(true)
 const res=await clientApi<{page:{items:CovieCatalogItem[];nextCursor?:string}}>('/catalog/merchants/'+merchant.id+'/items?limit=24&cursor='+encodeURIComponent(cursor))
 lock(false)
 if(!res.ok||!res.data?.page)return toast.error('Không tải được mặt hàng.')
 list([...items,...res.data.page.items]);next(res.data.page.nextCursor)
 }}>Xem thêm mặt hàng</Button>}</>
}
