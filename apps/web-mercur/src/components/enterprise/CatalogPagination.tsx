import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { CatalogPageInfo } from '@/lib/covie-api';
import { catalogPageHref, catalogPageTokens } from '@/lib/catalog-pagination';

export function CatalogPagination({ page, path, query }: { page: CatalogPageInfo; path: string; query: string }) {
  const { pageNumber, totalPages } = page;
  if (totalPages < 2) return null;
  const params = new URLSearchParams(query);
  if (page.discoveryAsOf) params.set('discoveryAsOf', page.discoveryAsOf);
  else params.delete('discoveryAsOf');
  const href = (n: number) => catalogPageHref(path, params.toString(), n);
  const button = 'inline-flex h-8 min-w-8 shrink-0 items-center justify-center rounded-full px-1 text-[13px] font-semibold tabular-nums sm:h-10 sm:min-w-10 sm:px-2 sm:text-sm';
  const link = button + ' text-[#555C54] transition-colors hover:bg-[#E6F3EB] hover:text-[#065F46] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#047857]';
  function arrow(previous: boolean) {
    const n = pageNumber + (previous ? -1 : 1);
    const label = previous ? 'Trang trước' : 'Trang sau';
    const icon = previous ? <ChevronLeft size={18} aria-hidden="true" /> : <ChevronRight size={18} aria-hidden="true" />;
    return n < 1 || n > totalPages
      ? <button type="button" disabled aria-label={label} className={button + ' text-[#C2C7C1]'}>{icon}</button>
      : <Link href={href(n)} prefetch={false} rel={previous ? 'prev' : 'next'} aria-label={label} className={link}>{icon}</Link>;
  }
  return (
    <nav aria-label="Phân trang danh mục" className="mt-8 flex justify-center" data-testid="catalog-pagination">
      <div className="inline-flex max-w-full flex-wrap items-center justify-center gap-0.5 rounded-full border border-[#DEDAD1] bg-white p-1 shadow-sm sm:gap-1 sm:p-1.5">
        {arrow(true)}
        {catalogPageTokens(pageNumber, totalPages).map(token =>
          typeof token !== 'number' ? (
            <span key={token} aria-hidden="true" className="px-0.5 text-[#797F75] sm:px-2">…</span>
          ) : token === pageNumber ? (
            <span key={token} aria-current="page" aria-label={`Trang ${token}, trang hiện tại`} className={button + ' bg-[#047857] text-white ring-2 ring-inset ring-[#065F46]/15'}>{token}</span>
          ) : (
            <Link key={token} href={href(token)} prefetch={false} aria-label={`Trang ${token}`} className={link}>{token}</Link>
          )
        )}
        {arrow(false)}
      </div>
    </nav>
  );
}
