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

const uuid='[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}';
const exactPublicImage=new RegExp('^/api/v1/catalog/items/'+uuid+'/images/'+uuid+'$');
export const MAX_MEDIA_AUTO_RETRIES=2;
export const MAX_MEDIA_RETRIES=MAX_MEDIA_AUTO_RETRIES+1;
export const MEDIA_RETURN_COOLDOWN_MS=30000;

/** Never generate new remote URLs or retry unknown/static/private/missing assets. */
export function canRetryPublicCatalogImage(src:string, origin?:string){
  if(exactPublicImage.test(src))return true;
  if(!origin||!/^https?:\/\//i.test(src))return false;
  try {
    const url=new URL(src);
    return url.origin===origin&&!url.username&&!url.password&&!url.search&&!url.hash
      &&exactPublicImage.test(url.pathname);
  } catch {return false}
}

export function mediaRetryDelay(retries:number, random:()=>number=Math.random){
  const sample=Math.max(0,Math.min(1,random()));
  if(retries===0)return 2000+sample*2000;
  if(retries===1)return 12000+sample*6000;
  return 1000+sample*1500;
}

/** Browser-local pacing. Claim a retry ONLY when a visible attempt is about to
 * start; canceled/offscreen images never consume a future request slot. */
export function createMediaRetryPacer(gapMs=200){
  let nextStart=0;
  return {reserve(now:number){
    if(now<nextStart)return nextStart-now;
    nextStart=now+gapMs;return 0;
  }};
}
export const mediaRetryPacer=createMediaRetryPacer();
