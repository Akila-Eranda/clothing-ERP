import { daysOfCover, groupBySupplier, reorderVerdict, type ReorderInput } from './inventory-reorder.helper';

const base = (o: Partial<ReorderInput> = {}): ReorderInput => ({
  available: 20, onOrder: 0, reorderPoint: 10, maxStock: 0, dailySales: 0, leadTimeDays: 3, minOrderQty: null, wholeUnits: true, ...o,
});

describe('daysOfCover', () => {
  it('is available / daily sales, null when it does not sell', () => {
    expect(daysOfCover(30, 5)).toBe(6);
    expect(daysOfCover(0, 5)).toBe(0);
    expect(daysOfCover(30, 0)).toBeNull();
  });
});

describe('reorderVerdict', () => {
  it('stock above the reorder point and covering the lead time is fine', () => {
    expect(reorderVerdict(base()).status).toBe('OK');
    expect(reorderVerdict(base()).suggestedQty).toBe(0);
  });

  it('below the reorder point orders up to twice the point', () => {
    // position 6, point 10 -> target 20 -> order 14
    expect(reorderVerdict(base({ available: 6 }))).toEqual({ status: 'BELOW_POINT', daysOfCover: null, suggestedQty: 14 });
  });

  it('stock already on order counts, so a pending delivery does not trigger another order', () => {
    expect(reorderVerdict(base({ available: 6, onOrder: 20 })).status).toBe('OK');
    // position 16 > point 10: fine
  });

  it('out of stock is flagged and uses the max level when set', () => {
    expect(reorderVerdict(base({ available: 0, maxStock: 50 }))).toEqual({ status: 'OUT', daysOfCover: null, suggestedQty: 50 });
  });

  it('a fast seller is reordered before it crosses the point: cover shorter than the lead time', () => {
    // 20 on hand, 10/day -> 2 days left, supplier needs 3 -> COVER_LOW; target = 10*(3+7)=100 -> order 80
    const v = reorderVerdict(base({ available: 20, dailySales: 10, reorderPoint: 5 }));
    expect(v.status).toBe('COVER_LOW');
    expect(v.daysOfCover).toBe(2);
    expect(v.suggestedQty).toBe(80);
  });

  it('respects the supplier minimum order and whole units', () => {
    expect(reorderVerdict(base({ available: 9, minOrderQty: 24 })).suggestedQty).toBe(24);
    expect(reorderVerdict(base({ available: 2.5, wholeUnits: true })).suggestedQty).toBe(18); // 20 - 2.5 = 17.5 -> 18
  });

  it('weighed goods keep decimals', () => {
    expect(reorderVerdict(base({ available: 2.5, wholeUnits: false })).suggestedQty).toBe(17.5);
  });

  it('an unused item with no rule is not chased when out of stock', () => {
    expect(reorderVerdict(base({ available: 0, reorderPoint: 0 })).status).toBe('OK');
  });
});

describe('groupBySupplier', () => {
  it('groups lines per supplier, skips zero quantities and puts "no supplier" last', () => {
    const g = groupBySupplier([
      { variantId: 'a', supplierId: null, suggestedQty: 5 },
      { variantId: 'b', supplierId: 's1', suggestedQty: 3 },
      { variantId: 'c', supplierId: 's1', suggestedQty: 0 },
      { variantId: 'd', supplierId: 's2', suggestedQty: 1 },
    ]);
    expect(g.map((x) => [x.supplierId, x.rows.map((r) => r.variantId)])).toEqual([['s1', ['b']], ['s2', ['d']], [null, ['a']]]);
  });
});
