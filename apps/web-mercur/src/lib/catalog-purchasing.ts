import type { CovieVariant, CovieVariantOffer } from './covie-api';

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

export function matchesCatalogId(first?: string | null, second?: string | null): boolean {
  return Boolean(first && second && first.toLowerCase() === second.toLowerCase());
}

export type ExplicitPdpLinkIssue =
  | { kind: 'location' }
  | { kind: 'variant'; requestedName?: string; suggestedName?: string; requiresChoice: boolean };

export function explicitPdpLinkIssue(
  variants: CovieVariant[],
  selected: CovieVariant | null,
  requestedVariantId?: string,
  requestedLocationId?: string,
  resolvedLocationId?: string,
  manuallySelected = false,
): ExplicitPdpLinkIssue | null {
  // A requested branch must never be replaced just because another has stock.
  if (requestedLocationId && !matchesCatalogId(requestedLocationId, resolvedLocationId)) return { kind: 'location' };
  if (!requestedVariantId || manuallySelected) return null;
  const requested = variants.find(v => matchesCatalogId(v.id, requestedVariantId));
  if (requested && isCatalogOfferBuyable(requested.offer)) return null;
  const suggested = selected && isCatalogOfferBuyable(selected.offer) ? selected : null;
  return { kind: 'variant', requestedName: requested?.name, suggestedName: suggested?.name, requiresChoice: Boolean(suggested) };
}