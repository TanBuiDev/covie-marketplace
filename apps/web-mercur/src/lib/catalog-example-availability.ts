import examples from './catalog-example-stock.json';

type Counts = Record<string, Record<string, number>>;
const data: Counts = examples;

// Only explicitly curated product/variant pairs have presentation stock.
// These counts must never be sent to cart, inventory or checkout APIs.
export function isShowcaseStockItem(itemId: string): boolean {
  return Object.hasOwn(data, itemId);
}

export function exampleVariantStock(itemId: string, variantId: string): number | null {
  if (!isShowcaseStockItem(itemId) || !Object.hasOwn(data[itemId], variantId)) return null;
  const value = data[itemId][variantId];
  return Number.isSafeInteger(value) && value >= 0 ? value : null;
}
