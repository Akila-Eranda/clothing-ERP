"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight, Loader2, RefreshCw, Receipt } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { formatNumber } from "@/lib/utils";
import { parseApiList } from "@/lib/parse-api-list";
import { businessDay } from "@/lib/business-day";

type Summary = {
  date: string;
  totalSales: number;
  totalRevenue: number;
  totalTax: number;
  totalDiscount: number;
  totalItems: number;
  byPaymentMethod: Record<string, number>;
  openingBalance?: number;
  income?: number;
  expenses?: number;
  cashExpenses?: number;
  supplierPayments?: number;
  cashSupplierPayments?: number;
  netIncome?: number;
  shift?: {
    id: string;
    scoped: boolean;
    status: string;
    openingTime: string;
    closingTime: string | null;
    shiftOpen: boolean;
  } | null;
  cash?: {
    openingFloat: number;
    cashSalesNet: number | null;
    cashExpenses: number;
    cashSupplierPayments: number;
    cashOut: number;
    refunds: number;
    expectedInDrawer: number | null;
  };
};

type ActiveShift = {
  id?: string;
  status?: string;
  openingCash?: number;
  openingTime?: string;
  summary?: {
    expectedCash: number | null;
    cashSales: number;
    cashExpenses: number;
    cashRefunds: number;
    openingCash?: number;
  };
};

type SaleRow = {
  id: string;
  invoiceNumber: string;
  total: number;
  invoiceDate: string;
  status: string;
  paymentMethod?: string;
  customer?: { firstName?: string; lastName?: string | null; phone?: string } | null;
  payments?: { method: string }[];
  _count?: { items: number };
};

export function PosSalesReportPanel({
  onBack: _onBack,
  viewAll = false,
  onOpenSale,
}: {
  onBack: () => void;
  viewAll?: boolean;
  onOpenSale?: (saleId: string) => void;
}) {
  const today = businessDay();
  const [date, setDate] = React.useState(today);
  const [loading, setLoading] = React.useState(true);
  const [summary, setSummary] = React.useState<Summary | null>(null);
  const [sales, setSales] = React.useState<SaleRow[]>([]);
  const [activeShift, setActiveShift] = React.useState<ActiveShift | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const [sumR, salesR, activeR] = await Promise.all([
        api.get<Summary>(`/pos/summary?date=${encodeURIComponent(date)}`),
        api.get<{ data?: SaleRow[] }>(`/pos/sales?limit=100&date=${encodeURIComponent(date)}`),
        api.get<ActiveShift | null>("/cash/active").catch(() => ({ data: null })),
      ]);
      setSummary(sumR.data ?? null);
      setSales(parseApiList(salesR.data));
      setActiveShift(activeR.data ?? null);
    } catch (e: unknown) {
      toast.error((e as Error).message ?? "Failed to load sales report");
    } finally {
      setLoading(false);
    }
  }, [date]);

  React.useEffect(() => {
    void load();
    const timer = setInterval(() => { void load(); }, 20000);
    return () => clearInterval(timer);
  }, [load]);

  const income = summary?.income ?? summary?.totalRevenue ?? 0;
  const expenses = summary?.expenses ?? 0;
  const supplierPayments = summary?.supplierPayments ?? 0;
  const openingBalance = summary?.openingBalance ?? summary?.cash?.openingFloat ?? activeShift?.openingCash ?? 0;
  const netIncome = summary?.netIncome ?? income - expenses;
  // Blind cash count: the API hides drawer figures from cashiers (null instead of a number).
  const drawerHidden = activeShift?.summary?.expectedCash === null || summary?.cash?.expectedInDrawer === null;
  const liveDrawer =
    activeShift?.status === "OPEN"
      ? (activeShift.summary?.expectedCash ?? summary?.cash?.expectedInDrawer ?? 0)
      : (summary?.cash?.expectedInDrawer ?? 0);
  const shiftLabel = summary?.shift?.scoped
    ? summary.shift.shiftOpen
      ? "Current shift (open)"
      : "Closed shift"
    : "No shift — calendar day";
  const shiftTime =
    summary?.shift?.openingTime
      ? `${new Date(summary.shift.openingTime).toLocaleTimeString("en-LK", { hour: "2-digit", minute: "2-digit" })} → ${
          summary.shift.closingTime
            ? new Date(summary.shift.closingTime).toLocaleTimeString("en-LK", { hour: "2-digit", minute: "2-digit" })
            : "now"
        }`
      : null;
  const avgBill = summary && summary.totalSales > 0
    ? income / summary.totalSales
    : 0;

  const payMethods = Object.entries(summary?.byPaymentMethod ?? {}).sort((a, b) => b[1] - a[1]);

  const shiftDay = (delta: number) => {
    const d = new Date(`${date}T12:00:00`);
    d.setDate(d.getDate() + delta);
    const next = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    if (next <= today) setDate(next);
  };
  const yesterday = (() => {
    const d = new Date(`${today}T12:00:00`);
    d.setDate(d.getDate() - 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  })();
  const payTotal = payMethods.reduce((s, [, a]) => s + a, 0);
  const METHOD_COLOR: Record<string, string> = { CASH: "#10b981", CARD: "#3b82f6", QR: "#a855f7", BANK_TRANSFER: "#06b6d4", CHEQUE: "#f59e0b", WALLET: "#ec4899", CUSTOMER_CREDIT: "#f97316" };
  const label = (m: string) => m.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
  const muted = { color: "var(--pos-muted)" } as const;
  const text = { color: "var(--pos-text)" } as const;
  const card = { background: "var(--pos-card)", borderColor: "var(--pos-border)" } as const;

  return (
    <div className="flex flex-col h-full min-h-0 p-4 gap-3">
      {/* Day + shift */}
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <div className="flex items-center rounded-lg overflow-hidden" style={{ border: "1px solid var(--pos-border)", background: "var(--pos-input)" }}>
          <button type="button" onClick={() => shiftDay(-1)} className="h-11 w-10 flex items-center justify-center hover:bg-white/10" style={muted} aria-label="Previous day"><ChevronLeft className="h-4 w-4" /></button>
          <input
            type="date"
            value={date}
            max={today}
            onChange={(e) => e.target.value && setDate(e.target.value)}
            aria-label="Report date"
            className="h-11 px-2 bg-transparent text-sm outline-none"
            style={text}
          />
          <button type="button" onClick={() => shiftDay(1)} disabled={date >= today} className="h-11 w-10 flex items-center justify-center hover:bg-white/10 disabled:opacity-30" style={muted} aria-label="Next day"><ChevronRight className="h-4 w-4" /></button>
        </div>
        {([{ id: today, label: "Today" }, { id: yesterday, label: "Yesterday" }]).map((c) => (
          <button
            key={c.label}
            type="button"
            aria-pressed={date === c.id}
            onClick={() => setDate(c.id)}
            className="h-9 px-3.5 rounded-full text-xs font-semibold"
            style={{
              background: date === c.id ? "rgba(var(--pos-accent-rgb),0.14)" : "transparent",
              color: date === c.id ? "var(--pos-accent)" : "var(--pos-text-soft)",
              border: `1px solid ${date === c.id ? "var(--pos-accent)" : "var(--pos-border)"}`,
            }}
          >
            {c.label}
          </button>
        ))}
        <div className="ml-auto flex items-center gap-3 text-xs" style={muted}>
          <span>{shiftLabel}{shiftTime ? ` · ${shiftTime}` : ""}</span>
          {!viewAll && <span className="px-2 py-0.5 rounded-full font-semibold" style={{ background: "var(--pos-warn-bg)", color: "var(--pos-warn-soft)" }}>Your sales only</span>}
          <button type="button" onClick={() => void load()} className="h-9 w-9 rounded-lg flex items-center justify-center hover:bg-white/10" style={{ border: "1px solid var(--pos-border)" }} aria-label="Refresh" title="Refresh (updates every 20 s)">
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {loading && !summary ? (
        <div className="flex-1 flex items-center justify-center"><Loader2 className="h-6 w-6 animate-spin" style={muted} /></div>
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-0.5">
          {/* Hero numbers */}
          <div className="grid gap-3" style={{ gridTemplateColumns: "minmax(0,1.3fr) repeat(3, minmax(0,1fr))" }}>
            <div className="rounded-xl border p-4" style={{ background: "rgba(var(--pos-accent-rgb),0.08)", borderColor: "var(--pos-accent)" }}>
              <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--pos-accent)" }}>Cash in the drawer</p>
              <p className="text-3xl font-black tabular-nums mt-1" style={text}>{drawerHidden ? "Hidden" : `LKR ${formatNumber(liveDrawer)}`}</p>
              <p className="text-[11px] mt-1" style={muted}>{drawerHidden ? "Blind cash count: count the drawer when you close." : "Expected, from this shift's movements"}</p>
            </div>
            {[
              { k: "Sales", v: `LKR ${formatNumber(income)}`, sub: `${summary?.totalSales ?? 0} bills · ${summary?.totalItems ?? 0} items` },
              { k: "Average bill", v: `LKR ${formatNumber(avgBill)}`, sub: `Tax ${formatNumber(summary?.totalTax ?? 0)} · Discounts ${formatNumber(summary?.totalDiscount ?? 0)}` },
              { k: "Net (sales - expenses)", v: `LKR ${formatNumber(netIncome)}`, sub: "", tone: netIncome >= 0 ? "var(--pos-success)" : "#f87171" },
            ].map((x) => (
              <div key={x.k} className="rounded-xl border p-4" style={card}>
                <p className="text-[11px] font-semibold uppercase tracking-wider" style={muted}>{x.k}</p>
                <p className="text-xl font-bold tabular-nums mt-1 truncate" style={{ color: x.tone ?? "var(--pos-text)" }}>{x.v}</p>
                {x.sub && <p className="text-[11px] mt-1" style={muted}>{x.sub}</p>}
              </div>
            ))}
          </div>

          <div className="grid gap-3" style={{ gridTemplateColumns: "minmax(260px,320px) minmax(0,1fr)" }}>
            <div className="space-y-3">
              {/* Payment mix */}
              <div className="rounded-xl border p-4" style={card}>
                <p className="text-xs font-bold uppercase tracking-wider mb-3" style={muted}>Payment mix</p>
                {payMethods.length === 0 ? (
                  <p className="text-xs" style={{ color: "var(--pos-muted-2)" }}>No payments yet</p>
                ) : (
                  <ul className="space-y-2.5">
                    {payMethods.map(([method, amt]) => {
                      const pct = payTotal > 0 ? Math.round((amt / payTotal) * 100) : 0;
                      return (
                        <li key={method}>
                          <div className="flex justify-between text-xs">
                            <span style={{ color: "var(--pos-text-soft)" }}>{label(method)}</span>
                            <span className="font-bold tabular-nums" style={text}>LKR {formatNumber(amt)} <span className="font-normal" style={muted}>· {pct}%</span></span>
                          </div>
                          <div className="mt-1 h-1.5 rounded-full overflow-hidden" style={{ background: "var(--pos-input)" }}>
                            <div className="h-full rounded-full" style={{ width: `${pct}%`, background: METHOD_COLOR[method] ?? "#f97316" }} />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {/* Money out + drawer movement */}
              <div className="rounded-xl border p-4" style={card}>
                <p className="text-xs font-bold uppercase tracking-wider mb-3" style={muted}>Drawer movement</p>
                <dl className="space-y-1.5 text-xs">
                  {[
                    { k: "Opening float", v: formatNumber(openingBalance), tone: undefined },
                    { k: "Cash sales", v: summary?.cash?.cashSalesNet == null ? "-" : formatNumber(summary.cash.cashSalesNet), tone: undefined },
                    { k: "Cash expenses", v: formatNumber(summary?.cashExpenses ?? 0), tone: "var(--pos-warn-soft)" },
                    { k: "Supplier payments (cash)", v: formatNumber(summary?.cashSupplierPayments ?? 0), tone: "var(--pos-warn-soft)" },
                    { k: "Other cash out", v: formatNumber(summary?.cash?.cashOut ?? 0), tone: "var(--pos-warn-soft)" },
                    { k: "Refunds", v: formatNumber(summary?.cash?.refunds ?? 0), tone: "var(--pos-warn-soft)" },
                  ].map((r) => (
                    <div key={r.k} className="flex justify-between">
                      <dt style={muted}>{r.k}</dt>
                      <dd className="tabular-nums font-semibold" style={{ color: r.tone ?? "var(--pos-text)" }}>{r.v}</dd>
                    </div>
                  ))}
                  <div className="flex justify-between pt-2 mt-1 border-t" style={{ borderColor: "var(--pos-border)" }}>
                    <dt style={muted}>All expenses / supplier paid</dt>
                    <dd className="tabular-nums font-semibold" style={text}>{formatNumber(expenses)} / {formatNumber(supplierPayments)}</dd>
                  </div>
                </dl>
              </div>
            </div>

            {/* Bills */}
            <div className="rounded-xl border overflow-hidden flex flex-col min-h-[300px]" style={card}>
              <div className="px-4 py-2.5 border-b flex items-center justify-between" style={{ borderColor: "var(--pos-border)" }}>
                <p className="text-xs font-bold uppercase tracking-wider" style={muted}>Bills</p>
                <span className="text-[11px]" style={muted}>{sales.length}{sales.length >= 100 ? "+" : ""} shown{onOpenSale ? " · click a bill to reprint" : ""}</span>
              </div>
              {sales.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center py-10" style={{ color: "var(--pos-muted-2)" }}>
                  <Receipt className="h-10 w-10 mb-2 opacity-30" />
                  <p className="text-sm">{viewAll ? "No sales this day" : "No bills by you this day"}</p>
                </div>
              ) : (
                <div className="overflow-y-auto flex-1">
                  <table className="w-full text-xs">
                    <thead className="sticky top-0" style={{ background: "var(--pos-card)" }}>
                      <tr className="text-left uppercase tracking-wider text-[11px]" style={muted}>
                        <th className="px-3 py-2 font-semibold">Invoice</th>
                        <th className="px-3 py-2 font-semibold">Customer</th>
                        <th className="px-3 py-2 font-semibold">Paid by</th>
                        <th className="px-3 py-2 font-semibold text-right">Total</th>
                        <th className="px-3 py-2 font-semibold text-right">Time</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sales.map((s) => {
                        const cust = s.customer
                          ? `${s.customer.firstName ?? ""} ${s.customer.lastName ?? ""}`.trim() || s.customer.phone || "-"
                          : "Walk-in";
                        const pay = s.payments?.[0]?.method ?? s.paymentMethod ?? "";
                        const voided = s.status === "REFUNDED" || s.status === "CANCELLED";
                        return (
                          <tr
                            key={s.id}
                            onClick={() => onOpenSale?.(s.id)}
                            className={`border-t ${onOpenSale ? "cursor-pointer hover:bg-white/5" : ""}`}
                            style={{ borderColor: "var(--pos-border)", opacity: voided ? 0.55 : 1 }}
                          >
                            <td className="px-3 py-2 font-mono font-semibold whitespace-nowrap" style={{ color: "var(--pos-accent)" }}>
                              {s.invoiceNumber}{voided && <span className="ml-1.5 text-[10px] font-bold" style={{ color: "#c084fc" }}>{label(s.status)}</span>}
                            </td>
                            <td className="px-3 py-2 truncate max-w-[140px]" style={{ color: "var(--pos-text-soft)" }}>{cust}</td>
                            <td className="px-3 py-2 whitespace-nowrap" style={{ color: "var(--pos-text-soft)" }}>
                              {pay && <span style={{ color: METHOD_COLOR[pay] ?? "var(--pos-muted)" }}>● </span>}{pay ? label(pay) : "-"}
                            </td>
                            <td className="px-3 py-2 text-right font-bold tabular-nums whitespace-nowrap" style={text}>LKR {formatNumber(s.total)}</td>
                            <td className="px-3 py-2 text-right whitespace-nowrap" style={muted}>
                              {new Date(s.invoiceDate).toLocaleTimeString("en-LK", { hour: "2-digit", minute: "2-digit" })}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
