/**
 * Quick cash keys at checkout: the exact bill, then the next note amounts a customer is likely to hand over
 * (Sri Lankan notes 100 / 500 / 1000 / 5000). Replaces fixed 500 / 1000 / 2000 / 5000 keys, which were
 * useless on a bill above 5000 or a 3,450 bill.
 */
const STEPS = [100, 500, 1000, 2000, 5000, 10000] as const;

function nextAbove(total: number, step: number): number {
  let v = Math.ceil(total / step) * step;
  if (v <= total + 0.001) v += step;
  return v;
}

/** [exact, ...up to `extra` larger round amounts], ascending, no duplicates. */
export function cashTenderSuggestions(total: number, extra = 3): number[] {
  const exact = Math.round((Number.isFinite(total) ? Math.max(0, total) : 0) * 100) / 100;
  if (exact <= 0) return [500, 1000, 2000, 5000].slice(0, extra + 1);
  const ups = Array.from(new Set(STEPS.map((s) => nextAbove(exact, s)))).sort((a, b) => a - b);
  return [exact, ...ups.slice(0, extra)];
}
