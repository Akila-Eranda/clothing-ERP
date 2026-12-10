// Run: pnpm --filter ./apps/web test:unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { cashTenderSuggestions } from "./pos-cash-tender.ts";

test("exact first, then the next round notes above the bill", () => {
  assert.deepEqual(cashTenderSuggestions(3450), [3450, 3500, 4000, 5000]);
  assert.deepEqual(cashTenderSuggestions(240), [240, 300, 500, 1000]);
});

test("a bill that is already a round amount offers the next ones up", () => {
  assert.deepEqual(cashTenderSuggestions(1000), [1000, 1100, 1500, 2000]);
});

test("cents are kept on the exact amount", () => {
  assert.deepEqual(cashTenderSuggestions(99.5), [99.5, 100, 500, 1000]);
});

test("large bills still get useful notes", () => {
  assert.deepEqual(cashTenderSuggestions(12340), [12340, 12400, 12500, 13000]);
});

test("no bill falls back to common notes", () => {
  assert.deepEqual(cashTenderSuggestions(0), [500, 1000, 2000, 5000]);
  assert.deepEqual(cashTenderSuggestions(Number.NaN), [500, 1000, 2000, 5000]);
});
