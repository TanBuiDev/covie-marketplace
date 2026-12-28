'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { RefreshCw } from 'lucide-react';
import type { CatalogReadFailure } from '@/lib/catalog-read';

export function CatalogReadRecovery({
  failure, title = 'Tạm thời chưa tải được danh mục', compact = false,
  onRetry, pending = false,
}: {
  failure?: CatalogReadFailure;
  title?: string;
  compact?: boolean;
  onRetry?: () => void;
  pending?: boolean;
}) {
  const router = useRouter();
  const [refreshing, startTransition] = useTransition();
  const retryAt = failure?.retryAt;
  const [readyFor, setReadyFor] = useState<number>();
  const clickedHere = useRef<string | undefined>(undefined);
  const busy = pending || refreshing;
  const coolingDown = retryAt !== undefined && readyFor !== retryAt;
  useEffect(() => {
    if (retryAt === undefined) return;
    let timer: ReturnType<typeof setTimeout>;
    const check = () => {
      const remaining = retryAt - Date.now();
      if (remaining <= 0) setReadyFor(retryAt);
      else timer = setTimeout(check, Math.min(remaining + 10, 2147483647));
    };
    timer = setTimeout(check, 0);
    return () => clearTimeout(timer);
  }, [retryAt]);

  // Preserve the retry button's focus during a failed retry. Once the result
  // replaces this panel, restore focus to the useful heading on the same URL.
  useEffect(() => () => {
    if (!clickedHere.current || clickedHere.current !== window.location.href) return;
    requestAnimationFrame(() => {
      if (clickedHere.current !== window.location.href || document.activeElement !== document.body) return;
      const heading = document.querySelector<HTMLElement>('#main-content h1');
      if (heading) {
        if (!heading.hasAttribute('tabindex')) heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
      }
    });
  }, []);

  const retry = () => {
    if (busy || coolingDown) return;
    clickedHere.current = window.location.href;
    if (onRetry) onRetry();
    else startTransition(() => router.refresh());
  };

  return (
    <section
      data-testid="catalog-read-recovery"
      data-read-kind={failure?.kind || 'unavailable'}
      aria-label={title}
      className={compact
        ? 'flex flex-wrap items-center justify-center gap-3 border-b border-[#DEDAD1] bg-[#FAF8F4] px-4 py-2 text-center text-sm'
        : 'mt-8 space-y-3 rounded-[22px] border border-[#DEDAD1] bg-[#FAF8F4] px-6 py-10 text-center'}
    >
      <div role="status" aria-live="polite">
        <h2 className={compact ? 'font-semibold text-[#252824]' : 'text-[20px] font-bold text-[#252824]'}>{title}</h2>
        <p className="text-sm leading-6 text-[#555C54]">
          {failure?.kind === 'rate-limit'
            ? 'Hệ thống đang bận. Vui lòng đợi một chút rồi thử lại.'
            : 'Không thể nhận dữ liệu lúc này. Thử lại mà không cần tải lại toàn bộ trang.'}
        </p>
      </div>
      <button
        type="button"
        data-testid="catalog-retry"
        aria-disabled={busy || coolingDown}
        onClick={retry}
        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-[#86C9A5] bg-[#E6F3EB] px-5 text-sm font-semibold text-[#065F46] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#047857] aria-disabled:cursor-wait aria-disabled:opacity-65"
      >
        <RefreshCw size={16} aria-hidden="true" className={busy ? 'motion-safe:animate-spin' : undefined} />
        {busy ? 'Đang thử lại…' : coolingDown ? 'Vui lòng chờ…' : 'Thử lại'}
      </button>
    </section>
  );
}

export function CatalogRecoveryPage({ failure, title }: { failure?: CatalogReadFailure; title: string }) {
  return <main id="main-content" className="mercur-container py-8">
    <h1 className="covie-type-page text-[#252824]" tabIndex={-1}>{title}</h1>
    <CatalogReadRecovery failure={failure} title={title} />
  </main>;
}
