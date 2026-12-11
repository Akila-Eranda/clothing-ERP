// Run: pnpm --filter ./apps/web test:unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { reasonOf, reasonRequired, reasonsFor, withReason } from "./stock-reasons.ts";

test("only stock changes without a document need a reason", () => {
  assert.equal(reasonRequired("DAMAGE"), true);
  assert.equal(reasonRequired("ADJUSTMENT"), true);
  assert.equal(reasonRequired("PURCHASE"), false);
  assert.equal(reasonRequired("RETURN"), false);
});

test("each kind of adjustment has its own reasons, ending with Other", () => {
  assert.ok(reasonsFor("DAMAGE").includes("Expired"));
  assert.ok(reasonsFor("ADJUSTMENT").includes("Counting error"));
  assert.equal(reasonsFor("DAMAGE").at(-1), "Other");
  assert.deepEqual(reasonsFor("PURCHASE"), []);
});

test("the reason leads the note and can be read back", () => {
  assert.equal(withReason("Expired", "two cartons"), "[Expired] two cartons");
  assert.equal(withReason("Expired", ""), "[Expired]");
  assert.equal(withReason(null, " just text "), "just text");
  assert.equal(withReason("", ""), undefined);
  assert.equal(reasonOf("[Expired] two cartons"), "Expired");
  assert.equal(reasonOf("two cartons"), null);
  assert.equal(reasonOf(null), null);
});
