/** Pure helpers for the Reorder screen (kept free of React so they are unit-tested). */

export type ReorderLine = {
  variantId: string;
  productName: string;
  variantName: string;
  sku: string;
  unit: string | null;
  categoryName: string | null;
  onHand: number;
  available: number;
  onOrder: number;
  reorderPoint: number;
  dailySales: number;
  daysOfCover: number | null;
  status: "OUT" | "BELOW_POINT" | "COVER_LOW" | "OK";
  suggestedQty: number;
  supplierId: string | null;
  supplierName: string | null;
  leadTimeDays: number | null;
  minOrderQty: number | null;
  unitCost: number;
};

export function reorderStatusLabel(status: string): string {
  switch (status) {
    case "OUT": return "Out of stock";
    case "COVER_LOW": return "Runs out before delivery";
    case "BELOW_POINT": return "Below reorder point";
    default: return "OK";
  }
}

export type ReorderGroup = { supplierId: string | null; supplierName: string | null; lines: ReorderLine[] };

/** Lines grouped per supplier (one purchase order each); items without a supplier go last. */
export function groupReorderLines(lines: readonly ReorderLine[]): ReorderGroup[] {
  const m = new Map<string, ReorderGroup>();
  for (const l of lines) {
    const k = l.supplierId ?? "__none__";
    const g = m.get(k) ?? { supplierId: l.supplierId, supplierName: l.supplierName, lines: [] };
    g.lines.push(l);
    m.set(k, g);
  }
  return [...m.values()].sort((a, b) => (a.supplierId === null ? 1 : 0) - (b.supplierId === null ? 1 : 0) || (a.supplierName ?? "").localeCompare(b.supplierName ?? ""));
}
