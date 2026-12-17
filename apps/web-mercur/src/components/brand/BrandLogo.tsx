import React from 'react';

export type BrandLogoVariant = 'full' | 'symbol' | 'wordmark';
export type BrandLogoTheme = 'auto' | 'light' | 'dark' | 'black' | 'white';
export type BrandLogoSize = 'xs' | 'sm' | 'md' | 'lg' | 'auth';

export interface BrandLogoProps {
  /** Artwork variant from CoVie Signature Flow Brand Kit v1.0 */
  variant?: BrandLogoVariant;
  /**
   * 'auto' switches between light/dark SVGs via CSS (zero hydration flash, supports system & toggle).
   * Explicit 'light' | 'dark' | 'black' | 'white' locks to a single approved vector asset.
   */
  theme?: BrandLogoTheme;
  /** Preset size aligned to Brand Guidelines v1.0 clearspace & aspect ratios */
  size?: BrandLogoSize;
  /** Optional explicit width in CSS px (height auto-calculated from exact SVG viewBox) */
  width?: number;
  /** Optional explicit height in CSS px (width auto-calculated from exact SVG viewBox) */
  height?: number;
  /**
   * Set true when wrapped in a <Link aria-label="..."> so assistive tech does not announce "CoVie" twice.
   * Defaults to false (renders alt="CoVie").
   */
  decorative?: boolean;
  /** Mark above-the-fold header logo eager */
  priority?: boolean;
  className?: string;
}

/** Exact viewBox aspect ratios from the approved Signature Flow SVGs */
const VIEWBOX_RATIO: Record<BrandLogoVariant, number> = {
  full: 414.25 / 107.0, // ~3.8715
  symbol: 114.75 / 101.5, // ~1.1305
  wordmark: 283.75 / 104.25, // ~2.7218
};

/** Default widths (for full/wordmark) or heights (for symbol) aligned to BRAND_GUIDELINES.md */
const PRESET_DIMENSIONS: Record<BrandLogoVariant, Record<BrandLogoSize, { w: number; h: number }>> = {
  full: {
    xs: { w: 116, h: 30 },
    sm: { w: 132, h: 34 },
    md: { w: 158, h: 41 },
    lg: { w: 178, h: 46 },
    auth: { w: 184, h: 48 },
  },
  symbol: {
    xs: { w: 28, h: 25 },
    sm: { w: 34, h: 30 },
    md: { w: 38, h: 34 },
    lg: { w: 46, h: 41 },
    auth: { w: 52, h: 46 },
  },
  wordmark: {
    xs: { w: 92, h: 34 },
    sm: { w: 108, h: 40 },
    md: { w: 126, h: 46 },
    lg: { w: 146, h: 54 },
    auth: { w: 156, h: 57 },
  },
};

function getAssetPath(variant: BrandLogoVariant, tone: 'light' | 'dark' | 'black' | 'white'): string {
  const prefix = variant === 'full' ? 'logo' : variant;
  return `/brand/covie/${prefix}-${tone}.svg`;
}

function resolveDimensions(
  variant: BrandLogoVariant,
  size: BrandLogoSize,
  width?: number,
  height?: number
): { w: number; h: number } {
  const ratio = VIEWBOX_RATIO[variant];
  if (width && height) return { w: width, h: height };
  if (width) return { w: width, h: Math.round((width / ratio) * 10) / 10 };
  if (height) return { w: Math.round(height * ratio * 10) / 10, h: height };
  return PRESET_DIMENSIONS[variant][size];
}

/**
 * Shared CoVie Signature Flow BrandLogo component.
 * Renders the approved Concept D vector SVGs directly from /brand/covie/ without CSS filters,
 * distortion, or font-based wordmark substitution.
 */
export function BrandLogo({
  variant = 'full',
  theme = 'auto',
  size = 'md',
  width,
  height,
  decorative = false,
  priority = false,
  className = '',
}: BrandLogoProps) {
  const { w, h } = resolveDimensions(variant, size, width, height);
  const altText = decorative ? '' : 'CoVie';
  const imgProps = {
    width: Math.round(w),
    height: Math.round(h),
    loading: priority ? ('eager' as const) : ('lazy' as const),
    decoding: priority ? ('sync' as const) : ('async' as const),
    draggable: false,
    style: { width: `${w}px`, height: `${h}px`, maxWidth: '100%' },
  };

  if (theme === 'auto') {
    return (
      <span
        data-testid={`brand-logo-${variant}`}
        data-brand-variant={variant}
        data-brand-theme="auto"
        className={`inline-flex shrink-0 items-center select-none ${className}`}
      >
        <img
          src={getAssetPath(variant, 'light')}
          alt={altText}
          aria-hidden={decorative || undefined}
          {...imgProps}
          className="covie-brand-light block shrink-0 object-contain"
        />
        <img
          src={getAssetPath(variant, 'dark')}
          alt={altText}
          aria-hidden={decorative || undefined}
          {...imgProps}
          className="covie-brand-dark block shrink-0 object-contain"
        />
      </span>
    );
  }

  return (
    <span
      data-testid={`brand-logo-${variant}`}
      data-brand-variant={variant}
      data-brand-theme={theme}
      className={`inline-flex shrink-0 items-center select-none ${className}`}
    >
      <img
        src={getAssetPath(variant, theme)}
        alt={altText}
        aria-hidden={decorative || undefined}
        {...imgProps}
        className="block shrink-0 object-contain"
      />
    </span>
  );
}
