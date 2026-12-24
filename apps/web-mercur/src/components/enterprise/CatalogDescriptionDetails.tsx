import type { CatalogDescriptionFacts } from '@/lib/covie/catalog-description-facts';

export function CatalogDescriptionDetails({ facts }: { facts: CatalogDescriptionFacts }) {
  return (
    <div className="mt-4 text-[#252824]">
      <h3 className="text-[15px] font-semibold">
        {facts.sample?.label ?? 'Đặc điểm và quy cách'}
      </h3>
      {facts.sample && (
        <p className="mt-2 text-[15px] leading-relaxed text-[#555C54]">{facts.sample.text}</p>
      )}
      <dl className="mt-2 divide-y divide-[#DEDAD1] text-[14px]">
        {facts.specs.map(({ label, value }) => (
          <div key={label} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-4 py-2">
            <dt className="font-medium">{label}</dt>
            <dd className="text-[#555C54]">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
