import type { CovieItemPromotion, CovieMoney } from './covie-api';

export function validatePromotion(quote: CovieItemPromotion | null | undefined, base?: CovieMoney | null) {
  if (!quote || !base) return null;
  const original = quote.originalPrice;
  const discounted = quote.promotionalPrice;
  if (base.currency !== 'VND' || original?.currency !== 'VND' || discounted?.currency !== 'VND') return null;
  if (!Number.isSafeInteger(base.amount) || !Number.isSafeInteger(original.amount) ||
      !Number.isSafeInteger(discounted.amount) || original.amount !== base.amount ||
      discounted.amount <= 0 || discounted.amount >= original.amount) return null;
  const start = Date.parse(quote.startsAt);
  const end = Date.parse(quote.endsAt);
  const evaluated = Date.parse(quote.evaluatedAt);
  if (![start, end, evaluated].every(Number.isFinite) || evaluated < start || evaluated >= end) return null;
  const saving = original.amount - discounted.amount;
  const percent = Math.floor(saving * 100 / original.amount);
  return { original: original.amount, discounted: discounted.amount, saving, percent, start, end, evaluated };
}

export function catalogProductHref(id: string, locationId?: string | null, variantId?: string | null) {
  const path = '/products/' + encodeURIComponent(id);
  if (!locationId || !variantId) return path;
  const params = new URLSearchParams({ location: locationId, variant: variantId });
  return path + '?' + params.toString();
}
