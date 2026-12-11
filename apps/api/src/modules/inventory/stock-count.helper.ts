/**
 * Stock take (cycle count) — pure rules, no Nest / Prisma.
 *
 * A count freezes the system quantity of every item in scope when it starts (systemQty). People then count the
 * shelves; the variance is counted − systemQty. Posting applies each variance RELATIVE to what is on hand now, so
 * a sale that happened while the shelves were being counted is not undone by the count.
 */

export const round3 = (n: number) => Math.round((n + Number.EPSILON) * 1000) / 1000;
const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export type CountLine = {
  systemQty: number;
  countedQty: number;
  counted: boolean;
  unitCost: number;
};

/** Counted minus system, to 3 decimals (weighed goods). */
export function lineVariance(systemQty: number, countedQty: number): number {
  return round3(countedQty - systemQty);
}

/**
 * The variance of a line, or 0 when it was not counted. `uncountedAsZero`: items nobody counted are taken as
 * "not on the shelf" (a full count of a closed shop) instead of being left alone.
 */
export function effectiveVariance(line: CountLine, uncountedAsZero: boolean): number {
  if (line.counted) return lineVariance(line.systemQty, line.countedQty);
  return uncountedAsZero ? lineVariance(line.systemQty, 0) : 0;
}

export type CountSummary = {
  lines: number;
  counted: number;
  uncounted: number;
  withVariance: number;
  /** Cost of what is missing (shrinkage), always >= 0. */
  shortValue: number;
  /** Cost of what was found extra, always >= 0. */
  overValue: number;
  /** over − short: negative = the shop lost stock. */
  netValue: number;
  /** Share of lines counted, 0..100. */
  progressPercent: number;
};

export function summarizeCount(lines: readonly CountLine[], uncountedAsZero = false): CountSummary {
  let counted = 0;
  let withVariance = 0;
  let short = 0;
  let over = 0;
  for (const l of lines) {
    if (l.counted) counted += 1;
    const v = effectiveVariance(l, uncountedAsZero);
    if (Math.abs(v) > 0.0005) {
      withVariance += 1;
      const value = v * (l.unitCost > 0 ? l.unitCost : 0);
      if (value < 0) short += -value;
      else over += value;
    }
  }
  return {
    lines: lines.length,
    counted,
    uncounted: lines.length - counted,
    withVariance,
    shortValue: round2(short),
    overValue: round2(over),
    netValue: round2(over - short),
    progressPercent: lines.length ? Math.round((counted / lines.length) * 100) : 0,
  };
}

/**
 * The absolute on-hand quantity to write for a line when the count is posted, or null when nothing changes.
 * currentQty is read at posting time; the variance is applied to it (never below zero).
 */
export function plannedAdjustment(line: CountLine, currentQty: number, uncountedAsZero: boolean): { newQty: number; delta: number } | null {
  const variance = effectiveVariance(line, uncountedAsZero);
  if (Math.abs(variance) <= 0.0005) return null;
  const newQty = Math.max(0, round3(currentQty + variance));
  const delta = round3(newQty - currentQty);
  return Math.abs(delta) <= 0.0005 ? null : { newQty, delta };
}

/** A count in progress can take counts, be posted or be cancelled; a posted or cancelled one is closed. */
export function isOpenCount(status: string): boolean {
  return status === 'IN_PROGRESS' || status === 'DRAFT';
}

export type CountEntry = { variantId: string; countedQty: number; note?: string | null };

/** Validates counts coming from the screen (finite, not negative, sane size); returns an error or null. */
export function countEntryError(e: CountEntry): string | null {
  if (!e.variantId) return 'A count line needs an item.';
  if (typeof e.countedQty !== 'number' || !Number.isFinite(e.countedQty)) return 'Enter a number for the counted quantity.';
  if (e.countedQty < 0) return 'A counted quantity cannot be negative.';
  if (e.countedQty > 1_000_000) return 'That counted quantity is too large.';
  return null;
}
