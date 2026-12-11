import {
  countEntryError,
  effectiveVariance,
  isOpenCount,
  lineVariance,
  plannedAdjustment,
  summarizeCount,
  type CountLine,
} from './stock-count.helper';

const line = (over: Partial<CountLine> = {}): CountLine => ({ systemQty: 10, countedQty: 10, counted: true, unitCost: 100, ...over });

describe('stock count variance', () => {
  it('is counted minus system, to 3 decimals', () => {
    expect(lineVariance(10, 8)).toBe(-2);
    expect(lineVariance(2.5, 2.875)).toBe(0.375);
  });

  it('an uncounted line has no variance unless uncounted items are taken as zero', () => {
    expect(effectiveVariance(line({ counted: false, countedQty: 10 }), false)).toBe(0);
    expect(effectiveVariance(line({ counted: false }), true)).toBe(-10);
  });
});

describe('summarizeCount', () => {
  it('counts progress, variances and values shortage and surplus at cost', () => {
    const s = summarizeCount([
      line({ countedQty: 8 }), // -2 x 100 = short 200
      line({ countedQty: 11, unitCost: 50 }), // +1 x 50 = over 50
      line(), // no variance
      line({ counted: false }), // not counted
    ]);
    expect(s).toEqual({
      lines: 4, counted: 3, uncounted: 1, withVariance: 2,
      shortValue: 200, overValue: 50, netValue: -150, progressPercent: 75,
    });
  });

  it('uncounted-as-zero turns the uncounted lines into shortage', () => {
    const s = summarizeCount([line({ counted: false })], true);
    expect(s.withVariance).toBe(1);
    expect(s.shortValue).toBe(1000);
  });

  it('an empty count is all zeros', () => {
    expect(summarizeCount([]).progressPercent).toBe(0);
  });
});

describe('plannedAdjustment (applied to what is on hand now)', () => {
  it('keeps a sale made during the count: variance is applied to the current quantity', () => {
    // counted 8 of 10 at the start (variance -2); meanwhile 3 were sold, 7 on hand now -> 5
    expect(plannedAdjustment(line({ countedQty: 8 }), 7, false)).toEqual({ newQty: 5, delta: -2 });
  });

  it('adds a surplus', () => {
    expect(plannedAdjustment(line({ countedQty: 12 }), 10, false)).toEqual({ newQty: 12, delta: 2 });
  });

  it('never goes below zero', () => {
    expect(plannedAdjustment(line({ countedQty: 0 }), 4, false)).toEqual({ newQty: 0, delta: -4 });
  });

  it('does nothing without a variance or without a count', () => {
    expect(plannedAdjustment(line(), 10, false)).toBeNull();
    expect(plannedAdjustment(line({ counted: false }), 10, false)).toBeNull();
  });

  it('handles weighed goods', () => {
    expect(plannedAdjustment(line({ systemQty: 5, countedQty: 4.625 }), 5, false)).toEqual({ newQty: 4.625, delta: -0.375 });
  });
});

describe('guards', () => {
  it('only an unfinished count is open', () => {
    expect(isOpenCount('IN_PROGRESS')).toBe(true);
    expect(isOpenCount('POSTED')).toBe(false);
    expect(isOpenCount('CANCELLED')).toBe(false);
  });

  it('rejects bad counted quantities', () => {
    expect(countEntryError({ variantId: 'v', countedQty: 3 })).toBeNull();
    expect(countEntryError({ variantId: 'v', countedQty: -1 })).toMatch(/negative/);
    expect(countEntryError({ variantId: 'v', countedQty: Number.NaN })).toMatch(/number/);
    expect(countEntryError({ variantId: '', countedQty: 1 })).toMatch(/item/);
    expect(countEntryError({ variantId: 'v', countedQty: 5_000_000 })).toMatch(/large/);
  });
});
