'use client';

import { useCallback, useEffect, useRef, useState, type ImgHTMLAttributes } from 'react';
import { homeCardImageProps } from '@/lib/home-card-images';
import { catalogIllustrationForImage } from '@/lib/catalog-illustration-provenance';
import { useCatalogImageOrigin } from '@/lib/use-catalog-image-origin';
import {
  catalogMediaFit, CATALOG_CARD_IMAGE_SIZES, CATALOG_UNAVAILABLE_IMAGE, type CatalogMediaSurface,
  canRetryPublicCatalogImage, mediaRetryDelay, mediaRetryPacer,
  MAX_MEDIA_AUTO_RETRIES, MAX_MEDIA_RETRIES, MEDIA_RETURN_COOLDOWN_MS,
} from '@/lib/catalog-media-policy';

interface CatalogMediaImageProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'src' | 'srcSet' | 'sizes' | 'alt' | 'loading' | 'decoding' | 'onError'> {
  src: string;
  alt: string;
  surface: CatalogMediaSurface;
  /** The actual media UUID from the API, when the caller has it. */
  mediaId?: string;
  contentType?: string;
  sizes?: string;
  loading?: 'lazy' | 'eager';
}

type ImageAttempt = { retries: number; failed: boolean; failedAt: number; loaded: boolean };
const initialAttempt: ImageAttempt = { retries: 0, failed: false, failedAt: 0, loaded: false };

function inViewport(element: HTMLImageElement) {
  const rect=element.getBoundingClientRect();
  return element.isConnected&&rect.width>0&&rect.height>0&&rect.right>0&&rect.bottom>0
    &&rect.left<window.innerWidth&&rect.top<window.innerHeight;
}

/** New media identity must reset all retry state even if a gallery goes A→B→A. */
export function CatalogMediaImage(props: CatalogMediaImageProps) {
  return <CatalogMediaImageInner key={props.src} {...props}/>;
}

/**
 * Preserve the exact original source. A transient image failure is not proof
 * that the public media object is missing. Only the known public item/media
 * proxy is eligible for bounded, visible-only, same-URL recovery.
 */
function CatalogMediaImageInner({
  src, alt, surface, mediaId, contentType, sizes, loading, className, onLoad, ...attributes
}: CatalogMediaImageProps) {
  const [attempt, setAttempt] = useState<ImageAttempt>(initialAttempt);
  const imageRef = useRef<HTMLImageElement|null>(null);
  const unavailable = !src || src === CATALOG_UNAVAILABLE_IMAGE || attempt.failed;
  const mediaSrc = unavailable ? CATALOG_UNAVAILABLE_IMAGE : src;
  const fit = unavailable ? 'contain' : catalogMediaFit(src, surface, contentType);
  const origin = useCatalogImageOrigin();
  const retryable = canRetryPublicCatalogImage(src, origin);
  const illustration = !unavailable && catalogIllustrationForImage(src, origin, mediaId);
  const compact = Boolean(illustration) && surface === 'thumbnail';
  const responsiveSizes = sizes || (surface === 'card' || surface === 'favorite' ? CATALOG_CARD_IMAGE_SIZES : undefined);
  const source = surface === 'gallery' || surface === 'zoom' || surface === 'seller-preview'
    ? { src: mediaSrc }
    : homeCardImageProps(mediaSrc, responsiveSizes);
  const eager = surface === 'gallery' || surface === 'zoom';
  const {retries,failed,failedAt}=attempt;

  const reportFailure = useCallback((element: HTMLImageElement) => {
    if(unavailable || imageRef.current !== element) return;
    const now=Date.now();
    setAttempt(current=>current.retries===retries&&!current.failed
      ? {...current,failed:true,failedAt:now,loaded:false}
      : current);
  },[unavailable,retries]);

  // A request may have failed before React attached onError during hydration.
  // A deferred lazy request with no selected currentSrc is NOT a failed image.
  const checkDecode = useCallback((element: HTMLImageElement|null) => {
    imageRef.current=element;
    if(!element||unavailable)return;
    queueMicrotask(()=>{
      if(imageRef.current===element&&element.isConnected&&element.currentSrc&&element.complete&&element.naturalWidth===0)
        reportFailure(element);
    });
  },[unavailable,reportFailure]);

  useEffect(()=>{
    if(!retryable||!failed||retries>=MAX_MEDIA_RETRIES)return;
    const element=imageRef.current;
    if(!element)return;
    const automatic=retries<MAX_MEDIA_AUTO_RETRIES;
    let armed=automatic;
    let eligibleAt=automatic?failedAt+mediaRetryDelay(retries):Infinity;
    let timer:ReturnType<typeof setTimeout>|undefined;
    let intersecting=typeof IntersectionObserver==='undefined'&&inViewport(element);
    let disposed=false;

    const canAttempt=()=>!disposed&&imageRef.current===element&&intersecting&&inViewport(element)
      &&document.visibilityState!=='hidden'&&navigator.onLine!==false;
    const cancel=()=>{if(timer!==undefined){clearTimeout(timer);timer=undefined}};
    const schedule=()=>{
      if(!armed||!canAttempt()||timer!==undefined)return;
      timer=setTimeout(tryRetry,Math.max(0,eligibleAt-Date.now()));
    };
    function tryRetry(){
      timer=undefined;
      if(!armed||!canAttempt())return;
      // Spread actual retry starts across all failed images in this tab.
      const wait=mediaRetryPacer.reserve(performance.now());
      if(wait>0){timer=setTimeout(tryRetry,wait+15);return}
      armed=false;
      setAttempt(current=>current.failed&&current.retries===retries
        ? {...current,retries:retries+1,failed:false,loaded:false}
        : current);
    }
    function updateVisibility(value:boolean){
      intersecting=value;
      if(!intersecting)cancel();else schedule();
    }
    function checkViewport(){updateVisibility(inViewport(element!))}
    function onReturn(){
      // A just-focused tab may not have its fresh IntersectionObserver entry yet.
      // Arm recovery from the viewport position, but reserve a request only after
      // the observer confirms visibility in canAttempt().
      if(!automatic&&!armed&&Date.now()-failedAt>=MEDIA_RETURN_COOLDOWN_MS
        &&document.visibilityState!=='hidden'&&navigator.onLine!==false&&imageRef.current===element&&inViewport(element!)){
        // At most one extra recovery, only when a later tab focus/online event
        // occurs after the cooldown and the failed image is already visible.
        armed=true;eligibleAt=Date.now()+mediaRetryDelay(retries);
      }
      if(!canAttempt()){cancel();return}
      schedule();
    }
    function onVisibility(){if(document.visibilityState==='hidden')cancel();else onReturn()}
    const observer=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>{
      const entry=entries.find(e=>e.target===element);
      if(entry)updateVisibility(entry.isIntersecting&&entry.intersectionRatio>0);
    });
    if(observer)observer.observe(element);
    else {
      window.addEventListener('scroll',checkViewport,{capture:true,passive:true});
      window.addEventListener('resize',checkViewport);
    }
    window.addEventListener('focus',onReturn);
    window.addEventListener('online',onReturn);
    window.addEventListener('offline',cancel);
    document.addEventListener('visibilitychange',onVisibility);
    schedule();
    return ()=>{
      disposed=true;cancel();observer?.disconnect();
      window.removeEventListener('scroll',checkViewport,true);
      window.removeEventListener('resize',checkViewport);
      window.removeEventListener('focus',onReturn);
      window.removeEventListener('online',onReturn);
      window.removeEventListener('offline',cancel);
      document.removeEventListener('visibilitychange',onVisibility);
    };
  },[retryable,failed,retries,failedAt]);

  const retryState=failed?(retryable&&retries<MAX_MEDIA_AUTO_RETRIES?'waiting':'exhausted')
    :retries>0?(attempt.loaded?'recovered':'retrying'):undefined;
  const picture = (
    <img
      key={unavailable ? 'placeholder' : 'source-'+retries}
      ref={checkDecode}
      {...attributes}
      {...source}
      alt={unavailable && alt ? (retryState==='waiting'?`Ảnh đang được tải lại: ${alt}`:`Không tải được ảnh: ${alt}`) : illustration ? (alt ? `Ảnh minh họa: ${alt}` : 'Ảnh minh họa') : alt}
      loading={loading || (eager ? 'eager' : 'lazy')}
      decoding="async"
      data-catalog-media={surface}
      data-media-fit={fit}
      data-media-unavailable={unavailable ? 'true' : undefined}
      data-media-illustration={illustration ? 'true' : undefined}
      data-media-retry-state={retryState}
      data-media-retry-count={retryState?retries:undefined}
      className={['covie-catalog-media-image', compact ? 'h-full w-full' : className].filter(Boolean).join(' ')}
      onError={event=>reportFailure(event.currentTarget)}
      onLoad={event=>{
        if(!unavailable&&retries>0&&imageRef.current===event.currentTarget)
          setAttempt(current=>current.retries===retries&&!current.failed&&!current.loaded?{...current,loaded:true}:current);
        onLoad?.(event);
      }}
    />
  );
  if (!illustration) return picture;
  const label = <span className="covie-catalog-illustration-label">Ảnh minh họa</span>;
  return compact
    ? <span className={['covie-catalog-illustration-thumb', className].filter(Boolean).join(' ')}>{picture}{label}</span>
    : <>{picture}{label}</>;
}
