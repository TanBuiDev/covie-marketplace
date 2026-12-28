'use client';

import { useCallback, useState, type ImgHTMLAttributes } from 'react';
import { homeCardImageProps } from '@/lib/home-card-images';
import { catalogMediaFit, CATALOG_CARD_IMAGE_SIZES, CATALOG_UNAVAILABLE_IMAGE, type CatalogMediaSurface } from '@/lib/catalog-media-policy';

interface CatalogMediaImageProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'src' | 'srcSet' | 'sizes' | 'alt' | 'loading' | 'decoding' | 'onError'> {
  src: string;
  alt: string;
  surface: CatalogMediaSurface;
  contentType?: string;
  sizes?: string;
  loading?: 'lazy' | 'eager';
}

/**
 * Same original uploaded URL on every surface; the responsive helper only
 * substitutes existing, locally authored studio derivatives. Frame size is
 * owned by the caller so grids, thumbnails, gallery and zoom are unchanged.
 */
export function CatalogMediaImage({
  src, alt, surface, contentType, sizes, loading, className, ...attributes
}: CatalogMediaImageProps) {
  const [failed, setFailed] = useState<string | null>(null);
  const unavailable = !src || failed === src;
  const mediaSrc = unavailable ? CATALOG_UNAVAILABLE_IMAGE : src;
  const fit = unavailable ? 'contain' : catalogMediaFit(src, surface, contentType);
  const responsiveSizes = sizes || (surface === 'card' || surface === 'favorite' ? CATALOG_CARD_IMAGE_SIZES : undefined);
  // Detail and zoom always show the original, never a lower-resolution thumbnail.
  const source = surface === 'gallery' || surface === 'zoom' || surface === 'seller-preview'
    ? { src: mediaSrc }
    : homeCardImageProps(mediaSrc, responsiveSizes);
  const eager = surface === 'gallery' || surface === 'zoom';
  // An eager SSR image can already have failed before React attaches onError.
  // Check only the native decode status when its DOM ref first attaches.
  const checkDecode = useCallback((element: HTMLImageElement | null) => {
    if (!unavailable && element?.complete && element.naturalWidth === 0) setFailed(src);
  }, [src, unavailable]);
  return (
    <img
      ref={checkDecode}
      {...attributes}
      {...source}
      alt={unavailable && alt ? `Không tải được ảnh: ${alt}` : alt}
      loading={loading || (eager ? 'eager' : 'lazy')}
      decoding="async"
      data-catalog-media={surface}
      data-media-fit={fit}
      data-media-unavailable={unavailable ? 'true' : undefined}
      className={['covie-catalog-media-image', className].filter(Boolean).join(' ')}
      onError={() => { if (!unavailable) setFailed(src); }}
    />
  );
}
