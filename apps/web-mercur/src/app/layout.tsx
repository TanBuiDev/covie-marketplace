import type { Metadata } from 'next';
import { Be_Vietnam_Pro } from 'next/font/google';
import { Toaster } from 'sonner';
import './globals.css';
import {
  fetchCategoriesWithChildren,
  fetchLocationAreas,
  getCanonicalRootCategories,
} from '@/lib/covie-api';
import { StorefrontProvider } from '@/components/enterprise/StorefrontContext';
import { EnterpriseHeader } from '@/components/enterprise/EnterpriseHeader';
import { EnterpriseFooter } from '@/components/enterprise/EnterpriseFooter';
import { CartDrawer } from '@/components/enterprise/CartDrawer';

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    template: '%s | CoVie Marketplace',
    default: 'CoVie Marketplace — Mua bán & Dịch vụ khu dân cư tin cậy',
  },
  description:
    'Sàn thương mại khu dân cư kết nối trực tiếp sản phẩm tươi sạch, đồ thanh lý chọn lọc và dịch vụ tận nơi từ cửa hàng đã xác minh.',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [allCategories, locations] = await Promise.all([
    fetchCategoriesWithChildren(),
    fetchLocationAreas(),
  ]);
  const canonicalCategories = getCanonicalRootCategories(allCategories);

  return (
    <html lang="vi" className={beVietnamPro.variable}>
      <body className="min-h-screen bg-white font-sans text-[#191A20] antialiased">
        <StorefrontProvider>
          {/* Skip to main content link matching Mercur accessibility */}
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-[#111827] focus:px-4 focus:py-2 focus:text-[13px] focus:font-semibold focus:text-white focus:shadow-lg"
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
