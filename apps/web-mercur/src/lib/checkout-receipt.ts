const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function validReceiptIds(ids: unknown): ids is string[] {
  return Array.isArray(ids) && ids.length > 0 && ids.length <= 20
    && ids.every(id => typeof id === 'string' && UUID.test(id))
    && new Set(ids).size === ids.length;
}

export function receiptHref(ids: string[]) {
  if (!validReceiptIds(ids)) return '/orders';
  return ids.length === 1
    ? '/checkout/success/' + encodeURIComponent(ids[0])
    : '/checkout/success?orders=' + encodeURIComponent(ids.join(','));
}

/** A committed order must not wait forever for cleanup or cart revalidation. */
export async function settleCheckoutFollowups(tasks: Promise<unknown>[], waitMs = 2000) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      Promise.allSettled(tasks),
      new Promise<void>(resolve => { timer = setTimeout(resolve, waitMs); }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
