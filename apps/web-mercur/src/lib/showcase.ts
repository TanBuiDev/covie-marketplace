import type { CovieCatalogItem } from './covie-api';

export const themes = {
  jade: ['Ngọc bích', '#075c47', '#e3f4e9'],
  indigo: ['Xanh biển', '#243e78', '#e8efff'],
  clay: ['Đất nung', '#953d24', '#ffebdb'],
  plum: ['Mận chín', '#713458', '#fce7f1']
} as const;
export type Design = {
  theme: keyof typeof themes;
  featured: string[];
  collections: { title: string; items: string[] }[];
};
export type Shift = {
  location: string;
  weekday: number;
  opens?: string;
  closes?: string;
  todayOverride: boolean;
};
export type Showcase = {
  design: Design;
  items: CovieCatalogItem[];
  hours: Shift[];
  replies: { conversations: number; replied: number; averageMinutes?: number };
};
export const brand = (merchant: string, image?: string, seller = false) =>
  image
    ? '/api/v1/' + (seller ? '' : 'catalog/') + 'merchants/' + merchant + '/branding/' + image
    : undefined;
