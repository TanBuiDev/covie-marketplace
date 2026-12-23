'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Apple, ChevronLeft, ChevronRight, PawPrint, ShoppingBag } from 'lucide-react';
import { homeCardImageProps } from '@/lib/home-card-images';
import { CovieCategory, resolveCategoryVisual } from '@/lib/covie-api';

interface CategoryCarouselProps {
  title: string;
  categories: CovieCategory[];
}

export function CategoryCarousel({ title, categories }: CategoryCarouselProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    setCanScrollLeft(el.scrollLeft > 2);
    setCanScrollRight(maxScroll - el.scrollLeft > 2);
  }, []);

  useEffect(() => {
    updateScrollState();
    const el = scrollRef.current;
    if (!el) return;
    const onScroll = () => updateScrollState();
    el.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', updateScrollState);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => updateScrollState());
      ro.observe(el);
    }

    return () => {
      el.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', updateScrollState);
      ro?.disconnect();
    };
  }, [categories.length, updateScrollState]);

  const scrollByAmount = (delta: number) => {
    const el = scrollRef.current;
    if (!el) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollBy({ left: delta, behavior: prefersReduced ? 'auto' : 'smooth' });
  };

  if (!categories.length) return null;

  const showControls = canScrollLeft || canScrollRight;

  return (
    <section className="mercur-container py-10 lg:py-14">
      <div className="mb-6 flex items-center justify-between gap-4">
        <h2 className="covie-type-section text-[#252824]">
          {title}
        </h2>
        {showControls && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!canScrollLeft}
              onClick={() => scrollByAmount(-420)}
              aria-label="Cuộn danh mục sang trái"
              data-testid="cat-rail-prev"
              className="flex h-11 w-11 items-center justify-center rounded-full border border-[#797F75]/60 bg-white text-[#252824] transition-colors duration-150 hover:border-[#252824] hover:bg-[#F1EEE8] disabled:cursor-not-allowed disabled:border-dashed disabled:border-[#DEDAD1] disabled:bg-[#EBE9E3] disabled:text-[#62685F] disabled:hover:bg-[#EBE9E3]"
            >
              <ChevronLeft className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={!canScrollRight}
              onClick={() => scrollByAmount(420)}
              aria-label="Cuộn danh mục sang phải"
              data-testid="cat-rail-next"
              className="flex h-11 w-11 items-center justify-center rounded-full border border-[#797F75]/60 bg-white text-[#252824] transition-colors duration-150 hover:border-[#252824] hover:bg-[#F1EEE8] disabled:cursor-not-allowed disabled:border-dashed disabled:border-[#DEDAD1] disabled:bg-[#EBE9E3] disabled:text-[#62685F] disabled:hover:bg-[#EBE9E3]"
            >
              <ChevronRight className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      <div
        ref={scrollRef}
        className="flex snap-x snap-proximity gap-5 overflow-x-auto pb-2 no-scrollbar"
      >
        {categories.map((cat) => {
          const visual = resolveCategoryVisual(cat.slug, cat.catalogType);
          const Icon =
            visual.type === 'icon' && visual.iconKey === 'pet'
              ? PawPrint
              : visual.type === 'icon' && visual.iconKey === 'fruit'
              ? Apple
              : ShoppingBag;

          return (
            <Link
              key={cat.id}
              href={`/categories/${cat.slug}`}
              className="group flex w-[186px] shrink-0 snap-start flex-col sm:w-[216px]"
            >
              {visual.type === 'photo' ? (
                <div className="mb-2.5 aspect-[4/3] w-full overflow-hidden rounded-2xl border border-[#DEDAD1]/80 bg-[#F1EEE8]">
                  <img
                    {...homeCardImageProps(visual.src, '(min-width: 640px) 216px, 186px')}
                    alt=""
                    aria-hidden="true"
                    className="h-full w-full object-cover transition-transform duration-200 ease-out group-hover:scale-[1.03]"
                  />
                </div>
              ) : (
                <div className="mb-2.5 flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 rounded-2xl border border-[#DEDAD1]/80 bg-[#F1EEE8] transition-colors duration-150 group-hover:bg-[#E6F3EB]">
                  <div className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#047857] shadow-xs">
                    <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                  </div>
                </div>
              )}
              <span className="line-clamp-2 text-[15px] leading-[21px] font-semibold text-[#252824] transition-colors duration-150 group-hover:text-[#047857]">
                {cat.name}
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
