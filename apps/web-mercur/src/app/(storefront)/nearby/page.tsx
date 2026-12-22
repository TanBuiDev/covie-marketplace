import { Nearby } from '@/components/enterprise/Nearby';

export const metadata = { title: 'Khám phá quanh bạn | CoVie' };
export default async function NearbyPage({
  searchParams
}: {
  searchParams: Promise<{ q?: string; locate?: string }>;
}) {
  const p = await searchParams;
  const q = typeof p.q === 'string' ? p.q.trim().slice(0, 120) : '';
  return (
    <Nearby
      key={q + '-' + p.locate}
      initial={q}
      locate={p.locate === '1'}
    />
  );
}
