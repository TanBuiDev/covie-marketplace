// Browser-side guard mirrors the server's approved narrow demo pilot.
// Server remains authoritative for permissions, inventory, clock and overlaps.
export const DEMO_MIN_PERCENT = 1;
export const DEMO_MAX_PERCENT = 30;
export const DEMO_MAX_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;

type DemoDraft = {
  code: string;
  title: string;
  discountType: string;
  discountValue: number;
  minOrderVnd: number;
};

export function isDemoSaleDraft(draft: DemoDraft): boolean {
  return typeof draft.code === 'string' && typeof draft.title === 'string' &&
    draft.code.trim().toUpperCase().startsWith('DEMO-') &&
    draft.title.trim().toUpperCase().startsWith('DEMO') &&
    draft.discountType === 'PERCENT' &&
    Number.isInteger(draft.discountValue) &&
    draft.discountValue >= DEMO_MIN_PERCENT && draft.discountValue <= DEMO_MAX_PERCENT &&
    draft.minOrderVnd === 0;
}

export function dealDateIso(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const instant = new Date(value + ':00+07:00');
  if (!Number.isFinite(instant.getTime())) return null;
  return new Date(instant.getTime() + 7 * 3600000).toISOString().slice(0, 16) === value ? instant.toISOString() : null;
}

export function demoSaleWindowValid(start: string, end: string, now: number): boolean {
  const starts = start ? dealDateIso(start) : null;
  const ends = dealDateIso(end);
  if ((start && !starts) || !ends) return false;
  const from = starts ? Date.parse(starts) : now;
  const to = Date.parse(ends);
  return to > now && to > from && from >= now - DEMO_MAX_WINDOW_MS &&
    to <= now + DEMO_MAX_WINDOW_MS && to - from <= DEMO_MAX_WINDOW_MS;
}

export function visibleDemoItems<T extends { id: string; listingStatus: string }>(
  items: T[], allowed: string[] | undefined
): T[] {
  const ids = new Set(Array.isArray(allowed) ? allowed : []);
  return items.filter(it => it.listingStatus === 'ACTIVE' && ids.has(it.id));
}

export const demoFormNow = () => Date.now();
