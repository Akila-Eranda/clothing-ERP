// Run: pnpm --filter ./apps/web test:unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { heldAge, heldBillTotal, holdLabel, matchesHeldSearch } from "./pos-hold.ts";

test("label is the customer name, else the time", () => {
  assert.equal(holdLabel("  Nimal Perera ", new Date()), "Nimal Perera");
  assert.match(holdLabel(null, new Date(2026, 11, 11, 14, 5)), /^Hold /);
});

test("total applies line discounts then the bill discount", () => {
  const data = {
    items: [
      { unitPrice: 100, quantity: 2 },
      { unitPrice: 50, quantity: 1, discountAmount: 10, discountType: "percentage" as const },
      { unitPrice: 20, quantity: 1, discountAmount: 5, discountType: "fixed" as const },
    ],
    discount: 10,
    discountType: "percentage" as const,
  };
  // 200 + 45 + 15 = 260, less 10% = 234
  assert.equal(heldBillTotal(data), 234);
  assert.equal(heldBillTotal({ items: [{ unitPrice: 100, quantity: 1 }], discount: 150, discountType: "fixed" }), 0);
  assert.equal(heldBillTotal(null), 0);
});

test("age: fresh, aging, stale, and other days are stale", () => {
  const now = new Date(2026, 11, 11, 15, 0, 0);
  const ago = (min: number) => new Date(now.getTime() - min * 60000).toISOString();
  assert.deepEqual(heldAge(ago(0), now), { text: "Just now", level: "fresh" });
  assert.deepEqual(heldAge(ago(12), now), { text: "12 min ago", level: "fresh" });
  assert.deepEqual(heldAge(ago(45), now), { text: "45 min ago", level: "aging" });
  assert.equal(heldAge(ago(125), now).level, "aging");
  assert.equal(heldAge(ago(200), now).level, "stale");
  assert.deepEqual(heldAge(new Date(2026, 11, 10, 20, 0).toISOString(), now), { text: "Yesterday", level: "stale" });
});

test("search matches label, customer, note and items, all words", () => {
  const bill = { createdAt: "", label: "Hold 10:02", data: { customer: { name: "Nimal" }, notes: "gift wrap", items: [{ productName: "Lux Soap", sku: "LUX1" }] } };
  assert.equal(matchesHeldSearch(bill, "nimal soap"), true);
  assert.equal(matchesHeldSearch(bill, "gift"), true);
  assert.equal(matchesHeldSearch(bill, "nimal rice"), false);
  assert.equal(matchesHeldSearch(bill, "  "), true);
});
