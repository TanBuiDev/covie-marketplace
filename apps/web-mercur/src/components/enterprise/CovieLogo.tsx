import React from 'react';

interface CovieLogoProps {
  size?: 'sm' | 'md';
  showTagline?: boolean;
}

/**
 * Official CoVie Market Pin lockup per CoVie Brand Foundation Spec v1.1
 * (Locked symbol: L1 Market Pin in Emerald 600 #059669 + proper-cased wordmark "CoVie").
 */
export function CovieLogo({ size = 'md', showTagline = false }: CovieLogoProps) {
  const iconDim = size === 'sm' ? 26 : 30;
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg
        width={iconDim}
        height={iconDim}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <path
          d="M24 2C12.7 2 3.5 10.9 3.5 22C3.5 34.45 16.1 43.35 24 47C31.9 43.35 44.5 34.45 44.5 22C44.5 10.9 35.3 2 24 2Z"
          fill="#059669"
        />
        <path
          d="M10 21.25C15.65 19.8 20.25 16.1 24 11C27.75 16.1 32.35 19.8 38 21.25L35.2 25.75C30.9 24.3 27.2 21.95 24 18.75C20.8 21.95 17.1 24.3 12.8 25.75L10 21.25Z"
          fill="#FFFFFF"
        />
        <path
          d="M15 26.5H33V34.5C33 35.163 32.7366 35.7989 32.2678 36.2678C31.7989 36.7366 31.163 37 30.5 37H17.5C16.837 37 16.2011 36.7366 15.7322 36.2678C15.2634 35.7989 15 35.163 15 34.5V26.5Z"
          fill="#FFFFFF"
        />
        <path d="M21 37V29H27V37H21Z" fill="#059669" />
      </svg>
      <span className="flex flex-col leading-none">
        <span
          className={`${
            size === 'sm' ? 'text-[19px]' : 'text-[22px]'
          } font-bold tracking-[-0.03em] text-[#0F172A]`}
        >
          CoVie
        </span>
        {showTagline && (
          <span className="mt-0.5 text-[11px] font-medium tracking-normal text-[#475569]">
            Chợ Việt quanh bạn
          </span>
        )}
      </span>
    </span>
  );
}
