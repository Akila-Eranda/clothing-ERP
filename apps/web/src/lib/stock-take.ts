/** Pure helpers for the Stock Take screen (kept free of React so they are unit-tested). */

export type TakeLine = {
  variantId: string;
  productName: string;
  variantName?: string | null;
  sku?: string | null;
  barcode?: string | null;
  categoryName?: string | null;
  systemQty: number | null;
  countedQty: number | null;
  counted: boolean;
  variance: number | null;
};

export type TakeFilter = "all" | "uncounted" | "counted" | "variance";

const norm = (s: string | null | undefined) => (s ?? "").trim().toLowerCase();

/** The one line a scanned code belongs to (barcode or SKU, exact), else null. */
export function findScannedLine<T extends TakeLine>(lines: readonly T[], code: string): T | null {
  const c = norm(code);
  if (!c) return null;
  const hits = lines.filter((l) => norm(l.barcode) === c || norm(l.sku) === c);
  return hits.length === 1 ? hits[0] : null;
}

function matches(l: TakeLine, words: string[]): boolean {
  if (!words.length) return true;
  const hay = `${l.productName} ${l.variantName ?? ""} ${l.sku ?? ""} ${l.barcode ?? ""} ${l.categoryName ?? ""}`.toLowerCase();
  return words.every((w) => hay.includes(w));
}

export function filterTakeLines<T extends TakeLine>(lines: readonly T[], filter: TakeFilter, query: string): T[] {
  const words = norm(query).split(/\s+/).filter(Boolean);
  return lines.filter((l) => {
    if (filter === "uncounted" && l.counted) return false;
    if (filter === "counted" && !l.counted) return false;
    if (filter === "variance" && !(l.counted && l.variance !== null && Math.abs(l.variance) > 0.0005)) return false;
    return matches(l, words);
  });
}

/** Quantity text for the screen: whole numbers without decimals, weighed goods to 3 places. */
export function formatQty(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "-";
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 1000) / 1000);
}

/** Parse what the counter typed ("12", "2.5", "") — null when it is not a usable quantity. */
export function parseCountInput(raw: string): number | null {
  const t = raw.trim().replace(",", ".");
  if (!/^\d+(\.\d{1,3})?$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) && n <= 1_000_000 ? n : null;
}
