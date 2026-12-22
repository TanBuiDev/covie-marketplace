import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    start_url: '/',
    scope: '/',
    lang: 'vi',
    name: 'CoVie – Chợ Việt quanh bạn',
    short_name: 'CoVie',
    description: 'Mua sắm, đặt dịch vụ và trò chuyện với cửa hàng quanh bạn.',
    display: 'standalone',
    theme_color: '#047857',
    background_color: '#FAF8F4',
    icons: [
      { src: '/brand/covie/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/brand/covie/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/brand/covie/icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
    ],
    shortcuts: [
      { name: 'Thông báo', url: '/me/notifications' },
      { name: 'Đơn hàng', url: '/orders' },
      { name: 'Tin nhắn', url: '/messages' }
    ]
  };
}
