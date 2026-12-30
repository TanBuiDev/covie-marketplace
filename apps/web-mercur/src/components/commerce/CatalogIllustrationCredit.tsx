import type { CatalogIllustrationProvenance } from '@/lib/catalog-illustration-provenance';

// Keep the audited originals in the source manifest. Only shorten the exact,
// reviewed conversion record; any future/unrecognized attribution remains intact.
const standardConversion = 'Giữ nguyên toàn bộ bố cục và tỷ lệ; thu nhỏ tối đa 1.280 px, mã hóa WebP và bỏ metadata. Không cắt ảnh hoặc chỉnh sửa tạo sinh.';
function customerChanges(provenance: Readonly<CatalogIllustrationProvenance>): string | null {
  if (provenance.license === 'Pexels License' && provenance.modifications === standardConversion) return null;
  if (/^CC BY(?:-SA)?\s/.test(provenance.license) && provenance.modifications === standardConversion + ' Bản chuyển đổi theo cùng giấy phép.')
    return 'Ảnh được thu nhỏ, chuyển định dạng và bỏ thông tin kỹ thuật; giữ nguyên bố cục và nội dung. Bản chuyển đổi theo cùng giấy phép.';
  return provenance.modifications;
}

export function CatalogIllustrationCredit({
  provenance, dark = false,
}: { provenance: Readonly<CatalogIllustrationProvenance>; dark?: boolean }) {
  const changes = customerChanges(provenance);
  const linkClass = dark ? 'underline text-white hover:text-emerald-200' : 'underline text-emerald-800 dark:text-emerald-300';
  return (
    <details
      data-testid="catalog-illustration-credit"
      className={'mt-1 max-w-full break-words text-xs leading-relaxed ' + (dark ? 'text-white' : 'text-[#555C54] dark:text-[#D1D5DB]')}
    >
      <summary className={'min-h-11 cursor-pointer rounded px-1 py-3 font-medium underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 ' + (dark ? 'text-white/90' : 'text-emerald-800 dark:text-emerald-300')}>
        Nguồn ảnh
      </summary>
      <div className={'space-y-2 rounded-lg border p-3 text-left ' + (dark ? 'border-white/25 bg-white/10' : 'border-[var(--covie-border-subtle)] bg-[var(--covie-bg-subtle)]')}>
        <p><strong>Ảnh minh họa.</strong>{' '}Không xác nhận mẫu mã, tình trạng, chứng nhận của sản phẩm hoặc đơn vị thực hiện dịch vụ.</p>
        <p>Ảnh: {provenance.creatorUrl
          ? <a className={linkClass} href={provenance.creatorUrl} target="_blank" rel="noopener noreferrer">{provenance.creator}</a>
          : provenance.creator}.
          {' '}<a className={linkClass} href={provenance.sourceUrl} target="_blank" rel="noopener noreferrer">{provenance.title || 'Ảnh gốc'}</a>
          {' · '}<a className={linkClass} href={provenance.licenseUrl} target="_blank" rel="noopener noreferrer">{provenance.license}</a>
        </p>
        {changes && <p><span className="font-medium">Thay đổi đối với ảnh:</span>{' '}{changes}</p>}
      </div>
    </details>
  );
}
