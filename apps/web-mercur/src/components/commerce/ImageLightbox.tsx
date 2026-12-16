'use client';

/**
 * Adapted from Stackzero Labs Commerce UI `image-viewer-basic` (MIT License).
 * Lightweight keyboard-accessible lightbox with zoom controls and Escape focus restoration.
 */
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Maximize2, Minus, Plus, X } from 'lucide-react';

interface ImageLightboxProps {
  src: string;
  alt: string;
}

export function ImageLightbox({ src, alt }: ImageLightboxProps) {
  const [open, setOpen] = useState(false);
  const [scale, setScale] = useState(1);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const triggerEl = triggerRef.current;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const raf = requestAnimationFrame(() => closeRef.current?.focus());

    const onKey = (e: KeyboardEvent) => {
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
  }, [open]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          setScale(1);
          setOpen(true);
        }}
        aria-label={`Phóng to ảnh ${alt}`}
        className="group relative block aspect-[4/3] w-full overflow-hidden rounded-[22px] bg-[#F1F5F9]"
      >
        <img src={src} alt={alt} className="h-full w-full object-cover" />
        <span className="absolute bottom-3.5 right-3.5 inline-flex h-10 items-center gap-1.5 rounded-full bg-white/90 px-3.5 text-[12px] font-semibold text-[#0F172A] shadow-sm backdrop-blur-xs transition-colors duration-150 group-hover:bg-white">
          <Maximize2 className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
          <span>Phóng to</span>
        </span>
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Xem ảnh phóng to: ${alt}`}
            className="fixed inset-0 z-[70] flex flex-col items-center justify-center bg-[#0F172A]/90 p-6 backdrop-blur-xs"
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
              className="absolute right-5 top-5 flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>

            <div
              className="flex max-h-[82vh] max-w-[90vw] items-center justify-center overflow-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <img
                src={src}
                alt={alt}
                style={{ transform: `scale(${scale})` }}
                className="max-h-[80vh] max-w-full rounded-2xl object-contain transition-transform duration-150"
              />
            </div>

            <div
              className="mt-4 flex items-center gap-2 rounded-full bg-white/15 px-3 py-1.5 text-white backdrop-blur-xs"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setScale((s) => Math.max(1, Number((s - 0.25).toFixed(2))))}
                disabled={scale <= 1}
                aria-label="Thu nhỏ"
                className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/15 disabled:opacity-40"
              >
                <Minus className="h-4 w-4" aria-hidden="true" />
              </button>
              <span className="min-w-[48px] text-center text-[13px] font-semibold tabular-nums">
                {Math.round(scale * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setScale((s) => Math.min(2.5, Number((s + 0.25).toFixed(2))))}
                disabled={scale >= 2.5}
                aria-label="Phóng to hơn"
                className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/15 disabled:opacity-40"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
