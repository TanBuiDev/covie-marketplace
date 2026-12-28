/** Catalog screenshots/photos are evidence, not decorative backgrounds. */
export type CatalogMediaSurface = 'card' | 'popular' | 'favorite' | 'thumbnail' | 'gallery' | 'zoom' | 'seller-preview';

const editorialServicePhotos = new Set([
  '/studio/item-cleaning.jpg',
]);

/**
 * Unknown merchant media always fits in full. The already-authored
 * first-party cleaning-service illustration has a verified 4:3 source;
 * the portrait service fallback stays contained.
 * A service detail or thumbnail still shows every pixel, just like a product.
 */
export function catalogMediaFit(src: string, surface: CatalogMediaSurface, contentType?: string): 'contain' | 'cover' {
  return contentType === 'SERVICE' &&
    (surface === 'card' || surface === 'popular' || surface === 'favorite') &&
    editorialServicePhotos.has(src) ? 'cover' : 'contain';
}

export const CATALOG_CARD_IMAGE_SIZES = '(min-width: 1520px) 349px, (min-width: 1024px) 24vw, (min-width: 640px) 48vw, calc(100vw - 32px)';
export const CATALOG_UNAVAILABLE_IMAGE = '/studio/catalog-image-unavailable.svg';
