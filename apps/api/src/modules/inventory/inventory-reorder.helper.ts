/**
 * Reorder planning — pure rules, no Nest / Prisma.
 *
 * Decides WHAT to reorder and HOW MUCH from what is on hand, what is already on order, how fast it sells and how
 * long the supplier takes. Stock already ordered counts as stock (so a late delivery does not trigger a second order),
 * and fast sellers are reordered before they run out, not only when they cross a fixed point.
 */

export type ReorderStatus = 'OUT' | 'BELOW_POINT' | 'COVER_LOW' | 'OK';

export type ReorderInput = {
  /** On hand minus reserved. */
  available: number;
  /** Ordered from suppliers and not yet received. */
  onOrder: number;
  reorderPoint: number;
  maxStock: number;
  /** Average units sold per day over the look-back window. */
  dailySales: number;
  leadTimeDays: number;
  minOrderQty: number | null;
  /** Pieces cannot be ordered in fractions; weighed goods can. */
  wholeUnits: boolean;
  /** Days of sales to hold beyond the lead time (default 7). */
  coverDays?: number;
};

export type ReorderVerdict = {
  status: ReorderStatus;
  /** Days the available stock lasts at the current sales rate; null when it does not sell. */
  daysOfCover: number | null;
  suggestedQty: number;
};

const round3 = (n: number) => Math.round((n + Number.EPSILON) * 1000) / 1000;

export function daysOfCover(available: number, dailySales: number): number | null {
  if (!(dailySales > 0)) return null;
  return Math.max(0, Math.round((available / dailySales) * 10) / 10);
}

export function reorderVerdict(i: ReorderInput): ReorderVerdict {
  const cover = daysOfCover(i.available, i.dailySales);
  const position = i.available + i.onOrder;
  const lead = Math.max(0, i.leadTimeDays);

  let status: ReorderStatus = 'OK';
  if (i.available <= 0) status = 'OUT';
  else if (i.reorderPoint > 0 && position <= i.reorderPoint) status = 'BELOW_POINT';
  else if (cover !== null && i.dailySales > 0 && (i.available + i.onOrder) / i.dailySales < lead) status = 'COVER_LOW';

  if (status === 'OK') return { status, daysOfCover: cover, suggestedQty: 0 };
  // An item that is out of stock but sells nothing and has no reorder rule is not worth chasing automatically.
  if (status === 'OUT' && i.reorderPoint <= 0 && i.dailySales <= 0 && i.maxStock <= 0) return { status: 'OK', daysOfCover: cover, suggestedQty: 0 };

  const coverDays = i.coverDays ?? 7;
  const target = i.maxStock > 0
    ? i.maxStock
    : Math.max(i.reorderPoint * 2, Math.ceil(i.dailySales * (lead + coverDays)), i.reorderPoint + 1);
  let qty = target - position;
  if (qty <= 0) return { status: 'OK', daysOfCover: cover, suggestedQty: 0 };
  if (i.minOrderQty && i.minOrderQty > 0) qty = Math.max(qty, i.minOrderQty);
  qty = i.wholeUnits ? Math.ceil(qty - 1e-9) : round3(qty);
  return { status, daysOfCover: cover, suggestedQty: qty };
}

export type Suggestion = {
  variantId: string;
  supplierId: string | null;
  suggestedQty: number;
};

/** Suppliers' lines for the draft POs: items without a supplier cannot be ordered automatically. */
export function groupBySupplier<T extends Suggestion>(rows: readonly T[]): { supplierId: string | null; rows: T[] }[] {
  const m = new Map<string, T[]>();
  for (const r of rows) {
    if (!(r.suggestedQty > 0)) continue;
    const k = r.supplierId ?? '__none__';
    m.set(k, [...(m.get(k) ?? []), r]);
  }
  return [...m.entries()]
    .map(([k, v]) => ({ supplierId: k === '__none__' ? null : k, rows: v }))
    .sort((a, b) => (a.supplierId === null ? 1 : 0) - (b.supplierId === null ? 1 : 0));
}
