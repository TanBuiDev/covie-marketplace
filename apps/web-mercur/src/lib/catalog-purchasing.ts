import type { CovieVariantOffer } from './covie-api';

// Tracked offers always supply a quantity; null is the API's untracked mode.
// The 99 limit is a per-selection UI guard, not reported inventory.
export const MAX_UNTRACKED_SELECTION = 99;

export function isCatalogOfferBuyable(offer?: CovieVariantOffer | null): boolean {
  return Boolean(offer?.locationVariantId && offer.available &&
    Number.isFinite(offer.price?.amount) && offer.price.amount >= 0 &&
    (offer.stockQuantity == null || (Number.isSafeInteger(offer.stockQuantity) && offer.stockQuantity > 0)));
}

export function catalogQuantityLimit(offer?: CovieVariantOffer | null): number {
  return isCatalogOfferBuyable(offer) ? (offer?.stockQuantity ?? MAX_UNTRACKED_SELECTION) : 0;
}

export function clampCatalogQuantity(quantity: number, max: number): number {
  return max < 1 ? 0 : Math.max(1, Math.min(quantity, max));
}
