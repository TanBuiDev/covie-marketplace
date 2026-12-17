'use client';

import React, { useEffect, useRef, useState } from 'react';

const EMPTY_PIXEL =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

export function FloatingHeroShowcase() {
  const stageRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(true);
  const [tabVisible, setTabVisible] = useState(true);

  useEffect(() => {
    const syncVisibility = () => setTabVisible(!document.hidden);
    syncVisibility();
    document.addEventListener('visibilitychange', syncVisibility);
    return () => document.removeEventListener('visibilitychange', syncVisibility);
  }, []);

  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setInView(entry.isIntersecting);
      },
      { threshold: 0.05 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const isPaused = !inView || !tabVisible;

  return (
    <div
      ref={stageRef}
      data-testid="hero-floating-showcase"
      data-paused={isPaused ? 'true' : 'false'}
      aria-hidden="true"
      className="covie-float-stage relative mx-auto h-[378px] w-full max-w-[660px] select-none xl:h-[404px]"
    >
      {/* Subject 4 (Accent): Crisp Red-Gold Apple — nested closer to the harvest basket for tight constellation */}
      <div className="pointer-events-none absolute left-[3%] top-[21%] z-30 w-[12.2%]">
        <div className="covie-float-item covie-float-apple">
          <picture className="block w-full">
            <source
              media="(min-width: 1024px)"
              srcSet="/studio/floating/hero-float-apple.webp"
              type="image/webp"
            />
            <img
              src={EMPTY_PIXEL}
              alt=""
              width={384}
              height={361}
              decoding="async"
              className="block h-auto w-full object-contain"
            />
          </picture>
        </div>
        <div className="covie-float-shadow covie-float-shadow-apple mx-auto mt-3.5 h-3 w-[64%]" />
      </div>

      {/* Subject 2 (Secondary): Warm Cream Porcelain Teapot — upper-right with open air above camera */}
      <div className="pointer-events-none absolute right-[2%] top-[5%] z-10 w-[34%]">
        <div className="covie-float-item covie-float-teapot">
          <picture className="block w-full">
            <source
              media="(min-width: 1024px)"
              srcSet="/studio/floating/hero-float-teapot.webp"
              type="image/webp"
            />
            <img
              src={EMPTY_PIXEL}
              alt=""
              width={512}
              height={345}
              decoding="async"
              className="block h-auto w-full object-contain"
            />
          </picture>
        </div>
        <div className="covie-float-shadow covie-float-shadow-teapot mx-auto mt-3 h-4 w-[62%]" />
      </div>

      {/* Subject 1 (Primary Anchor / LCP Candidate): Wicker Fruit Basket — center-left-bottom */}
      <div className="pointer-events-none absolute bottom-[7%] left-[6%] z-20 w-[57%]">
        <div className="covie-float-item covie-float-basket">
          <picture className="block w-full">
            <source
              media="(min-width: 1024px)"
              srcSet="/studio/floating/hero-float-basket.webp"
              type="image/webp"
            />
            <img
              src={EMPTY_PIXEL}
              alt=""
              width={768}
              height={544}
              decoding="async"
              fetchPriority="high"
              data-testid="hero-desktop-img"
              className="block h-auto w-full object-contain"
            />
          </picture>
        </div>
        <div className="covie-float-shadow covie-float-shadow-basket mx-auto -mt-1 h-7 w-[80%]" />
      </div>

      {/* Subject 3 (Secondary): Vintage Brass-Top Camera — clean lower-right balance */}
      <div className="pointer-events-none absolute bottom-[4%] right-[3%] z-30 w-[28.5%]">
        <div className="covie-float-item covie-float-camera">
          <picture className="block w-full">
            <source
              media="(min-width: 1024px)"
              srcSet="/studio/floating/hero-float-camera.webp"
              type="image/webp"
            />
            <img
              src={EMPTY_PIXEL}
              alt=""
              width={512}
              height={457}
              decoding="async"
              className="block h-auto w-full object-contain"
            />
          </picture>
        </div>
        <div className="covie-float-shadow covie-float-shadow-camera mx-auto -mt-0.5 h-5 w-[72%]" />
      </div>
    </div>
  );
}
