import { cookies } from 'next/headers';
import { COVIE_AREA_COOKIE, CovieAreaPreset, resolveAreaPreset } from './covie-areas';

export async function getActiveAreaFromCookies(): Promise<CovieAreaPreset> {
  const store = await cookies();
  return resolveAreaPreset(store.get(COVIE_AREA_COOKIE)?.value);
}
