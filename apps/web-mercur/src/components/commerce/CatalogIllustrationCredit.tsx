import type { CatalogIllustrationProvenance } from '@/lib/catalog-illustration-provenance';

export function CatalogIllustrationCredit({
  provenance, dark = false,
}: { provenance: Readonly<CatalogIllustrationProvenance>; dark?: boolean }) {
  const linkClass = dark ? 'underline text-white hover:text-emerald-200' : 'underline text-emerald-800 dark:text-emerald-300';
  return (
    <p
      data-testid="catalog-illustration-credit"
      className={'mt-2 max-w-full break-words text-xs leading-relaxed ' + (dark ? 'text-white' : 'text-[#555C54] dark:text-[#D1D5DB]')}
    >
      <strong>Ảnh minh họa.</strong>{' '}Không xác nhận mẫu mã, tình trạng, chứng nhận của sản phẩm hoặc đơn vị thực hiện dịch vụ.
      {' '}Ảnh: {provenance.creatorUrl
        ? <a className={linkClass} href={provenance.creatorUrl} target="_blank" rel="noopener noreferrer">{provenance.creator}</a>
        : provenance.creator}.
      {' '}<a className={linkClass} href={provenance.sourceUrl} target="_blank" rel="noopener noreferrer">{provenance.title || 'Nguồn ảnh'}</a>
      {' · '}<a className={linkClass} href={provenance.licenseUrl} target="_blank" rel="noopener noreferrer">{provenance.license}</a>{' · '}{provenance.modifications}
    </p>
  );
}
