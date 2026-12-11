// Run: pnpm --filter ./apps/web test:unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { phoneKey, samePhone } from "./phone-key.ts";

test("every way of writing a Sri Lankan number gives one key", () => {
  for (const p of ["0771234567", "077 123 4567", "+94771234567", "94771234567", "077-123-4567"]) assert.equal(phoneKey(p), "771234567");
});
test("samePhone needs a complete number on both sides", () => {
  assert.equal(samePhone("0771234567", "+94 77 123 4567"), true);
  assert.equal(samePhone("0771234567", "0771234568"), false);
  assert.equal(samePhone("077", "077"), false);
});
