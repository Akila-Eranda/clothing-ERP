/**
 * Stock balance (stock movement summary) — pure rules, no Nest / Prisma.
 *
 *   opening + received + transfers in + returns + adjustments − sales − transfers out − damage = closing
 *
 * built from the inventory ledger. An item is "out of balance" when that arithmetic does not reach the closing
 * quantity, or when the stock on the shelf (system) is not what the ledger ended on, i.e. stock changed without a
 * ledger entry. Those are the items to look at (or count).
 */

const round3 = (n: number) => Math.round((n + Number.EPSILON) * 1000) / 1000;
const EPS = 0.0005;

export type Bucket = 'received' | 'transferIn' | 'sold' | 'returned' | 'transferOut' | 'adjusted' | 'damaged';

/** Which column a movement type belongs to. */
export function movementBucket(type: string): Bucket {
  switch (type) {
    case 'PURCHASE':
    case 'OPENING_STOCK':
      return 'received';
    case 'TRANSFER_IN':
      return 'transferIn';
    case 'SALE':
      return 'sold';
    case 'RETURN':
      return 'returned';
    case 'TRANSFER_OUT':
      return 'transferOut';
    case 'DAMAGE':
      return 'damaged';
    default:
      return 'adjusted'; // ADJUSTMENT, STOCK_COUNT
  }
}

export type MovementSum = { variantId: string; movementType: string; qty: number };
export type Edge = { variantId: string; quantityBefore?: number; quantityAfter?: number };

export type BalanceStatus = 'OK' | 'GAP' | 'OUTSIDE_LEDGER';

export type BalanceRow = {
  variantId: string;
  opening: number;
  received: number;
  transferIn: number;
  sold: number;
  returned: number;
  transferOut: number;
  adjusted: number;
  damaged: number;
  closing: number;
  status: BalanceStatus;
  /** How far the arithmetic (or the shelf) is from the ledger; 0 when it balances. */
  difference: number;
  moved: boolean;
};

export type BalanceInput = {
  sums: readonly MovementSum[];
  /** Earliest log row of the period per item (its quantityBefore is the opening). */
  firsts: readonly Required<Pick<Edge, 'variantId' | 'quantityBefore'>>[];
  /** Latest log row of the period per item (its quantityAfter is where the ledger ended). */
  lasts: readonly Required<Pick<Edge, 'variantId' | 'quantityAfter'>>[];
  /** Quantity on the shelf now per item, when the period runs up to now (null = a past period). */
  current: ReadonlyMap<string, number> | null;
  /** More than one warehouse in the branch mixes their ledger chains: arithmetic checks are not reliable. */
  approximate: boolean;
  /** Include items that had no movement in the period (opening = closing = on hand). */
  includeIdle: boolean;
};

export function buildBalanceRows(input: BalanceInput): BalanceRow[] {
  const byVariant = new Map<string, Record<Bucket, number>>();
  for (const s of input.sums) {
    const rec = byVariant.get(s.variantId) ?? { received: 0, transferIn: 0, sold: 0, returned: 0, transferOut: 0, adjusted: 0, damaged: 0 };
    rec[movementBucket(s.movementType)] += s.qty;
    byVariant.set(s.variantId, rec);
  }
  const first = new Map(input.firsts.map((f) => [f.variantId, f.quantityBefore]));
  const last = new Map(input.lasts.map((l) => [l.variantId, l.quantityAfter]));

  const ids = new Set<string>([...byVariant.keys()]);
  if (input.includeIdle && input.current) for (const id of input.current.keys()) ids.add(id);

  const rows: BalanceRow[] = [];
  for (const id of ids) {
    const m = byVariant.get(id);
    const moved = !!m;
    const cur = input.current?.get(id);
    const sum = m ? m.received + m.transferIn + m.sold + m.returned + m.transferOut + m.adjusted + m.damaged : 0;

    let opening: number;
    let closing: number;
    if (!moved) {
      opening = cur ?? 0;
      closing = cur ?? 0;
    } else {
      const ledgerEnd = last.get(id) ?? 0;
      opening = first.get(id) ?? ledgerEnd - sum;
      closing = input.current && cur !== undefined ? cur : ledgerEnd;
    }

    let status: BalanceStatus = 'OK';
    let difference = 0;
    if (moved && !input.approximate) {
      const chainEnd = round3(opening + sum);
      const ledgerEnd = last.get(id);
      if (ledgerEnd !== undefined && Math.abs(chainEnd - ledgerEnd) > EPS) {
        status = 'GAP';
        difference = round3(ledgerEnd - chainEnd);
      } else if (input.current && cur !== undefined && ledgerEnd !== undefined && Math.abs(cur - ledgerEnd) > EPS) {
        status = 'OUTSIDE_LEDGER';
        difference = round3(cur - ledgerEnd);
      }
    }

    const r = (n: number) => round3(n);
    rows.push({
      variantId: id,
      opening: r(opening),
      received: r(m?.received ?? 0),
      transferIn: r(m?.transferIn ?? 0),
      sold: r(m?.sold ?? 0),
      returned: r(m?.returned ?? 0),
      transferOut: r(m?.transferOut ?? 0),
      adjusted: r(m?.adjusted ?? 0),
      damaged: r(m?.damaged ?? 0),
      closing: r(closing),
      status,
      difference,
      moved,
    });
  }
  return rows;
}

export function summarizeBalance(rows: readonly BalanceRow[]) {
  const t = { items: rows.length, moved: 0, opening: 0, received: 0, transferIn: 0, sold: 0, returned: 0, transferOut: 0, adjusted: 0, damaged: 0, closing: 0, outOfBalance: 0 };
  for (const r of rows) {
    if (r.moved) t.moved += 1;
    t.opening += r.opening; t.received += r.received; t.transferIn += r.transferIn; t.sold += r.sold; t.returned += r.returned;
    t.transferOut += r.transferOut; t.adjusted += r.adjusted; t.damaged += r.damaged; t.closing += r.closing;
    if (r.status !== 'OK') t.outOfBalance += 1;
  }
  const out = { ...t };
  for (const k of ['opening', 'received', 'transferIn', 'sold', 'returned', 'transferOut', 'adjusted', 'damaged', 'closing'] as const) out[k] = round3(out[k]);
  return out;
}

/** Day range [from 00:00, to + 1 day 00:00) from YYYY-MM-DD strings; null when a date is invalid or the range is reversed / too long. */
export function parseDayRange(from: string, to: string, maxDays = 366): { start: Date; endExclusive: Date } | null {
  const ok = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
  if (!ok(from) || !ok(to)) return null;
  const start = new Date(`${from}T00:00:00`);
  const end = new Date(`${to}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return null;
  const days = Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1;
  if (days > maxDays) return null;
  const endExclusive = new Date(end);
  endExclusive.setDate(endExclusive.getDate() + 1);
  return { start, endExclusive };
}
