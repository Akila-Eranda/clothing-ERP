/** Pure helpers for the POS Customers screen (kept free of React so they are unit-tested). */

export function customerInitials(name: string | null | undefined): string {
  const parts = String(name ?? "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  const first = parts[0][0] ?? "";
  const last = parts.length > 1 ? parts[parts.length - 1][0] ?? "" : "";
  return (first + last).toUpperCase();
}

/** "Today", "Yesterday", "5 days ago", "3 weeks ago", "4 months ago", or "Never" when there is no date. */
export function lastVisitText(iso: string | null | undefined, now: Date): string {
  if (!iso) return "No visits yet";
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return "No visits yet";
  const days = Math.floor((now.getTime() - t) / 86400000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 14) return `${days} days ago`;
  if (days < 60) return `${Math.floor(days / 7)} weeks ago`;
  if (days < 730) return `${Math.floor(days / 30)} months ago`;
  return `${Math.floor(days / 365)} years ago`;
}

/** Share of the credit limit already used, 0..100 (a customer with no limit shows 0). */
export function creditUsedPercent(balance: number, limit: number): number {
  if (!(limit > 0)) return 0;
  return Math.max(0, Math.min(100, Math.round((balance / limit) * 100)));
}

export function averageBill(totalSpent: number | null | undefined, orders: number | null | undefined): number {
  if (!totalSpent || !orders || orders <= 0) return 0;
  return Math.round((totalSpent / orders) * 100) / 100;
}

/** Birthday in the current month (a nudge to offer a greeting / discount at the till). */
export function isBirthdayMonth(dob: string | null | undefined, now: Date): boolean {
  if (!dob) return false;
  const d = new Date(dob);
  return Number.isFinite(d.getTime()) && d.getUTCMonth() === now.getMonth();
}

export type CustomerFilter = "all" | "owes" | "wallet";

export function filterCustomers<T extends { creditBalance: number; walletBalance: number }>(rows: readonly T[], filter: CustomerFilter): T[] {
  if (filter === "owes") return rows.filter((c) => c.creditBalance > 0.009);
  if (filter === "wallet") return rows.filter((c) => c.walletBalance > 0.009);
  return [...rows];
}
