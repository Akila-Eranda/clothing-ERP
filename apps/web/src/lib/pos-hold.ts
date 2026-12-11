/** Pure helpers for the POS "hold bill" flow (label, age, total), kept free of React so they are unit-tested. */

export type HeldLine = { unitPrice: number; quantity: number; discountAmount?: number; discountType?: "percentage" | "fixed" };
export type HeldBillLike = {
  label?: string | null;
  createdAt: string;
  data?: {
    items?: HeldLine[];
    customer?: { name?: string | null } | null;
    discount?: number;
    discountType?: "percentage" | "fixed";
    notes?: string;
  } | null;
};

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Label stored with a new hold: the customer's name when there is one (easy to call out), else the time. */
export function holdLabel(customerName: string | null | undefined, now: Date): string {
  const name = customerName?.trim();
  if (name) return name.slice(0, 40);
  return `Hold ${now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
}

/** What the bill is worth now: line totals less line discounts, less the bill discount (tax is added at checkout). */
export function heldBillTotal(data: HeldBillLike["data"]): number {
  const items = data?.items ?? [];
  let sub = 0;
  for (const i of items) {
    const gross = i.unitPrice * i.quantity;
    const d = i.discountAmount ?? 0;
    const line = i.discountType === "percentage" ? gross * (1 - Math.min(100, Math.max(0, d)) / 100) : gross - Math.max(0, d);
    sub += Math.max(0, line);
  }
  const disc = data?.discount ?? 0;
  const after = data?.discountType === "fixed" ? sub - Math.max(0, disc) : sub * (1 - Math.min(100, Math.max(0, disc)) / 100);
  return round2(Math.max(0, after));
}

export type HeldAge = { text: string; level: "fresh" | "aging" | "stale" };

/**
 * How long ago a bill was held. Held stock is reserved, so an old hold deserves a nudge:
 * under 30 min fresh, under 3 h aging, longer (or another day) stale.
 */
export function heldAge(createdAt: string, now: Date): HeldAge {
  const t = new Date(createdAt).getTime();
  const mins = Math.max(0, Math.floor((now.getTime() - t) / 60000));
  const sameDay = new Date(createdAt).toDateString() === now.toDateString();
  if (!sameDay) {
    const days = Math.max(1, Math.round((now.getTime() - t) / 86400000));
    return { text: days === 1 ? "Yesterday" : `${days} days ago`, level: "stale" };
  }
  if (mins < 1) return { text: "Just now", level: "fresh" };
  if (mins < 60) return { text: `${mins} min ago`, level: mins < 30 ? "fresh" : "aging" };
  const h = Math.floor(mins / 60);
  return { text: `${h} h ${mins % 60} min ago`, level: h < 3 ? "aging" : "stale" };
}

/** Search over label, customer, note and item names; every word must match. */
export function matchesHeldSearch(bill: HeldBillLike & { data?: { items?: { productName?: string; sku?: string }[] } | null }, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = [
    bill.label ?? "",
    bill.data?.customer?.name ?? "",
    bill.data?.notes ?? "",
    ...((bill.data?.items ?? []) as { productName?: string; sku?: string }[]).flatMap((i) => [i.productName ?? "", i.sku ?? ""]),
  ].join(" ").toLowerCase();
  return words.every((w) => hay.includes(w));
}
