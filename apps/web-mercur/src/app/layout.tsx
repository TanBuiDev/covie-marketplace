import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { Inter } from 'next/font/google';
import { Toaster } from 'sonner';
import './globals.css';
import {
  fetchCategoriesWithChildren,
  fetchLocationAreas,
  getCanonicalRootCategories,
} from '@/lib/covie-api';
import { COVIE_AREA_COOKIE, resolveAreaPreset } from '@/lib/covie-areas';
import { StorefrontProvider } from '@/components/enterprise/StorefrontContext';
import { EnterpriseHeader } from '@/components/enterprise/EnterpriseHeader';
import { EnterpriseFooter } from '@/components/enterprise/EnterpriseFooter';
import { CartDrawer } from '@/components/enterprise/CartDrawer';

const inter = Inter({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    template: '%s | CoVie — Chợ Việt quanh bạn',
    default: 'CoVie — Chợ Việt quanh bạn · Mua sắm, Dịch vụ & Thanh lý địa phương',
  },
  description:
    'Chợ Việt hiện đại kết nối sản phẩm tươi sạch, đồ thanh lý chọn lọc và dịch vụ tận nơi từ các cửa hàng đã xác minh quanh khu vực của bạn.',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [cookieStore, allCategories, locations] = await Promise.all([
    cookies(),
    fetchCategoriesWithChildren(),
    fetchLocationAreas(),
  ]);
  const canonicalCategories = getCanonicalRootCategories(allCategories);
  const initialArea = resolveAreaPreset(cookieStore.get(COVIE_AREA_COOKIE)?.value);

  return (
    <html lang="vi" className={inter.variable}>
      <body className="min-h-screen bg-white font-sans text-[#0F172A] antialiased">
        <StorefrontProvider initialAreaId={initialArea.id}>
          {/* Skip to main content link */}
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-[#047857] focus:px-4 focus:py-2 focus:text-[13px] focus:font-semibold focus:text-white focus:shadow-lg"
          >
            Bỏ qua điều hướng
          </a>

          <div id="covie-app-shell">
            <EnterpriseHeader categories={canonicalCategories} locations={locations} />
            <div className="min-h-[65vh]">{children}</div>
            <EnterpriseFooter />
          </div>

          {/* CartDrawer sits outside #covie-app-shell so inert cleanly shields background tree */}
          <CartDrawer />
          <Toaster position="bottom-right" richColors />
        </StorefrontProvider>
      </body>
    </html>
  );
}
