'use client';

import { useEffect, useRef } from 'react';
import './floating-hero.css';

const SUBJECTS = [
  {
    id: 'fruit-basket',
    small: 512,
    large: 1024,
    sizes: '(max-width: 600px) 55vw, 400px',
  },
  {
    id: 'teapot',
    small: 384,
    large: 768,
    sizes: '(max-width: 600px) 35vw, 250px',
  },
  {
    id: 'camera',
    small: 384,
    large: 768,
    sizes: '(max-width: 600px) 35vw, 250px',
  },
] as const;

/** Decorative 3-subject Hero visual. Mount inside the existing Hero right column. */
export function FloatingHeroVisual({ basePath = '/images/hero/v2' }: { basePath?: string }) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    let visible = false;
    const sync = () => {
      el.dataset.running = String(visible && !document.hidden);
    };
    const observer =
      typeof IntersectionObserver === 'undefined'
        ? null
        : new IntersectionObserver(
            ([entry]) => {
              visible = Boolean(entry?.isIntersecting);
              sync();
            },
            { threshold: 0.05 }
          );
    if (observer) {
      observer.observe(el);
    } else {
      visible = true;
      sync();
    }
    document.addEventListener('visibilitychange', sync);
    return () => {
      observer?.disconnect();
      document.removeEventListener('visibilitychange', sync);
      el.dataset.running = 'false';
    };
  }, []);

  return (
    <div
      className="cvh2"
      ref={root}
      data-testid="hero-floating-visual"
      data-running="false"
      aria-hidden="true"
    >
      <div className="cvh2__grid">
        {SUBJECTS.map(({ id, small, large, sizes }) => (
          <div key={id} data-testid={`hero-slot-${id}`} className={`cvh2__slot cvh2__slot--${id}`}>
            <div className="cvh2__shadow" />
            <div className="cvh2__float">
              <img
                alt=""
                width={large}
                height={large}
                draggable={false}
                decoding="async"
                loading="eager"
                src={`${basePath}/${id}-${large}.webp`}
                srcSet={`${basePath}/${id}-${small}.webp ${small}w, ${basePath}/${id}-${large}.webp ${large}w`}
                sizes={sizes}
                fetchPriority={id === 'fruit-basket' ? 'high' : 'auto'}
                data-testid={id === 'fruit-basket' ? 'hero-desktop-img' : `hero-img-${id}`}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
