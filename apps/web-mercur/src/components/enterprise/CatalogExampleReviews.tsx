'use client';

import { Info, Star } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { CatalogExampleReview } from '@/lib/catalog-example-reviews';

export function CatalogDataInfo({ kind }: { kind: 'reviews' | 'stock' }) {
  const [position, setPosition] = useState<{ left: number; top: number; width: number; above: boolean } | null>(null);
  const open = position !== null;
  const id = useId();
  const ref = useRef<HTMLSpanElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popupRef = useRef<HTMLSpanElement>(null);
  const toggle = () => {
    if (open) { setPosition(null); return; }
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.min(260, window.innerWidth - 24);
    setPosition({ left: Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12)), top: window.innerHeight - rect.bottom > 130 ? rect.bottom + 6 : rect.top - 6, width, above: window.innerHeight - rect.bottom <= 130 });
  };
  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node) && !popupRef.current?.contains(event.target as Node)) setPosition(null);
    };
    const close = () => setPosition(null);
    document.addEventListener('pointerdown', closeOutside);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  return (
    <span ref={ref} className="inline-flex shrink-0 items-center align-middle" onKeyDown={event => {
      if (event.key === 'Escape' && open) { event.stopPropagation(); setPosition(null); }
    }}>
      <button ref={buttonRef} type="button" className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#626A60] hover:bg-[#F1EEE8] hover:text-[#047857] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#047857]" aria-label={kind === 'reviews' ? 'Thông tin về đánh giá' : 'Thông tin về số lượng'} aria-expanded={open} aria-controls={id} onClick={toggle}>
        <Info className="h-4 w-4" aria-hidden="true" />
      </button>
      {position ? createPortal(<span ref={popupRef} id={id} role="status" data-testid="catalog-data-info-popover" className="fixed z-[100] rounded-lg border border-[#DEDAD1] bg-[#FAF8F4] px-3 py-2 text-[12px] font-normal leading-4 text-[#555C54] shadow-lg" style={{ left: position.left, top: position.top, width: position.width, transform: position.above ? 'translateY(-100%)' : undefined }}>
        {kind === 'reviews' ? 'Điểm và đánh giá do CoVie tạo để minh họa, không phải đánh giá của khách đã mua.' : 'Số lượng dùng để trải nghiệm lựa chọn, không phải tồn kho bán thật.'}
      </span>, document.body) : <span id={id} hidden />}
    </span>
  );
}

export function CatalogExampleReviews({ rows, average }: { rows: readonly CatalogExampleReview[]; average?: string | null }) {
  if (!rows.length) return null;
  return (
    <section id="sample-reviews" data-testid="catalog-reference-reviews" aria-labelledby="reviews-heading" aria-describedby="catalog-data-disclosure" className="mt-6 scroll-mt-[158px]">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {average && <span className="flex items-center gap-1 text-[14px] font-semibold text-[#252824]"><Star className="h-4 w-4 fill-[#F59E0B] text-[#F59E0B]" aria-hidden="true" /> {average}/5 · {rows.length} đánh giá</span>}
        <CatalogDataInfo kind="reviews" />
      </div>
      <ul className="mt-4 grid gap-3 md:grid-cols-2">
        {rows.map((row) => (
          <li key={row.persona} className="rounded-2xl border border-[#DEDAD1] bg-[#FAF8F4] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
              <span className="font-semibold text-[#252824]">{row.persona}</span>
              <span className="inline-flex items-center gap-0.5" aria-label={`${row.score} trên 5 sao`}>
                {[1, 2, 3, 4, 5].map(n => <Star key={n} className={`h-3.5 w-3.5 ${n <= row.score ? 'fill-[#F59E0B] text-[#F59E0B]' : 'fill-[#E5E7EB] text-[#E5E7EB]'}`} aria-hidden="true" />)}
              </span>
            </div>
            <p className="mt-2 text-[14px] leading-relaxed text-[#3A4039]">{row.comment}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}