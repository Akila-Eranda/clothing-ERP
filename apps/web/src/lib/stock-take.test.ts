// Run: pnpm --filter ./apps/web test:unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { filterTakeLines, findScannedLine, formatQty, parseCountInput } from "./stock-take.ts";

const lines = [
  { variantId: "a", productName: "Lux Soap", sku: "LUX1", barcode: "4791234", categoryName: "Soap", systemQty: 10, countedQty: 8, counted: true, variance: -2 },
  { variantId: "b", productName: "Rice 1kg", sku: "RICE1", barcode: "4795678", categoryName: "Grocery", systemQty: 5, countedQty: 5, counted: true, variance: 0 },
  { variantId: "c", productName: "Sugar", sku: "SUG1", barcode: null, categoryName: "Grocery", systemQty: 7, countedQty: null, counted: false, variance: null },
];

test("a scanned barcode or SKU finds exactly one line", () => {
  assert.equal(findScannedLine(lines, "4791234")?.variantId, "a");
  assert.equal(findScannedLine(lines, " sug1 ")?.variantId, "c");
  assert.equal(findScannedLine(lines, "unknown"), null);
  assert.equal(findScannedLine(lines, ""), null);
  const dup = [...lines, { ...lines[0], variantId: "d" }];
  assert.equal(findScannedLine(dup, "4791234"), null); // ambiguous: do not guess
});

test("filters: uncounted / counted / variance and free text", () => {
  assert.deepEqual(filterTakeLines(lines, "uncounted", "").map((l) => l.variantId), ["c"]);
  assert.deepEqual(filterTakeLines(lines, "counted", "").map((l) => l.variantId), ["a", "b"]);
  assert.deepEqual(filterTakeLines(lines, "variance", "").map((l) => l.variantId), ["a"]);
  assert.deepEqual(filterTakeLines(lines, "all", "grocery rice").map((l) => l.variantId), ["b"]);
});

test("quantity text", () => {
  assert.equal(formatQty(5), "5");
  assert.equal(formatQty(2.5), "2.5");
  assert.equal(formatQty(0.1 + 0.2), "0.3");
  assert.equal(formatQty(null), "-");
});

test("counter input: whole numbers and up to 3 decimals only", () => {
  assert.equal(parseCountInput("12"), 12);
  assert.equal(parseCountInput("2,5"), 2.5);
  assert.equal(parseCountInput("0.375"), 0.375);
  assert.equal(parseCountInput(""), null);
  assert.equal(parseCountInput("abc"), null);
  assert.equal(parseCountInput("-3"), null);
  assert.equal(parseCountInput("1.2345"), null);
});
