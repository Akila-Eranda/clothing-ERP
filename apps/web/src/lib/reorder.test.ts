// Run: pnpm --filter ./apps/web test:unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { groupReorderLines, reorderStatusLabel, type ReorderLine } from "./reorder.ts";

const line = (o: Partial<ReorderLine>): ReorderLine => ({
  variantId: "v", productName: "Item", variantName: "", sku: "S", unit: null, categoryName: null, onHand: 0, available: 0, onOrder: 0,
  reorderPoint: 5, dailySales: 0, daysOfCover: null, status: "OUT", suggestedQty: 10, supplierId: null, supplierName: null,
  leadTimeDays: null, minOrderQty: null, unitCost: 0, ...o,
});

test("lines group per supplier, suppliers by name, no-supplier last", () => {
  const g = groupReorderLines([
    line({ variantId: "a", supplierId: null }),
    line({ variantId: "b", supplierId: "s2", supplierName: "Zeta Foods" }),
    line({ variantId: "c", supplierId: "s1", supplierName: "Alpha Traders" }),
    line({ variantId: "d", supplierId: "s1", supplierName: "Alpha Traders" }),
  ]);
  assert.deepEqual(g.map((x) => [x.supplierName, x.lines.map((l) => l.variantId)]), [["Alpha Traders", ["c", "d"]], ["Zeta Foods", ["b"]], [null, ["a"]]]);
});

test("status wording", () => {
  assert.equal(reorderStatusLabel("OUT"), "Out of stock");
  assert.equal(reorderStatusLabel("COVER_LOW"), "Runs out before delivery");
  assert.equal(reorderStatusLabel("BELOW_POINT"), "Below reorder point");
});
