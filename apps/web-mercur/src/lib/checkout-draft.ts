'use client';

import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { clientApi } from '@/lib/covie-api';
import { validReceiptIds } from './checkout-receipt';

export type CheckoutFulfillment = 'PICKUP' | 'SELLER_DELIVERY' | 'SERVICE';
export type CheckoutPayment = 'COD' | 'BANK_TRANSFER_NEGOTIATED';
export interface CheckoutDraftGroup {
  cartId: string;
  cartItemIds: string[];
  voucherCode?: string;
  fulfillmentMethod?: CheckoutFulfillment;
  paymentMethod?: CheckoutPayment;
  appointmentStart?: string;
  buyerNote?: string;
  addressId?: string;
}
export interface CheckoutDraftNeed {
  needRequestId: string;
  needResponseItemId: string;
  fulfillmentMethod?: CheckoutFulfillment;
  paymentMethod?: CheckoutPayment;
  appointmentStart?: string;
  buyerNote?: string;
}
export interface CheckoutDraft {
  addressId?: string;
  groups: CheckoutDraftGroup[];
  need?: CheckoutDraftNeed;
}
interface Snapshot { revision: string | null; draft: CheckoutDraft | null }
interface Handle { id: string; pendingKey: string | null; savedRevision?: string | null; receiptIds?: string[] }
interface View {
  draft: CheckoutDraft | null;
  ready: boolean;
  persistenceError: string | null;
  pendingKey: string | null;
  receiptIds: string[] | null;
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const unavailable = 'Chưa thể lưu phiên thanh toán. Giữ trang này mở để không mất các lựa chọn.';
const conflict = 'Phiên thanh toán đã thay đổi hoặc hết hạn. Kiểm tra lại lựa chọn trước khi tiếp tục.';
const expiredNotice = 'Phiên thanh toán đã hết hạn. Chọn lại các sản phẩm muốn mua.';
const initial: View = { draft: null, ready: false, persistenceError: null, pendingKey: null, receiptIds: null };

function validId(value: unknown): value is string { return typeof value === 'string' && UUID.test(value); }
function storageKey(owner: string, flow: string) {
  // The key contains buyer/source UUIDs or the literal 'cart', never addresses, payment details or notes.
  return 'covie.checkout.draft.v1:' + owner + ':' + flow;
}
function readHandle(key: string): Handle {
  try {
    const raw = JSON.parse(sessionStorage.getItem(key) || 'null');
    if (validId(raw?.id)) return { id: raw.id, pendingKey: validId(raw?.pendingKey) ? raw.pendingKey : null, savedRevision: validId(raw?.savedRevision) ? raw.savedRevision : null, receiptIds: validReceiptIds(raw?.receiptIds) ? raw.receiptIds : undefined };
  } catch { /* Browser storage may be disabled. */ }
  return { id: crypto.randomUUID(), pendingKey: null };
}
function writeHandle(key: string, handle: Handle): boolean {
  try {
    // This is the entire browser-persisted payload. Never put a complete draft, quote, payment token or note here.
    sessionStorage.setItem(key, JSON.stringify({ id: handle.id, pendingKey: handle.pendingKey, savedRevision: handle.savedRevision ?? null, receiptIds: handle.receiptIds }));
    return true;
  } catch { return false; }
}

/** Only the signed-in buyer's matching receipt route may consume a confirmed handoff.
 * The route URL then becomes the durable recovery link; subsequent checkouts need a fresh draft.
 */
export function acknowledgeCheckoutReceipt(owner: string | null, ids: string[]) {
  if (!validId(owner) || !validReceiptIds(ids)) return;
  try {
    const prefix = storageKey(owner, '');
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const key = sessionStorage.key(i);
      if (!key || !key.startsWith(prefix)) continue;
      const receipt = readHandle(key).receiptIds;
      if (receipt && receipt.length === ids.length && receipt.every(id => ids.includes(id))) sessionStorage.removeItem(key);
    }
  } catch { /* The receipt URL remains available if tab storage is disabled. */ }
}

function sanitize(draft: CheckoutDraft): CheckoutDraft {
  // Explicit allowlist excludes any accidentally attached prices, addresses, checkout tokens or snapshots.
  return {
    addressId: draft.addressId || undefined,
    groups: draft.groups.map(g => ({
      cartId: g.cartId, cartItemIds: [...g.cartItemIds],
      voucherCode: g.voucherCode || undefined, fulfillmentMethod: g.fulfillmentMethod,
      paymentMethod: g.paymentMethod, appointmentStart: g.appointmentStart || undefined,
      buyerNote: g.buyerNote || undefined, addressId: g.addressId || undefined
    })),
    need: draft.need ? {
      needRequestId: draft.need.needRequestId, needResponseItemId: draft.need.needResponseItemId,
      fulfillmentMethod: draft.need.fulfillmentMethod, paymentMethod: draft.need.paymentMethod,
      appointmentStart: draft.need.appointmentStart || undefined,
      buyerNote: draft.need.buyerNote || undefined
    } : undefined
  };
}

/**
 * A scoped external controller serializes writes and exposes immutable snapshots.
 * Canonical cart/address APIs and new quotes must validate every restored selection.
 * Exported to permit deterministic boundary tests without a live buyer account.
 */
export function createCheckoutDraftStore(ownerId: string | null, flowKey: string) {
  const owner = validId(ownerId) ? ownerId : null;
  const flow = flowKey === 'cart' || /^need:[0-9a-f-]{36}:[0-9a-f-]{36}$/i.test(flowKey) ? flowKey : 'other';
  const key = owner ? storageKey(owner, flow) : null;
  let handle: Handle | null = null;
  let revision: string | null = null;
  let revisionKnown = false;
  let value: CheckoutDraft | null = null;
  let queued = false;
  let running: Promise<boolean> | null = null;
  let storageAvailable = true;
  let ready = false;
  let error: string | null = null;
  let active = false;
  let edited = false;
  let conflicted = false;
  let clearing = false;
  let expired = false;
  let generation = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let snapshot = initial;
  const listeners = new Set<() => void>();
  function publish() {
    snapshot = { draft: value, ready, persistenceError: error || (expired ? expiredNotice : null), pendingKey: handle?.pendingKey ?? null, receiptIds: handle?.receiptIds ?? null };
    for (const listener of listeners) listener();
  }
  const endpoint = () => '/me/checkout-drafts/' + handle!.id;
  const headers = () => ({ 'X-Checkout-Draft-Owner': owner! });

  async function flush(): Promise<boolean> {
    if (timer) { clearTimeout(timer); timer = undefined; }
    if (running) return running;
    if (!owner || !handle || !ready || conflicted || clearing) return false;
    if (!value) return storageAvailable;
    const work = async () => {
      // An in-flight request always carries the original buyer assertion on the server.
      if (!revisionKnown) {
        const response = await clientApi<Snapshot>(endpoint(), { headers: headers() });
        if (!response.ok || !response.data) { error = unavailable; publish(); return false; }
        if (response.data.revision && edited) {
          // Initial restore failed: never overwrite an unseen server draft.
          conflicted = true; error = conflict; publish(); return false;
        }
        revision = response.data.revision; revisionKnown = true;
      }
      while (queued && value && !clearing) {
        queued = false;
        const candidate = value;
        const result = await clientApi<Snapshot>(endpoint(), {
          method: 'PUT', headers: headers(), body: { revision, draft: candidate }
        });
        if (!result.ok || !result.data?.revision) {
          queued = true;
          conflicted = result.status === 409;
          error = conflicted ? conflict : unavailable; publish(); return false;
        }
        revision = result.data.revision;
        if (!clearing && handle && key) { handle = { ...handle, savedRevision: revision }; storageAvailable = writeHandle(key, handle); }
      }
      error = storageAvailable ? null : unavailable;
      publish();
      return storageAvailable;
    };
    const promise = work().finally(() => {
      running = null;
      // Drain any new edit arriving after the previous write loop, but don't spin on outages.
      if (queued && active && !error && !clearing) void flush();
    });
    running = promise;
    return promise;
  }

  function start() {
    if (!owner || !key) return () => {};
    const version = ++generation;
    active = true;
    handle ??= readHandle(key);
    storageAvailable = writeHandle(key, handle);
    if (handle.receiptIds) { ready = true; clearing = true; }
    publish(); // Pending or confirmed receipt lookup is available before server draft hydration.
    // StrictMode effect replay may issue a harmless second GET; stale results are ignored.
    if (!ready) void clientApi<Snapshot>(endpoint(), { headers: headers() }).then(result => {
      if (version !== generation) return;
      if (result.ok && result.data) {
        revision = result.data.revision; revisionKnown = true;
        expired = !result.data.draft && Boolean(handle?.savedRevision);
        // An expired existing session is not a fresh "select everything" checkout.
        value = result.data.draft ? sanitize(result.data.draft) : expired ? { groups: [] } : null;
        error = storageAvailable ? null : unavailable;
      } else { error = unavailable; }
      ready = true; publish();
    });
    const onOnline = () => { if (queued) void flush(); };
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (queued || running || (edited && !storageAvailable)) { event.preventDefault(); event.returnValue = ''; }
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      generation++; active = false;
      window.removeEventListener('online', onOnline);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }

  function save(next: CheckoutDraft) {
    if (!ready || !active || !owner || clearing) return;
    const safe = sanitize(next);
    if (JSON.stringify(safe) === JSON.stringify(value)) {
      if (queued && !conflicted) void flush();
      return;
    }
    value = safe; edited = true; queued = true;
    if (safe.groups.length > 0 || safe.need) expired = false;
    publish();
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => { void flush(); }, 250);
  }

  function setPendingKey(pendingKey: string | null): boolean {
    if (!handle || !key || !active || clearing || (pendingKey !== null && !validId(pendingKey))) return false;
    const candidate = { ...handle, pendingKey };
    storageAvailable = writeHandle(key, candidate);
    if (storageAvailable) handle = candidate;
    error = storageAvailable ? error : unavailable;
    publish();
    return storageAvailable;
  }

  /**
   * Once a server receipt is known, retire the editable draft locally before any asynchronous
   * cleanup. Keep the preceding idempotency key and exact receipt IDs together until handoff.
   * Old writes may finish, but must never recreate a retired/acknowledged handle.
   */
  async function completeReceipt(ids: string[]) {
    if (!handle || !key || !active || clearing || !validReceiptIds(ids)) return;
    const old = handle;
    ++generation; // Ignore an old initial restore that may still be in flight.
    clearing = true; queued = false;
    if (timer) { clearTimeout(timer); timer = undefined; }
    handle = { id: crypto.randomUUID(), pendingKey: old.pendingKey, receiptIds: [...ids] };
    storageAvailable = writeHandle(key, handle);
    value = null; ready = true; edited = false; expired = false;
    error = storageAvailable ? null : unavailable;
    publish();
    // All subsequent work refers to the old draft only. No further storage writes.
    if (running) await running;
    if (revisionKnown) await clientApi('/me/checkout-drafts/' + old.id, {
      method: 'DELETE', headers: { ...headers(), ...(revision ? { 'X-Checkout-Draft-Revision': revision } : {}) }
    });
    // If cleanup fails, the retired server draft expires normally.
  }

  async function clear() {
    if (!handle || !key || clearing) return;
    clearing = true; queued = false;
    if (timer) { clearTimeout(timer); timer = undefined; }
    // Do not recreate a draft after a successful order.
    if (running) await running;
    const old = handle;
    if (revisionKnown) await clientApi('/me/checkout-drafts/' + old.id, {
      method: 'DELETE', headers: { ...headers(), ...(revision ? { 'X-Checkout-Draft-Revision': revision } : {}) }
    });
    // If cleanup is temporarily unavailable, discard the handle and let server TTL expire.
    handle = { id: crypto.randomUUID(), pendingKey: null };
    storageAvailable = writeHandle(key, handle);
    revisionKnown = true; revision = null; value = null;
    queued = false; conflicted = false; edited = false; expired = false;
    error = storageAvailable ? null : unavailable;
    clearing = false; publish();
  }

  return { start, save, flush, clear, completeReceipt, setPendingKey, getSnapshot: () => snapshot,
    subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; } };
}

export function useCheckoutDraft(ownerId: string | null, flowKey: string) {
  const store = useMemo(() => createCheckoutDraftStore(ownerId, flowKey), [ownerId, flowKey]);
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, () => initial);
  useEffect(() => store.start(), [store]);
  return { ...state, save: store.save, flush: store.flush, clear: store.clear, completeReceipt: store.completeReceipt, setPendingKey: store.setPendingKey };
}