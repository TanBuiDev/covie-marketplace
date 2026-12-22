import type { MetadataRoute } from 'next';

export const dynamic = 'force-dynamic';

export default function robots(): MetadataRoute.Robots {
  const base = (process.env.COVIE_PUBLIC_URL || process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3001').replace(
    /\/$/,
    ''
  );

  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/admin', '/seller', '/account', '/me', '/orders', '/cart', '/checkout', '/api'],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
  };
}
