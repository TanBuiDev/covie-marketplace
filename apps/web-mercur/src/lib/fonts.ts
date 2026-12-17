import { Fraunces, Plus_Jakarta_Sans } from 'next/font/google';

/**
 * CoVie Typography System V1 (approved companion to Concept D — Signature Flow):
 * - Plus Jakarta Sans (variable, normal): all functional UI across Public, Buyer, Seller, Admin & Auth.
 * - Fraunces (variable, normal): expressive editorial serif strictly for Hero, Banner & Campaign headings.
 * Acquired at build time and served same-origin by Next.js (zero client-side Google Fonts CDN requests).
 */
export const covieSans = Plus_Jakarta_Sans({
  subsets: ['latin', 'latin-ext', 'vietnamese'],
  variable: '--font-covie-sans-loaded',
  display: 'swap',
  style: 'normal',
  weight: 'variable',
});

export const covieDisplay = Fraunces({
  subsets: ['latin', 'latin-ext', 'vietnamese'],
  variable: '--font-covie-display-loaded',
  display: 'swap',
  style: 'normal',
  weight: 'variable',
  preload: false,
});

export const covieFontVariables = `${covieSans.variable} ${covieDisplay.variable}`;
