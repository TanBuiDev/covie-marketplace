'use client';

/**
 * Adapted from Stackzero Labs Commerce UI `image-viewer-basic` (MIT License).
 * Lightweight keyboard-accessible lightbox with zoom controls and Escape focus restoration.
 */
import { CatalogMediaImage } from '@/components/commerce/CatalogMediaImage';
import { NotificationSlot } from '@/components/enterprise/NotificationHost';
import { CatalogIllustrationCredit } from '@/components/commerce/CatalogIllustrationCredit';
import { catalogIllustrationForImage } from '@/lib/catalog-illustration-provenance';
import { useCatalogImageOrigin } from '@/lib/use-catalog-image-origin';
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { ChevronLeft, ChevronRight, Maximize2, Minus, Plus, X } from 'lucide-react';

import { Button } from '@/components/atoms/Button/Button';

interface ImageLightboxProps {
  src: string;
  images?: string[];
  alt: string;
}

export function ImageLightbox({ src: fallback, images, alt }: ImageLightboxProps) {
  const [open, setOpen] = useState(false);
  const [scale, setScale] = useState(1);
  const photos = images?.length ? images : [fallback];
  const [index, select] = useState(0);
  const src = photos[index] || photos[0];
  const origin = useCatalogImageOrigin();
  const illustration = catalogIllustrationForImage(src, origin);
  const illustrationLabel = illustration ? ', ảnh minh họa' : '';
  const count = photos.length;
  const touch = useRef<number | null>(null);
  function move(delta: number) {
    setScale(1);
    select(i => (i + delta + count) % count);
  }
  const swipe = {
    onTouchStart: (e: React.TouchEvent) => {
      touch.current = e.touches[0].clientX;
    },
    onTouchEnd: (e: React.TouchEvent) => {
      if (touch.current === null || scale !== 1 || count < 2) return;
      const dx = e.changedTouches[0].clientX - touch.current;
      if (Math.abs(dx) > 50) {
        move(dx > 0 ? -1 : 1);
        e.preventDefault();
      }
      touch.current = null;
    }
  };
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = strip.current?.children[index] as HTMLElement | undefined;
    if (el && strip.current)
      strip.current.scrollLeft = el.offsetLeft - (strip.current.clientWidth - el.clientWidth) / 2;
  }, [index, open]);
  const nav = count > 1 && (
    <div
      onClick={e => e.stopPropagation()}
      className={'mt-3 flex w-full max-w-3xl items-center gap-2' + (open && illustration ? ' shrink-0' : '')}
    >
      <Button
        type="button"
        aria-label="Ảnh trước"
        variant="text"
        className="shrink-0 rounded-full bg-white p-2 text-emerald-800 shadow-sm"
        onClick={() => move(-1)}
      >
        <ChevronLeft size={19} />
      </Button>
      <div
        ref={strip}
        className="no-scrollbar relative flex min-w-0 flex-1 gap-2 overflow-x-auto scroll-smooth py-1"
      >
        {photos.map((url, i) => (
          <Button
            type="button"
            variant="text"
            key={i}
            aria-label={'Xem ảnh ' + (i + 1) + (catalogIllustrationForImage(url, origin) ? ', ảnh minh họa' : '')}
            aria-pressed={i === index}
            className={
              'size-16 shrink-0 overflow-hidden rounded-lg border-2 p-0 ' +
              (i === index ? 'border-emerald-500' : 'border-[#DEDAD1]')
            }
            onClick={() => {
              select(i);
              setScale(1);
            }}
          >
            <CatalogMediaImage
              src={url}
              surface="thumbnail"
              sizes="64px"
              alt=""
              className="size-full"
            />
          </Button>
        ))}
      </div>
      <span
        aria-live="polite"
        className={'text-xs tabular-nums ' + (open ? 'text-white' : '')}
      >
        {index + 1}/{count}
      </span>
      <Button
        type="button"
        aria-label="Ảnh sau"
        variant="text"
        className="shrink-0 rounded-full bg-white p-2 text-emerald-800 shadow-sm"
        onClick={() => move(1)}
      >
        <ChevronRight size={19} />
      </Button>
    </div>
  );
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const triggerEl = triggerRef.current;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const raf = requestAnimationFrame(() => closeRef.current?.focus());

    const onKey = (e: KeyboardEvent) => {
      const dialog = dialogRef.current;
      if (e.key === 'Tab' && dialog) {
        const focusable = Array.from(dialog.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], summary'))
          .filter(el => el.getClientRects().length > 0 &&
            (!el.closest('details:not([open])') || el.tagName === 'SUMMARY'));
        const first = focusable[0], last = focusable[focusable.length - 1];
        const active = document.activeElement;
        if (first && last && (!dialog.contains(active) || (e.shiftKey ? active === first : active === last))) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus();
        }
      }
      if (count > 1 && ['ArrowLeft', 'ArrowRight'].includes(e.key) && !document.activeElement?.closest('[data-testid="catalog-illustration-credit"]')) {
        setScale(1);
        select(i => (i + (e.key === 'ArrowLeft' ? -1 : 1) + count) % count);
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        setScale(1);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      triggerEl?.focus();
    };
  }, [open, count]);

  return (
    <>
      <button
        ref={triggerRef}
        {...swipe}
        type="button"
        onClick={() => {
          setScale(1);
          setOpen(true);
        }}
        aria-label={`Phóng to ảnh ${alt}${illustrationLabel}`}
        className="covie-catalog-media-frame group relative block aspect-[4/3] w-full overflow-hidden rounded-[22px]"
      >
        <CatalogMediaImage
          src={src}
          surface="gallery"
          alt={alt}
          fetchPriority="high"
          className="h-full w-full"
        />
        <span className="backdrop-blur-xs absolute bottom-3.5 right-3.5 inline-flex h-10 items-center gap-1.5 rounded-full bg-white/90 px-3.5 text-[12px] font-semibold text-[#0F172A] shadow-sm transition-colors duration-150 group-hover:bg-white">
          <Maximize2
            className="h-3.5 w-3.5 text-[#059669]"
            aria-hidden="true"
          />
          <span>Phóng to</span>
        </span>
      </button>

      {!open && nav}
      {!open && illustration && <CatalogIllustrationCredit key={src} provenance={illustration}/>}
      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={dialogRef}
            role="dialog"
            data-covie-lightbox-dialog=""
            {...swipe}
            aria-modal="true"
            aria-label={`Xem ảnh phóng to: ${alt}${illustrationLabel}`}
            className={'backdrop-blur-xs fixed inset-0 z-[70] flex flex-col items-center bg-[#0F172A]/90 ' + (illustration ? 'overflow-y-auto px-3 pb-4 pt-16 sm:px-6' : 'justify-center p-6')}
            style={illustration ? { justifyContent: 'safe center' } : undefined}
            onClick={() => {
              setOpen(false);
              setScale(1);
            }}
          >
            <button
              ref={closeRef}
              type="button"
              onClick={() => {
                setOpen(false);
                setScale(1);
              }}
              aria-label="Đóng xem ảnh phóng to"
              className={(illustration ? 'fixed z-10 right-3 top-3' : 'absolute right-5 top-5') + ' flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25'}
            >
              <X
                className="h-5 w-5"
                aria-hidden="true"
              />
            </button>

            <NotificationSlot className="w-full max-w-2xl shrink-0 pr-12"/>
            <div
              className={'relative flex max-h-[82vh] max-w-[90vw] items-center justify-center overflow-auto' + (illustration ? ' shrink-0' : '')}
              onClick={e => e.stopPropagation()}
            >
              <CatalogMediaImage
                src={src}
                surface="zoom"
                alt={alt}
                style={{ transform: `scale(${scale})` }}
                className="max-h-[60dvh] max-w-full rounded-2xl transition-transform duration-150 motion-reduce:transition-none"
              />
            </div>

            <div
              className={'backdrop-blur-xs mt-4 flex items-center gap-2 rounded-full bg-white/15 px-3 py-1.5 text-white' + (illustration ? ' shrink-0' : '')}
              onClick={e => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setScale(s => Math.max(1, Number((s - 0.25).toFixed(2))))}
                disabled={scale <= 1}
                aria-label="Thu nhỏ"
                className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/15 disabled:opacity-40"
              >
                <Minus
                  className="h-4 w-4"
                  aria-hidden="true"
                />
              </button>
              <span className="min-w-[48px] text-center text-[13px] font-semibold tabular-nums">
                {Math.round(scale * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setScale(s => Math.min(2.5, Number((s + 0.25).toFixed(2))))}
                disabled={scale >= 2.5}
                aria-label="Phóng to hơn"
                className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/15 disabled:opacity-40"
              >
                <Plus
                  className="h-4 w-4"
                  aria-hidden="true"
                />
              </button>
            </div>
            {nav}
            {illustration && <div className="w-full max-w-2xl shrink-0" onClick={e => e.stopPropagation()}>
              <CatalogIllustrationCredit key={src} provenance={illustration} dark/>
            </div>}
          </div>,
          document.body
        )}
    </>
  );
}
