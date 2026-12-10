/**
 * Sale void — pure rules (no Nest DI).
 *
 * A void is a full return of whatever is still unreturned on a completed sale, run through the normal
 * return engine (stock, refund per original tender, loyalty, accounting outbox), plus a void record on
 * the sale (metadata.void) and an audit log row. The sale keeps the status the return gives it
 * (REFUNDED), so sales reports keep subtracting the return exactly once.
 */

export const VOID_REASON_MIN = 5;
export const VOID_REASON_MAX = 300;

export type SaleVoidRecord = {
  reason: string;
  voidedBy: string;
  voidedAt: string;
  returnId: string;
  returnNumber: string;
  clientRequestId: string;
  refundAmount: number;
};

export class SaleVoidError extends Error {}

/** Error message for an unusable reason, else null. */
export function voidReasonError(reason: unknown): string | null {
  const text = typeof reason === 'string' ? reason.trim() : '';
  if (text.length < VOID_REASON_MIN) return `Enter a void reason (at least ${VOID_REASON_MIN} characters).`;
  if (text.length > VOID_REASON_MAX) return `Void reason is too long (max ${VOID_REASON_MAX} characters).`;
  return null;
}

/** The void record already stored on a sale, if any. */
export function existingVoid(metadata: unknown): SaleVoidRecord | null {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return null;
  const v = (metadata as Record<string, unknown>).void;
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const r = v as Partial<SaleVoidRecord>;
  return typeof r.returnId === 'string' && typeof r.clientRequestId === 'string' ? (r as SaleVoidRecord) : null;
}

/** Sale metadata with the void record merged in (other keys kept). */
export function withVoidRecord(metadata: unknown, record: SaleVoidRecord): Record<string, unknown> {
  const base = metadata && typeof metadata === 'object' && !Array.isArray(metadata) ? (metadata as Record<string, unknown>) : {};
  return { ...base, void: record };
}

/**
 * Return lines for a void: per variant, what was sold minus what non-rejected returns already took back.
 * Throws SaleVoidError when the sale has bill-only (custom / Demo) lines, which the return engine cannot
 * take back, or when nothing is left to return.
 */
export function voidReturnItems(
  saleLines: ReadonlyArray<{ variantId: string | null; quantity: number }>,
  earlierReturns: ReadonlyArray<{ variantId: string; quantity: number }>,
): { variantId: string; quantity: number }[] {
  if (saleLines.some((l) => !l.variantId)) {
    throw new SaleVoidError(
      'This bill has Demo / bill-only items, which cannot be returned automatically. Return the catalogue items instead.',
    );
  }
  const sold = new Map<string, number>();
  for (const l of saleLines) sold.set(l.variantId!, (sold.get(l.variantId!) ?? 0) + l.quantity);
  for (const r of earlierReturns) {
    if (sold.has(r.variantId)) sold.set(r.variantId, sold.get(r.variantId)! - r.quantity);
  }
  const items = [...sold.entries()]
    .map(([variantId, qty]) => ({ variantId, quantity: Math.round(qty * 1000) / 1000 }))
    .filter((i) => i.quantity > 0.0005);
  if (!items.length) throw new SaleVoidError('Everything on this bill was already returned; there is nothing to void.');
  return items;
}

/** Whether a user may void a sale of another branch (admins only). */
export function canVoidAcrossBranches(roles: readonly string[]): boolean {
  return roles.some((r) => r === 'SUPER_ADMIN' || r === 'TENANT_ADMIN');
}
