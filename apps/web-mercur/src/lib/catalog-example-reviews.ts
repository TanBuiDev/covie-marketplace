import catalogExamples from './catalog-example-reviews.json';

export interface CatalogExampleReview {
  readonly persona: string;
  readonly score: number;
  readonly comment: string;
}

// Keep this lookup on the server. Only the current item's illustrative rows
// go into the page payload; no review, order or reputation API is changed.
const examples: Readonly<Record<string, readonly CatalogExampleReview[]>> = catalogExamples.items;

export function getCatalogExampleReviews(itemId: string): readonly CatalogExampleReview[] {
  return Object.hasOwn(examples, itemId) ? examples[itemId] : [];
}