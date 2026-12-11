// Run: pnpm --filter ./apps/web test:unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { averageBill, creditUsedPercent, customerInitials, filterCustomers, isBirthdayMonth, lastVisitText } from "./pos-customers.ts";

test("initials: first and last word", () => {
  assert.equal(customerInitials("erand Gankewela"), "EG");
  assert.equal(customerInitials("Akila"), "A");
  assert.equal(customerInitials("  "), "?");
});

test("last visit reads naturally", () => {
  const now = new Date("2026-12-11T12:00:00Z");
  const ago = (d: number) => new Date(now.getTime() - d * 86400000).toISOString();
  assert.equal(lastVisitText(ago(0), now), "Today");
  assert.equal(lastVisitText(ago(1), now), "Yesterday");
  assert.equal(lastVisitText(ago(5), now), "5 days ago");
  assert.equal(lastVisitText(ago(21), now), "3 weeks ago");
  assert.equal(lastVisitText(ago(120), now), "4 months ago");
  assert.equal(lastVisitText(null, now), "No visits yet");
});

test("credit used percent is clamped and zero without a limit", () => {
  assert.equal(creditUsedPercent(5000, 20000), 25);
  assert.equal(creditUsedPercent(30000, 20000), 100);
  assert.equal(creditUsedPercent(100, 0), 0);
});

test("average bill and birthday month", () => {
  assert.equal(averageBill(16035, 25), 641.4);
  assert.equal(averageBill(0, 0), 0);
  assert.equal(isBirthdayMonth("1990-12-15T00:00:00.000Z", new Date(2026, 11, 11)), true);
  assert.equal(isBirthdayMonth("1990-05-15T00:00:00.000Z", new Date(2026, 11, 11)), false);
  assert.equal(isBirthdayMonth(null, new Date()), false);
});

test("filters: owes money / has wallet", () => {
  const rows = [
    { id: "a", creditBalance: 0, walletBalance: 500 },
    { id: "b", creditBalance: 100, walletBalance: 0 },
  ];
  assert.deepEqual(filterCustomers(rows, "owes").map((r) => r.id), ["b"]);
  assert.deepEqual(filterCustomers(rows, "wallet").map((r) => r.id), ["a"]);
  assert.equal(filterCustomers(rows, "all").length, 2);
});
