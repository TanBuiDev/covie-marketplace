export const PAYMENT_LOCK_KEY = 'billing.payment_locked';
export const PAYMENT_LOCK_PATH = '/admin/settings/' + PAYMENT_LOCK_KEY;

export type PaymentAvailability = {
  paymentLocked: boolean;
  paymentEnabled: boolean;
  paymentProviderReady: boolean;
};

export function canCreatePayment(state?: Partial<PaymentAvailability> | null) {
  return state?.paymentLocked === false && state.paymentProviderReady === true && state.paymentEnabled === true;
}

export function paymentCreationLabel(state?: Partial<PaymentAvailability> | null) {
  if (state?.paymentLocked === true) return 'Đang khóa tạo liên kết mới';
  if (state?.paymentLocked === false && state.paymentProviderReady === false)
    return 'Chưa thể tạo liên kết: cổng thanh toán chưa sẵn sàng';
  if (canCreatePayment(state)) return 'Có thể tạo liên kết mới';
  return 'Chưa xác minh được khả năng tạo liên kết';
}

type Override = { scopeType?: string; scopeId?: string | null; version?: number; value?: unknown };
export type LockDetail = {
  key?: string; effectiveValue?: unknown; effectiveSource?: Override | null;
  persistedOverrides?: Override[];
};

export type LockSnapshot = { locked: boolean; version: number | null };

// No persisted override is the only valid first-write case. Missing/malformed data never unlocks.
export function lockSnapshot(detail?: LockDetail | null): LockSnapshot | null {
  if (detail?.key !== PAYMENT_LOCK_KEY || typeof detail.effectiveValue !== 'boolean'
    || !Array.isArray(detail.persistedOverrides)) return null;
  const source = detail.effectiveSource;
  if (source == null && detail.persistedOverrides.length === 0 && detail.effectiveValue === true)
    return { locked: true, version: null };
  if (source?.scopeType !== 'GLOBAL' || source.scopeId != null || source.value !== detail.effectiveValue
    || typeof source.version !== 'number' || !Number.isSafeInteger(source.version) || source.version < 0)
    return null;
  return { locked: detail.effectiveValue, version: source.version };
}

export function lockPatch(snapshot: LockSnapshot, reason: string) {
  const clean = reason.trim();
  if (clean.length < 3 || clean.length > 500) return null;
  return {
    method: 'PATCH' as const,
    headers: snapshot.version === null ? undefined : { 'If-Match': '"v' + snapshot.version + '"' },
    body: { scopeType: 'GLOBAL', value: !snapshot.locked, reason: clean },
  };
}
