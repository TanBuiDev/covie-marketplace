import type { Metadata } from 'next';
import { fetchPublicStorefrontCms } from '@/lib/covie-server-api';
import { StorefrontShellServer } from '@/components/enterprise/StorefrontShellServer';

const DEFAULT_SITE_TITLE =
  'CoVie — Chợ Việt quanh bạn · Mua sắm, Dịch vụ & Thanh lý địa phương';
const DEFAULT_META_DESCRIPTION =
  'Chợ Việt hiện đại kết nối sản phẩm tươi sạch, đồ thanh lý chọn lọc và dịch vụ tận nơi từ các cửa hàng quanh khu vực của bạn.';
const DEFAULT_OG_TITLE = 'CoVie — Chợ Việt quanh bạn';

function resolveSafeUrl(candidate: string | undefined | null, fallback: string): URL {
  if (candidate) {
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed;
      }
    } catch {
      // fallback below
    }
  }
  return new URL(fallback);
}

export async function generateMetadata(): Promise<Metadata> {
  const cms = await fetchPublicStorefrontCms();
  const seo = cms?.seo;
  const fallbackBase = process.env.COVIE_PUBLIC_URL || process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3001';
  const siteTitle = seo?.siteTitle?.trim() || DEFAULT_SITE_TITLE;
  const storedMetaDescription = seo?.metaDescription?.trim();
  const metaDescription = storedMetaDescription === 'Khám phá thực phẩm tươi sạch, tạp hóa, đồ thanh lý chọn lọc và dịch vụ tận nơi từ các cửa hàng địa phương đã xác minh trên CoVie.'
    ? 'Khám phá thực phẩm tươi sạch, tạp hóa, đồ thanh lý chọn lọc và dịch vụ tận nơi từ các cửa hàng địa phương trên CoVie.'
    : storedMetaDescription || DEFAULT_META_DESCRIPTION;
  const ogTitle = seo?.ogTitle?.trim() || DEFAULT_OG_TITLE;
  const ogDescription = seo?.ogDescription?.trim() || metaDescription;
  const canonicalUrl = seo?.canonicalBaseUrl?.trim();
  const metadataBase = resolveSafeUrl(canonicalUrl, fallbackBase);

  return {
    metadataBase,
    title: {
      template: '%s | CoVie — Chợ Việt quanh bạn',
      default: siteTitle,
    },
    description: metaDescription,
    openGraph: {
      title: ogTitle,
      description: ogDescription,
      images: [
        {
          url: '/brand/covie/logo-light.png',
          width: 2400,
          height: 620,
          alt: 'CoVie — Signature Flow',
        },
      ],
    },
  };
}

export default function StorefrontGroupLayout({ children }: { children: React.ReactNode }) {
  return <StorefrontShellServer>{children}</StorefrontShellServer>;
}
