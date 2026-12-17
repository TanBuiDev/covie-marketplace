import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { Toaster } from 'sonner';
import './globals.css';
import './covie-colors.css';
import { covieFontVariables } from '@/lib/fonts';
import {
  fetchCategoriesWithChildren,
  fetchLocationAreas,
  fetchPublicStorefrontCms,
  getCanonicalRootCategories,
} from '@/lib/covie-api';
import { COVIE_AREA_COOKIE, resolveAreaPreset } from '@/lib/covie-areas';
import { StorefrontProvider } from '@/components/enterprise/StorefrontContext';
import { AppChromeGate } from '@/components/enterprise/AppChromeGate';

const THEME_INIT_SCRIPT = `(function(){try{var k='covie_theme';var s=localStorage.getItem(k);var d=s==='dark'||(!s&&window.matchMedia('(prefers-color-scheme: dark)').matches);var r=document.documentElement;if(d){r.classList.add('dark');r.dataset.theme='dark';r.style.colorScheme='dark';}else{r.classList.remove('dark');r.dataset.theme='light';r.style.colorScheme='light';}}catch(e){}})();`;

const DEFAULT_SITE_TITLE =
  'CoVie — Chợ Việt quanh bạn · Mua sắm, Dịch vụ & Thanh lý địa phương';
const DEFAULT_META_DESCRIPTION =
  'Chợ Việt hiện đại kết nối sản phẩm tươi sạch, đồ thanh lý chọn lọc và dịch vụ tận nơi từ các cửa hàng đã xác minh quanh khu vực của bạn.';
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
  const fallbackBase = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3001';
  const siteTitle = seo?.siteTitle?.trim() || DEFAULT_SITE_TITLE;
  const metaDescription = seo?.metaDescription?.trim() || DEFAULT_META_DESCRIPTION;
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
    ...(canonicalUrl ? { alternates: { canonical: canonicalUrl } } : {}),
    icons: {
      icon: [
        { url: '/brand/covie/favicon.ico', sizes: 'any' },
        { url: '/brand/covie/icon-192.png', type: 'image/png', sizes: '192x192' },
        { url: '/brand/covie/icon-512.png', type: 'image/png', sizes: '512x512' },
      ],
      shortcut: '/brand/covie/favicon.ico',
      apple: [{ url: '/brand/covie/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
    },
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

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [cookieStore, allCategories, locations] = await Promise.all([
    cookies(),
    fetchCategoriesWithChildren(),
    fetchLocationAreas(),
  ]);
  const canonicalCategories = getCanonicalRootCategories(allCategories);
  const initialArea = resolveAreaPreset(cookieStore.get(COVIE_AREA_COOKIE)?.value);

  return (
    <html
      lang="vi"
      className={covieFontVariables}
      data-covie-typography=""
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-[#FAF8F4] font-sans text-[#252824] antialiased">
        <StorefrontProvider initialAreaId={initialArea.id}>
          <AppChromeGate categories={canonicalCategories} locations={locations}>
            {children}
          </AppChromeGate>
          <Toaster position="bottom-right" richColors />
        </StorefrontProvider>
      </body>
    </html>
  );
}
