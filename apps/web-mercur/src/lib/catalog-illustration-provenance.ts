import fixturePhotos from './covie/catalog-illustration-provenance.json';

/**
 * Explicit, reviewer-approved provenance for seed-only photographs.
 * Keys are the actual immutable media UUIDs, NOT product IDs, slugs,
 * categories or titles. A seller replacement receives a new media UUID and
 * therefore cannot inherit the previous photo's illustration attribution.
 */
export interface CatalogIllustrationProvenance {
  creator: string;
  creatorUrl?: string;
  title?: string;
  sourceUrl: string;
  license: string;
  licenseUrl: string;
  /** Describe only the actual documented resize/re-encode (or none). */
  modifications: string;
  /** Digest of the exact reviewed, resized/re-encoded uploaded image. */
  imageSha256: string;
}

const uuid = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const uuidPattern = new RegExp('^' + uuid + '$', 'i');
const publicRoute = new RegExp('^/api/v1/catalog/items/' + uuid + '/images/(' + uuid + ')$', 'i');
const merchantRoute = new RegExp('^/api/v1/merchants/' + uuid + '/catalog-items/' + uuid + '/images/(' + uuid + ')$', 'i');
const adminRoute = new RegExp('^/api/v1/admin/catalog-items/' + uuid + '/images/(' + uuid + ')$', 'i');
const previewRoute = new RegExp('^/api/v1/media/(' + uuid + ')/catalog-preview$', 'i');

function canonicalId(id: string | undefined): string | undefined {
  return id && uuidPattern.test(id) ? id.toLowerCase() : undefined;
}

/** Only trusted catalog-image proxy routes may infer an ID from a URL. */
export function catalogImageMediaId(
  source: string,
  trustedOrigin?: string,
  explicitMediaId?: string,
): string | undefined {
  const explicit = canonicalId(explicitMediaId);
  if (explicitMediaId && !explicit) return undefined;
  let route = source;
  if (!source.startsWith('/')) {
    try {
      const url = new URL(source);
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) return undefined;
      // An explicit media ID confirms identity, not the origin of a URL.
      // Never label a copied path on an external or unknown absolute origin.
      if (!trustedOrigin || url.origin !== trustedOrigin) return undefined;
      route = url.pathname;
    } catch {
      return undefined;
    }
  }
  const match = publicRoute.exec(route) || merchantRoute.exec(route) || adminRoute.exec(route) || previewRoute.exec(route);
  const id = canonicalId(match?.[1]);
  if (!id || (explicit && explicit !== id)) return undefined;
  return id;
}

function isHttpsLink(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 2048) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' && Boolean(parsed.hostname) && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}
function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim() === value && value.length > 0 && value.length <= 300;
}

/** Reject malformed manifest entries at test/build time; never guess provenance. */
export function createCatalogIllustrationLookup(
  manifest: Readonly<Record<string, CatalogIllustrationProvenance>>,
) {
  const photos = new Map<string, Readonly<CatalogIllustrationProvenance>>();
  for (const [id, photo] of Object.entries(manifest)) {
    if (canonicalId(id) !== id || !photo || !isText(photo.creator) ||
      !isText(photo.license) || !isText(photo.modifications) || !isHttpsLink(photo.sourceUrl) || !isHttpsLink(photo.licenseUrl) ||
      (photo.creatorUrl !== undefined && !isHttpsLink(photo.creatorUrl)) ||
      (photo.title !== undefined && !isText(photo.title)) ||
      (typeof photo.imageSha256 !== 'string' || !/^[0-9a-f]{64}$/.test(photo.imageSha256))) {
      throw new Error('Invalid reviewed catalog illustration provenance entry.');
    }
    photos.set(id, Object.freeze({...photo}));
  }
  return (src: string, trustedOrigin?: string, mediaId?: string) => {
    const id = catalogImageMediaId(src, trustedOrigin, mediaId);
    return id ? photos.get(id) : undefined;
  };
}

export const catalogIllustrationForImage = createCatalogIllustrationLookup(fixturePhotos);
