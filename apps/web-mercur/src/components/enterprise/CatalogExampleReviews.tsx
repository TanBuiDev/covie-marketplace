import { Star } from 'lucide-react';
import type { CatalogExampleReview } from '@/lib/catalog-example-reviews';

export function CatalogExampleReviews({ rows }: { rows: readonly CatalogExampleReview[] }) {
  if (!rows.length) return null;
  return (
    <section id="sample-reviews" aria-labelledby="sample-reviews-title" className="mt-8 border-t border-[#DEDAD1] pt-6">
      <h3 id="sample-reviews-title" className="text-[18px] font-bold text-[#252824]">Đánh giá mẫu</h3>
      <p className="mt-1 text-[13px] text-[#555C54]">
        CoVie biên soạn các ví dụ này để minh họa. Đây không phải nhận xét của khách đã mua và không tính vào điểm sản phẩm.
      </p>
      <ul className="mt-4 grid gap-3 md:grid-cols-2">
        {rows.map((row) => (
          <li key={row.persona} className="rounded-2xl border border-[#DEDAD1] bg-[#FAF8F4] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
              <span className="font-semibold text-[#252824]">Nhân vật mẫu: {row.persona}</span>
              <span className="inline-flex items-center gap-1 text-[#555C54]">
                <Star className="h-3.5 w-3.5 text-[#82620E]" aria-hidden="true" />
                {row.score}/5 <span>(mẫu)</span>
              </span>
            </div>
            <p className="mt-2 text-[14px] leading-relaxed text-[#3A4039]">{row.comment}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}