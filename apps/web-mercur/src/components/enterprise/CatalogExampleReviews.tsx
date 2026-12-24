import { Star } from 'lucide-react';
import type { CatalogExampleReview } from '@/lib/catalog-example-reviews';

export function CatalogExampleReviews({ rows, average }: { rows: readonly CatalogExampleReview[]; average?: string | null }) {
  if (!rows.length) return null;
  return (
    <section id="sample-reviews" data-testid="catalog-reference-reviews" aria-labelledby="sample-reviews-title" aria-describedby="catalog-experience-notice" className="mt-6 scroll-mt-[190px]">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h3 id="sample-reviews-title" className="text-[16px] font-semibold text-[#252824]">Nhận xét tham khảo</h3>
        {average && <span className="flex items-center gap-1 text-[14px] font-semibold text-[#252824]"><Star className="h-4 w-4 fill-[#F59E0B] text-[#F59E0B]" aria-hidden="true" /> {average}/5 · {rows.length} nhận xét</span>}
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