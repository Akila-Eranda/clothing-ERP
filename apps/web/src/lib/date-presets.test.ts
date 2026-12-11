// Run: pnpm --filter ./apps/web test:unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { rangeFor } from "./date-presets.ts";

const now = new Date(2026, 11, 11, 15, 30); // 11 Dec 2026

test("today / yesterday / last 7 days", () => {
  assert.deepEqual(rangeFor("today", now), { from: "2026-12-11", to: "2026-12-11" });
  assert.deepEqual(rangeFor("yesterday", now), { from: "2026-12-10", to: "2026-12-10" });
  assert.deepEqual(rangeFor("last7", now), { from: "2026-12-05", to: "2026-12-11" });
});

test("this month and last month", () => {
  assert.deepEqual(rangeFor("month", now), { from: "2026-12-01", to: "2026-12-11" });
  assert.deepEqual(rangeFor("lastMonth", now), { from: "2026-11-01", to: "2026-11-30" });
});

test("crossing a year boundary", () => {
  const jan = new Date(2027, 0, 3);
  assert.deepEqual(rangeFor("last7", jan), { from: "2026-12-28", to: "2027-01-03" });
  assert.deepEqual(rangeFor("lastMonth", jan), { from: "2026-12-01", to: "2026-12-31" });
});
