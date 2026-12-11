"use client";

import * as React from "react";
import { FileText, Loader2, Printer, RefreshCw, Search, Wrench, X, XCircle } from "lucide-react";
import { formatNumber } from "@/lib/utils";
import { filterOrders, summarizeOrders, type OrderFilter } from "@/lib/pos-orders";

export type OrderRow = {
  id: string;
  invoiceNumber: string;
  total: number;
  invoiceDate: string;
  status: string;
  paymentMethod?: string;
  payments?: { method: string }[];
  customerName: string;
  itemCount: number;
};

const STATUS_STYLE: Record<string, { bg: string; fg: string }> = {
  COMPLETED: { bg: "rgba(16,185,129,0.14)", fg: "var(--pos-success)" },
  PARTIALLY_REFUNDED: { bg: "var(--pos-warn-bg)", fg: "var(--pos-warn-soft)" },
  REFUNDED: { bg: "rgba(168,85,247,0.16)", fg: "#c084fc" },
  CANCELLED: { bg: "rgba(239,68,68,0.16)", fg: "#f87171" },
  PENDING: { bg: "var(--pos-warn-bg)", fg: "var(--pos-warn-soft)" },
};
const METHOD_COLOR: Record<string, string> = { CASH: "#10b981", CARD: "#3b82f6", QR: "#a855f7", BANK_TRANSFER: "#06b6d4", CHEQUE: "#f59e0b", WALLET: "#ec4899", CUSTOMER_CREDIT: "#f97316" };
const label = (s: string) => s.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
const muted = { color: "var(--pos-muted)" } as const;
const text = { color: "var(--pos-text)" } as const;

/**
 * POS Orders: today's bills at a glance (count, sales, average, split by payment method), find a bill by
 * invoice number / customer, reprint it, void it (manager PIN) or start a warranty claim.
 */
export function PosOrdersPanel({
  orders, loading, viewAll, reprintingId, canClaim, onRefresh, onReprint, onVoid, onClaim,
}: {
  orders: OrderRow[];
  loading: boolean;
  viewAll: boolean;
  reprintingId: string | null;
  canClaim: boolean;
  onRefresh: () => void;
  onReprint: (id: string) => void;
  onVoid: (o: OrderRow) => void;
  onClaim: (id: string) => void;
}) {
  const [query, setQuery] = React.useState("");
  const [filter, setFilter] = React.useState<OrderFilter>("all");

  const summary = React.useMemo(() => summarizeOrders(orders), [orders]);
  const shown = React.useMemo(() => filterOrders(orders, query, filter), [orders, query, filter]);

  return (
    <div className="flex flex-col h-full min-h-0 p-4 gap-3">
      {/* Numbers */}
      <div className="grid gap-2 shrink-0" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}>
        {[
          { k: viewAll ? "Bills today" : "Bills (this counter)", v: String(summary.billCount), sub: summary.refunded ? `${summary.refunded} refunded / voided` : "" },
          { k: "Sales", v: `LKR ${formatNumber(summary.sales)}`, sub: "" },
          { k: "Average bill", v: `LKR ${formatNumber(summary.average)}`, sub: "" },
          { k: "By payment", v: "", sub: "" },
        ].map((x, i) => (
          <div key={x.k} className="rounded-xl px-3.5 py-2.5 border min-w-0" style={{ background: "var(--pos-card)", borderColor: "var(--pos-border)" }}>
            <p className="text-[11px] font-semibold uppercase tracking-wider" style={muted}>{x.k}</p>
            {i < 3 ? (
              <>
                <p className="text-lg font-bold tabular-nums truncate" style={text}>{x.v}</p>
                {x.sub && <p className="text-[11px]" style={{ color: "var(--pos-warn-soft)" }}>{x.sub}</p>}
              </>
            ) : (
              <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-1">
                {summary.byMethod.length === 0 && <span className="text-xs" style={muted}>-</span>}
                {summary.byMethod.slice(0, 4).map((m) => (
                  <span key={m.method} className="text-xs tabular-nums whitespace-nowrap" style={text}>
                    <span style={{ color: METHOD_COLOR[m.method] ?? "#f97316" }}>●</span> {label(m.method)} <b>{formatNumber(m.total)}</b>
                  </span>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Search + filters */}
      <div className="flex items-center gap-2 shrink-0">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4" style={muted} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search invoice number, customer or payment method"
            className="w-full h-11 rounded-lg pl-9 pr-9 text-sm outline-none focus:border-[var(--pos-accent)]"
            style={{ background: "var(--pos-input)", border: "1px solid var(--pos-border)", color: "var(--pos-text)" }}
          />
          {query && (
            <button type="button" onClick={() => setQuery("")} className="absolute right-2 top-1/2 -translate-y-1/2 h-7 w-7 rounded-md flex items-center justify-center hover:bg-white/10" style={muted} aria-label="Clear search">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          {([{ id: "all" as const, label: "All" }, { id: "completed" as const, label: "Completed" }, { id: "refunded" as const, label: "Refunded" }]).map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={filter === f.id}
              onClick={() => setFilter(f.id)}
              className="h-9 px-3.5 rounded-full text-xs font-semibold"
              style={{
                background: filter === f.id ? "rgba(var(--pos-accent-rgb),0.14)" : "transparent",
                color: filter === f.id ? "var(--pos-accent)" : "var(--pos-text-soft)",
                border: `1px solid ${filter === f.id ? "var(--pos-accent)" : "var(--pos-border)"}`,
              }}
            >
              {f.label}
            </button>
          ))}
        </div>
        <button type="button" onClick={onRefresh} className="h-11 w-11 rounded-lg flex items-center justify-center hover:bg-white/10 shrink-0" style={{ border: "1px solid var(--pos-border)", color: "var(--pos-muted)" }} aria-label="Refresh" title="Refresh">
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {/* Table */}
      <div className="flex-1 min-h-0 overflow-y-auto rounded-xl border" style={{ borderColor: "var(--pos-border)", background: "var(--pos-panel)" }}>
        {loading && orders.length === 0 ? (
          <div className="h-full flex items-center justify-center"><Loader2 className="h-6 w-6 animate-spin" style={muted} /></div>
        ) : orders.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-6" style={{ color: "var(--pos-muted-2)" }}>
            <FileText className="h-12 w-12 mb-3 opacity-25" />
            <p className="text-sm font-medium">{viewAll ? "No sales yet today" : "No bills on this counter today"}</p>
            <p className="text-xs mt-1 opacity-80">{viewAll ? "Bills of every counter show up here." : "Bills of the cashiers on this counter show up here."}</p>
          </div>
        ) : shown.length === 0 ? (
          <p className="py-12 text-center text-sm" style={{ color: "var(--pos-muted-2)" }}>No bill matches this search.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="sticky top-0 z-10" style={{ background: "var(--pos-panel)" }}>
              <tr className="text-left text-[11px] uppercase tracking-wider" style={muted}>
                {["Invoice", "Customer", "Items", "Total", "Paid by", "Time", "Status", ""].map((h, i) => (
                  <th key={i} className={`px-3 py-2.5 font-semibold border-b ${h === "Total" || h === "Items" ? "text-right" : ""}`} style={{ borderColor: "var(--pos-border)" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((o) => {
                const st = STATUS_STYLE[o.status] ?? { bg: "var(--pos-input)", fg: "var(--pos-text-soft)" };
                const method = o.payments?.[0]?.method ?? o.paymentMethod ?? "-";
                const canVoid = o.status === "COMPLETED" || o.status === "PARTIALLY_REFUNDED";
                return (
                  <tr key={o.id} className="border-b hover:bg-white/[0.03]" style={{ borderColor: "var(--pos-border)" }}>
                    <td className="px-3 py-2.5 font-mono text-xs font-bold whitespace-nowrap" style={{ color: "var(--pos-accent)" }}>{o.invoiceNumber}</td>
                    <td className="px-3 py-2.5 text-xs max-w-[160px] truncate" style={text}>{o.customerName}</td>
                    <td className="px-3 py-2.5 text-xs text-right tabular-nums" style={muted}>{o.itemCount}</td>
                    <td className="px-3 py-2.5 text-sm text-right font-bold tabular-nums whitespace-nowrap" style={text}>LKR {formatNumber(o.total)}</td>
                    <td className="px-3 py-2.5 text-xs whitespace-nowrap">
                      <span style={{ color: METHOD_COLOR[method] ?? "var(--pos-text-soft)" }}>●</span> <span style={{ color: "var(--pos-text-soft)" }}>{method === "-" ? "-" : label(method)}</span>
                    </td>
                    <td className="px-3 py-2.5 text-xs whitespace-nowrap" style={muted}>{new Date(o.invoiceDate).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</td>
                    <td className="px-3 py-2.5">
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap" style={{ background: st.bg, color: st.fg }}>{label(o.status)}</span>
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center justify-end gap-1.5">
                        <button type="button" onClick={() => onReprint(o.id)} disabled={reprintingId === o.id} className="h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50" style={{ background: "var(--pos-input)", border: "1px solid var(--pos-border)", color: "var(--pos-text)" }}>
                          {reprintingId === o.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Printer className="h-3.5 w-3.5" />}Reprint
                        </button>
                        {canClaim && o.status === "COMPLETED" && (
                          <button type="button" onClick={() => onClaim(o.id)} className="h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5" style={{ background: "var(--pos-input)", border: "1px solid var(--pos-border)", color: "var(--pos-text)" }}>
                            <Wrench className="h-3.5 w-3.5" />Claim
                          </button>
                        )}
                        {canVoid && (
                          <button type="button" onClick={() => onVoid(o)} className="h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5" style={{ background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.35)", color: "#f87171" }}>
                            <XCircle className="h-3.5 w-3.5" />Void
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
      {orders.length >= 50 && <p className="text-[11px] text-center shrink-0" style={muted}>Showing the latest 50 bills. Search by invoice number to find an older one.</p>}
    </div>
  );
}
