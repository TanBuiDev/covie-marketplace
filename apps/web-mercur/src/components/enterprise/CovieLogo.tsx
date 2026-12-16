import React from 'react';
import { BrandLogo, BrandLogoSize, BrandLogoTheme, BrandLogoVariant } from '@/components/brand/BrandLogo';

interface CovieLogoProps {
  variant?: BrandLogoVariant;
  theme?: BrandLogoTheme;
  size?: BrandLogoSize;
  decorative?: boolean;
  priority?: boolean;
  showTagline?: boolean;
  className?: string;
}

/**
 * Compatibility wrapper delegating all CoVie brand lockups to the official
 * Concept D — Signature Flow BrandLogo component (zero legacy inline SVG).
 */
export function CovieLogo({
  variant = 'full',
  theme = 'auto',
  size = 'md',
  decorative = false,
  priority = false,
  showTagline = false,
  className = '',
}: CovieLogoProps) {
  return (
    <span className={`inline-flex flex-col items-start ${className}`}>
      <BrandLogo
        variant={variant}
        theme={theme}
        size={size}
        decorative={decorative}
        priority={priority}
      />
      {showTagline && (
        <span className="mt-1 text-[11px] font-medium tracking-normal text-[#475569] dark:text-[#94A3B8]">
          Chợ Việt quanh bạn
        </span>
      )}
    </span>
  );
}
