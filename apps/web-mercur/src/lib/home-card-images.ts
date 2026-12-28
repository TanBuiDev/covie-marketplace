// This allowlist is exclusively for checked-in studio artwork. Never rewrite
// product uploads, signed URLs, remote images, or unknown filenames.
const regular = [
  'cat-apparel.jpg', 'cat-bakery-dessert.jpg', 'cat-coffee-milktea.jpg',
  'cat-cooked-meal.jpg', 'cat-fruits.webp', 'cat-home-care.jpg',
  'cat-juice-smoothie.jpg', 'cat-pet-care.webp', 'cat-shoes-accessories.webp',
  'cat-tea-beans.jpg', 'cat-tech-technology.webp', 'item-pantry.png',
];
const wide = [
  'cat-rice-grains.jpg', 'item-cleaning.jpg', 'item-fruits.jpg',
  'item-produce.png', 'item-service.png', 'item-shelf.png',
];
const widthsSmall = [240, 480], widthsWide = [240, 480, 864];
const sources = new Map<string, { stem: string; widths: number[] }>();
for (const [files, widths] of [[regular, widthsSmall], [wide, widthsWide]] as const) {
  for (const file of files) sources.set(`/studio/${file}`, {stem: file.split('.')[0], widths});
}
// The authoring script verifies each of these pairs is byte-identical.
for (const [alias, stem] of [['need-fresh', 'item-produce'], ['need-services', 'item-service'], ['need-resale', 'item-shelf']]) {
  sources.set(`/studio/${alias}.jpg`, {stem, widths: widthsWide});
}

export function homeCardImageProps(src: string, sizes?: string) {
  const asset = sources.get(src);
  if (!asset || !sizes) return { src };
  const url = (width: number) => `/studio/cards/${asset.stem}-${width}.webp`;
  return {
    src: url(480),
    srcSet: asset.widths.map(width => `${url(width)} ${width}w`).join(', '),
    sizes,
    loading: 'lazy' as const,
    decoding: 'async' as const,
  };
}
