import { createHash } from 'node:crypto';

import type { CovieItemDetail } from '@/lib/covie-api';
import specs from './catalog-specifications.vi.json';
import supplements from './catalog-description-supplements.vi.json';

export interface CatalogDescriptionFacts {
  specs: Array<{ label: string; value: string }>;
  sample?: { label: string; text: string };
}

type Identity = Pick<CovieItemDetail, 'id' | 'name' | 'type' | 'description' | 'merchant'>;
interface SeedIdentity { id: string; name: string; itemType: string; merchantId: string }

// Server-page only: never ship the other 60 listings' editorial data to the client.
// Hide stale copy if a listing changes hands, is renamed, or the seller edits it.
export function getCatalogDescriptionFacts(item: Identity): CatalogDescriptionFacts | undefined {
  const matches = (row: SeedIdentity) => row.id === item.id && row.name === item.name
    && row.itemType === item.type && row.merchantId === item.merchant.id;
  const row = specs.items.find(matches);
  if (row && typeof item.description === 'string'
      && createHash('sha256').update(item.description, 'utf8').digest('hex') === row.descriptionSha256) {
    return { specs: row.specifications };
  }
  const example = supplements.items.find(matches);
  if (example && item.description === example.expectedSellerDescription) {
    return { specs: example.specifications, sample: { label: supplements.label, text: example.description } };
  }
  return undefined;
}
