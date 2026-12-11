// Run: pnpm --filter ./apps/web test:unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { filterOrders, orderMethod, summarizeOrders, summarizeVouchers, voucherRemainingPercent } from "./pos-orders.ts";

const orders = [
  { id: "1", invoiceNumber: "INV-1", total: 300, status: "COMPLETED", payments: [{ method: "CARD" }], customerName: "Nimal" },
  { id: "2", invoiceNumber: "INV-2", total: 200, status: "COMPLETED", payments: [{ method: "CASH" }], customerName: "Walk-in" },
  { id: "3", invoiceNumber: "INV-3", total: 500, status: "REFUNDED", payments: [{ method: "CASH" }], customerName: "Kamal" },
  { id: "4", invoiceNumber: "INV-4", total: 100, status: "COMPLETED", paymentMethod: "CASH" },
];

test("summary counts only real sales and splits by method", () => {
  const s = summarizeOrders(orders);
  assert.equal(s.billCount, 3);
  assert.equal(s.refunded, 1);
  assert.equal(s.sales, 600);
  assert.equal(s.average, 200);
  assert.deepEqual(s.byMethod, [{ method: "CARD", total: 300 }, { method: "CASH", total: 300 }].sort((a, b) => b.total - a.total || 0));
});

test("method falls back to the bill's own method", () => {
  assert.equal(orderMethod(orders[3]), "CASH");
  assert.equal(orderMethod({}), "OTHER");
});

test("filter by status and by words (invoice, customer, method)", () => {
  assert.deepEqual(filterOrders(orders, "", "completed").map((o) => o.id), ["1", "2", "4"]);
  assert.deepEqual(filterOrders(orders, "", "refunded").map((o) => o.id), ["3"]);
  assert.deepEqual(filterOrders(orders, "nimal card", "all").map((o) => o.id), ["1"]);
  assert.deepEqual(filterOrders(orders, "inv-2", "all").map((o) => o.id), ["2"]);
  assert.equal(filterOrders(orders, "nobody", "all").length, 0);
});

test("vouchers: remaining share and what is outstanding", () => {
  assert.equal(voucherRemainingPercent({ balance: 250, initialAmount: 1000 }), 25);
  assert.equal(voucherRemainingPercent({ balance: 0, initialAmount: 0 }), 0);
  const s = summarizeVouchers([
    { code: "A", balance: 500, initialAmount: 1000, status: "ACTIVE" },
    { code: "B", balance: 0, initialAmount: 500, status: "REDEEMED" },
    { code: "C", balance: 200, initialAmount: 200, status: "ACTIVE" },
  ]);
  assert.deepEqual(s, { activeCount: 2, outstanding: 700 });
});
