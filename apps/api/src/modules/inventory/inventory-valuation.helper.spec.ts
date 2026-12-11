import { buildValuation, marginPercent, unitCostOf, type ValuationRow } from './inventory-valuation.helper';

const row = (o: Partial<ValuationRow> = {}): ValuationRow => ({
  variantId: 'v1', productName: 'Rice 1kg', sku: 'R1', categoryId: 'c1', categoryName: 'Grocery',
  quantity: 10, avgCost: 100, lastCost: 90, cardCost: 80, sellingPrice: 150, ...o,
});

describe('unitCostOf', () => {
  it('prefers the average, then the last purchase, then the card cost', () => {
    expect(unitCostOf({ avgCost: 100, lastCost: 90, cardCost: 80 })).toBe(100);
    expect(unitCostOf({ avgCost: 0, lastCost: 90, cardCost: 80 })).toBe(90);
    expect(unitCostOf({ avgCost: 0, lastCost: 0, cardCost: 80 })).toBe(80);
    expect(unitCostOf({ avgCost: 0, lastCost: 0, cardCost: 0 })).toBe(0);
  });
});

describe('marginPercent', () => {
  it('is margin on retail, one decimal', () => {
    expect(marginPercent(100, 150)).toBe(33.3);
    expect(marginPercent(0, 0)).toBe(0);
  });
});

describe('buildValuation', () => {
  it('values stock at cost and retail and sums by category', () => {
    const r = buildValuation([
      row(), // 10 x 100 = 1000 cost, 1500 retail
      row({ variantId: 'v2', productName: 'Soap', sku: 'S1', quantity: 4, avgCost: 50, sellingPrice: 80, categoryId: 'c2', categoryName: 'Household' }), // 200 / 320
    ]);
    expect(r.totals).toEqual({ items: 2, units: 14, costValue: 1200, retailValue: 1820, potentialMargin: 620, marginPercent: 34.1 });
    expect(r.byCategory.map((c) => [c.name, c.costValue, c.retailValue])).toEqual([['Grocery', 1000, 1500], ['Household', 200, 320]]);
    expect(r.topItems[0].productName).toBe('Rice 1kg');
  });

  it('does not value negative stock, and counts it; zero stock is ignored', () => {
    const r = buildValuation([row({ quantity: -3 }), row({ variantId: 'z', quantity: 0 }), row({ variantId: 'ok', quantity: 2 })]);
    expect(r.negativeItems).toBe(1);
    expect(r.totals.items).toBe(1);
    expect(r.totals.costValue).toBe(200);
  });

  it('flags items with no cost anywhere (value understated)', () => {
    const r = buildValuation([row({ avgCost: 0, lastCost: 0, cardCost: 0 })]);
    expect(r.noCostItems).toBe(1);
    expect(r.totals.costValue).toBe(0);
    expect(r.totals.retailValue).toBe(1500);
  });

  it('groups items without a category and keeps weighed quantities', () => {
    const r = buildValuation([row({ categoryId: null, categoryName: null, quantity: 2.375, avgCost: 80, sellingPrice: 120 })]);
    expect(r.byCategory[0].name).toBe('Uncategorised');
    expect(r.totals.units).toBe(2.375);
    expect(r.totals.costValue).toBe(190);
  });

  it('limits the top list', () => {
    const rows = Array.from({ length: 30 }, (_, i) => row({ variantId: `v${i}`, quantity: i + 1 }));
    expect(buildValuation(rows, 5).topItems).toHaveLength(5);
  });
});
