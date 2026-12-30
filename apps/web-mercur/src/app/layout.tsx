import { PwaRuntime } from '@/components/pwa/runtime'
import type { Metadata,Viewport } from 'next';
import { NotificationHost } from '@/components/enterprise/NotificationHost';
import './globals.css';
import './covie-colors.css';
import './notifications.css';
import { covieFontVariables } from '@/lib/fonts';

/**
 * Route-aware pre-hydration theme script (AD-04 + Phase 02 Seller Core):
 * - `/admin` & `/admin/**`: reads ONLY `covie_admin_theme` -> `data-orbyn-admin-theme`
 * - `/seller` & `/seller/**` (NOT public `/sellers/**`): reads ONLY `covie_seller_theme` -> `data-mercur-seller-theme`
 * - All Storefront/Buyer/Auth routes: reads ONLY `covie_theme` -> `data-theme`
 */
const THEME_INIT_SCRIPT = `(function(){try{var p=window.location.pathname||'';var isAdmin=p==='/admin'||p.indexOf('/admin/')===0;var isSeller=p==='/seller'||p.indexOf('/seller/')===0;var r=document.documentElement;if(isAdmin){delete r.dataset.mercurSellerTheme;var as=localStorage.getItem('covie_admin_theme');var ad=as==='dark';r.dataset.orbynAdminTheme=ad?'dark':'light';if(ad){r.classList.add('dark');r.style.colorScheme='dark';}else{r.classList.remove('dark');r.style.colorScheme='light';}}else if(isSeller){delete r.dataset.orbynAdminTheme;var ss=localStorage.getItem('covie_seller_theme');var sd=ss==='dark';r.dataset.mercurSellerTheme=sd?'dark':'light';if(sd){r.classList.add('dark');r.style.colorScheme='dark';}else{r.classList.remove('dark');r.style.colorScheme='light';}}else{delete r.dataset.orbynAdminTheme;delete r.dataset.mercurSellerTheme;var s=localStorage.getItem('covie_theme');var d=s==='dark'||(!s&&window.matchMedia('(prefers-color-scheme: dark)').matches);if(d){r.classList.add('dark');r.dataset.theme='dark';r.style.colorScheme='dark';}else{r.classList.remove('dark');r.dataset.theme='light';r.style.colorScheme='light';}}}catch(e){}})();`;

export const viewport:Viewport={width:'device-width',initialScale:1,themeColor:'#047857',interactiveWidget:'resizes-content'}
export const metadata: Metadata = {
  manifest:'/manifest.webmanifest',
  appleWebApp:{capable:true,title:'CoVie',statusBarStyle:'default'},
  title: {
    template: '%s | CoVie — Chợ Việt quanh bạn',
    default: 'CoVie — Chợ Việt quanh bạn · Mua sắm, Dịch vụ & Thanh lý địa phương',
  },
  icons: {
    icon: [
      { url: '/brand/covie/favicon.ico', sizes: 'any' },
      { url: '/brand/covie/icon-192.png', type: 'image/png', sizes: '192x192' },
      { url: '/brand/covie/icon-512.png', type: 'image/png', sizes: '512x512' },
    ],
    shortcut: '/brand/covie/favicon.ico',
    apple: [{ url: '/brand/covie/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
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
        <PwaRuntime/>
        {children}
        <NotificationHost />
      </body>
    </html>
  );
}
