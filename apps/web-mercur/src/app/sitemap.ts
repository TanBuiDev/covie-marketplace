import type { MetadataRoute } from 'next';
import { fetchCategoriesWithChildren } from '@/lib/covie-server-api';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = (process.env.COVIE_PUBLIC_URL || process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3001').replace(
    /\/$/,
    ''
  );
  const now = new Date();
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${base}/`, lastModified: now, changeFrequency: 'daily', priority: 1 },
    { url: `${base}/categories`, lastModified: now, changeFrequency: 'daily', priority: 0.9 },
    { url: `${base}/partner`, lastModified: now, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${base}/policies/returns`, lastModified: now, changeFrequency: 'weekly', priority: 0.6 },
    { url: `${base}/policies/terms`, lastModified: now, changeFrequency: 'monthly', priority: 0.4 },
    { url: `${base}/policies/privacy`, lastModified: now, changeFrequency: 'monthly', priority: 0.4 },
    { url: `${base}/policies/verification`, lastModified: now, changeFrequency: 'monthly', priority: 0.5 },
  ];

  try {
    const categories = await fetchCategoriesWithChildren();
    const catRoutes: MetadataRoute.Sitemap = [];
    for (const c of categories) {
      if (c.slug) {
        catRoutes.push({
          url: `${base}/categories/${encodeURIComponent(c.slug)}`,
          lastModified: now,
          changeFrequency: 'daily',
          priority: 0.8,
        });
      }
      for (const child of c.children || []) {
        if (child.slug) {
          catRoutes.push({
            url: `${base}/categories/${encodeURIComponent(child.slug)}`,
            lastModified: now,
            changeFrequency: 'daily',
            priority: 0.7,
          });
        }
      }
    }
    return [...staticRoutes, ...catRoutes];
  } catch {
    return staticRoutes;
  }
}
