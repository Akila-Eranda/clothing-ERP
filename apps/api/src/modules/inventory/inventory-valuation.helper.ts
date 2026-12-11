/**
 * Stock valuation — pure rules, no Nest / Prisma.
 *
 * Value of what is on the shelf at COST (what the shop paid) and at RETAIL (what it would sell for), so the owner
 * sees the money tied up in stock and the margin it holds. Negative stock is not an asset: it is counted, not valued.
 */

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export type ValuationRow = {
  variantId: string;
  productName: string;
  sku: string;
  categoryId: string | null;
  categoryName: string | null;
  quantity: number;
  avgCost: number;
  lastCost: number;
  /** Cost on the product / variant card: the last fallback when the stock row has no cost yet. */
  cardCost: number;
  sellingPrice: number;
};

/** Cost per unit: the weighted average, else the last purchase cost, else the cost on the product card. */
export function unitCostOf(row: Pick<ValuationRow, 'avgCost' | 'lastCost' | 'cardCost'>): number {
  if (row.avgCost > 0) return row.avgCost;
  if (row.lastCost > 0) return row.lastCost;
  return row.cardCost > 0 ? row.cardCost : 0;
}

export type CategoryValuation = {
  categoryId: string | null;
  name: string;
  items: number;
  units: number;
  costValue: number;
  retailValue: number;
  marginPercent: number;
};

export type TopItem = { variantId: string; productName: string; sku: string; units: number; unitCost: number; costValue: number; retailValue: number };

export type ValuationReport = {
  totals: {
    items: number;
    units: number;
    costValue: number;
    retailValue: number;
    potentialMargin: number;
    marginPercent: number;
  };
  byCategory: CategoryValuation[];
  topItems: TopItem[];
  /** Items with negative stock (sold before they were booked in): not valued. */
  negativeItems: number;
  /** Items in stock with no cost anywhere: their cost value is understated. */
  noCostItems: number;
};

export function marginPercent(costValue: number, retailValue: number): number {
  if (!(retailValue > 0)) return 0;
  return Math.round(((retailValue - costValue) / retailValue) * 1000) / 10;
}

export function buildValuation(rows: readonly ValuationRow[], topN = 20): ValuationReport {
  const cats = new Map<string, CategoryValuation>();
  const items: TopItem[] = [];
  let negativeItems = 0;
  let noCostItems = 0;
  let units = 0;
  let cost = 0;
  let retail = 0;
  let count = 0;

  for (const r of rows) {
    if (r.quantity < 0) { negativeItems += 1; continue; }
    if (!(r.quantity > 0)) continue;
    const unitCost = unitCostOf(r);
    if (unitCost <= 0) noCostItems += 1;
    const costValue = r.quantity * unitCost;
    const retailValue = r.quantity * Math.max(0, r.sellingPrice);
    count += 1;
    units += r.quantity;
    cost += costValue;
    retail += retailValue;

    const key = r.categoryId ?? '__none__';
    const c = cats.get(key) ?? { categoryId: r.categoryId, name: r.categoryName ?? 'Uncategorised', items: 0, units: 0, costValue: 0, retailValue: 0, marginPercent: 0 };
    c.items += 1;
    c.units += r.quantity;
    c.costValue += costValue;
    c.retailValue += retailValue;
    cats.set(key, c);

    items.push({ variantId: r.variantId, productName: r.productName, sku: r.sku, units: r.quantity, unitCost: round2(unitCost), costValue: round2(costValue), retailValue: round2(retailValue) });
  }

  const byCategory = [...cats.values()]
    .map((c) => ({
      ...c,
      units: Math.round(c.units * 1000) / 1000,
      costValue: round2(c.costValue),
      retailValue: round2(c.retailValue),
      marginPercent: marginPercent(c.costValue, c.retailValue),
    }))
    .sort((a, b) => b.costValue - a.costValue);

  return {
    totals: {
      items: count,
      units: Math.round(units * 1000) / 1000,
      costValue: round2(cost),
      retailValue: round2(retail),
      potentialMargin: round2(retail - cost),
      marginPercent: marginPercent(cost, retail),
    },
    byCategory,
    topItems: items.sort((a, b) => b.costValue - a.costValue).slice(0, topN),
    negativeItems,
    noCostItems,
  };
}
