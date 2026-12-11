/** Pure helpers for the POS Orders and Gift Vouchers screens (kept free of React so they are unit-tested). */

export type OrderLike = {
  id: string;
  invoiceNumber: string;
  total: number;
  status: string;
  paymentMethod?: string;
  payments?: { method: string }[];
  customerName?: string;
};

/** Statuses that did not bring money in (voided / refunded / cancelled bills are not "sales"). */
const NOT_SALES = new Set(["REFUNDED", "CANCELLED", "VOIDED"]);

export function orderMethod(o: Pick<OrderLike, "payments" | "paymentMethod">): string {
  return o.payments?.[0]?.method ?? o.paymentMethod ?? "OTHER";
}

export function summarizeOrders(orders: readonly OrderLike[]) {
  let sales = 0;
  let billCount = 0;
  let refunded = 0;
  const byMethod = new Map<string, number>();
  for (const o of orders) {
    if (NOT_SALES.has(o.status)) { refunded += 1; continue; }
    billCount += 1;
    sales += o.total;
    byMethod.set(orderMethod(o), (byMethod.get(orderMethod(o)) ?? 0) + o.total);
  }
  return {
    billCount,
    refunded,
    sales: Math.round(sales * 100) / 100,
    average: billCount ? Math.round((sales / billCount) * 100) / 100 : 0,
    byMethod: [...byMethod.entries()].map(([method, total]) => ({ method, total: Math.round(total * 100) / 100 })).sort((a, b) => b.total - a.total),
  };
}

export type OrderFilter = "all" | "completed" | "refunded";

export function filterOrders<T extends OrderLike>(orders: readonly T[], query: string, filter: OrderFilter): T[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return orders.filter((o) => {
    if (filter === "completed" && NOT_SALES.has(o.status)) return false;
    if (filter === "refunded" && !NOT_SALES.has(o.status) && o.status !== "PARTIALLY_REFUNDED") return false;
    if (!words.length) return true;
    const hay = `${o.invoiceNumber} ${o.customerName ?? ""} ${orderMethod(o)}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

export type VoucherLike = { code: string; balance: number; initialAmount: number; status: string };

/** Share of a voucher still unspent, 0..100. */
export function voucherRemainingPercent(v: Pick<VoucherLike, "balance" | "initialAmount">): number {
  if (!(v.initialAmount > 0)) return 0;
  return Math.max(0, Math.min(100, Math.round((v.balance / v.initialAmount) * 100)));
}

export function summarizeVouchers(vouchers: readonly VoucherLike[]) {
  const active = vouchers.filter((v) => v.status === "ACTIVE" && v.balance > 0.009);
  return {
    activeCount: active.length,
    outstanding: Math.round(active.reduce((s, v) => s + v.balance, 0) * 100) / 100,
  };
}

/** The usual amounts a till issues: tap one instead of typing. */
export const VOUCHER_PRESETS = [500, 1000, 2000, 5000] as const;
