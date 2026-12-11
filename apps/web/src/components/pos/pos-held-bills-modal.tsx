"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { Clock, Loader2, PauseCircle, Play, RefreshCw, Search, Trash2, User, X } from "lucide-react";
import { formatNumber } from "@/lib/utils";
import { heldAge, heldBillTotal, matchesHeldSearch } from "@/lib/pos-hold";

export type HeldBillRow = {
  id: string;
  label?: string | null;
  createdAt: string;
  data: {
    items: { variantId: string; productName: string; sku?: string; unitPrice: number; quantity: number; discountAmount?: number; discountType?: "percentage" | "fixed" }[];
    customer: { name?: string | null; phone?: string | null } | null;
    discount: number;
    discountType: "percentage" | "fixed";
    notes: string;
  };
};

const AGE_STYLE = {
  fresh: { bg: "rgba(16,185,129,0.14)", fg: "var(--pos-success)" },
  aging: { bg: "var(--pos-warn-bg)", fg: "var(--pos-warn-soft)" },
  stale: { bg: "rgba(239,68,68,0.16)", fg: "#f87171" },
} as const;

/**
 * Held (parked) bills: find a bill fast, resume it with one key, hold the current one without losing it.
 * Resuming while the till has a bill on it holds that bill automatically, so nothing is ever lost or blocked.
 */
export function PosHeldBillsModal({
  bills,
  loading,
  currentItems,
  currentTotal,
  onClose,
  onRefresh,
  onHoldCurrent,
  onResume,
  onDelete,
}: {
  bills: HeldBillRow[];
  loading: boolean;
  currentItems: number;
  currentTotal: number;
  onClose: () => void;
  onRefresh: () => void;
  onHoldCurrent: () => void | Promise<void>;
  onResume: (bill: HeldBillRow) => void | Promise<void>;
  onDelete: (id: string) => void | Promise<void>;
}) {
  const [query, setQuery] = React.useState("");
  const [focus, setFocus] = React.useState(0);
  const [confirmId, setConfirmId] = React.useState<string | null>(null);
  const [now, setNow] = React.useState(() => new Date());
  const searchRef = React.useRef<HTMLInputElement>(null);
  const rowRefs = React.useRef<Record<string, HTMLDivElement | null>>({});

  React.useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(t);
  }, []);
  React.useEffect(() => { searchRef.current?.focus(); }, []);

  const list = React.useMemo(() => bills.filter((b) => matchesHeldSearch(b, query)), [bills, query]);
  React.useEffect(() => { setFocus((f) => Math.min(f, Math.max(0, list.length - 1))); setConfirmId(null); }, [list.length, query]);
  React.useEffect(() => {
    const id = list[focus]?.id;
    if (id) rowRefs.current[id]?.scrollIntoView({ block: "nearest" });
  }, [focus, list]);

  const resume = (b: HeldBillRow) => { onClose(); void onResume(b); };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const bill = list[focus];
    if (confirmId) {
      if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); const id = confirmId; setConfirmId(null); void onDelete(id); return; }
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setConfirmId(null); return; }
      return;
    }
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onClose(); return; }
    if (e.key === "ArrowDown") { e.preventDefault(); setFocus((f) => Math.min(list.length - 1, f + 1)); return; }
    if (e.key === "ArrowUp") { e.preventDefault(); setFocus((f) => Math.max(0, f - 1)); return; }
    if (e.key === "Enter" && bill) { e.preventDefault(); e.stopPropagation(); resume(bill); return; }
    // Delete only acts on a bill while the search box is empty (otherwise it edits the text).
    if (e.key === "Delete" && bill && !query) { e.preventDefault(); setConfirmId(bill.id); }
  };

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-6 backdrop-blur-[2px]"
      style={{ background: "var(--pos-overlay)" }}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.14, ease: "easeOut" }}
        role="dialog"
        aria-modal="true"
        aria-label="Held bills"
        data-pos-own-keys="true"
        onKeyDown={onKeyDown}
        className="w-full max-w-[780px] max-h-[min(720px,90vh)] flex flex-col rounded-2xl border overflow-hidden shadow-2xl"
        style={{ background: "var(--pos-panel)", borderColor: "var(--pos-border)" }}
      >
        {/* Header */}
        <div className="flex items-center gap-3 px-5 h-14 border-b shrink-0" style={{ borderColor: "var(--pos-border)" }}>
          <PauseCircle className="h-5 w-5 shrink-0" style={{ color: "var(--pos-warn)" }} />
          <h2 className="text-base font-bold shrink-0" style={{ color: "var(--pos-text)" }}>
            Held bills <span className="font-medium" style={{ color: "var(--pos-muted)" }}>({bills.length})</span>
          </h2>
          <div className="flex-1 min-w-0 flex items-center gap-2 h-9 px-3 rounded-lg" style={{ background: "var(--pos-input)", border: "1px solid var(--pos-border)" }}>
            <Search className="h-4 w-4 shrink-0" style={{ color: "var(--pos-muted)" }} />
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search customer, name, item…"
              className="flex-1 min-w-0 bg-transparent outline-none text-sm"
              style={{ color: "var(--pos-text)" }}
              aria-label="Search held bills"
            />
          </div>
          <button type="button" onClick={onRefresh} className="h-9 w-9 rounded-lg flex items-center justify-center hover:bg-white/10" style={{ color: "var(--pos-muted)" }} aria-label="Refresh" title="Refresh">
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button type="button" onClick={onClose} className="h-9 w-9 rounded-lg flex items-center justify-center hover:bg-white/10" style={{ color: "var(--pos-muted)" }} aria-label="Close (Esc)" title="Close (Esc)">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* The bill on the till right now */}
        {currentItems > 0 && (
          <div className="flex items-center gap-3 px-5 py-2.5 border-b shrink-0" style={{ borderColor: "var(--pos-border)", background: "rgba(var(--pos-accent-rgb),0.08)" }}>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold" style={{ color: "var(--pos-text)" }}>
                Current bill · {currentItems} item{currentItems === 1 ? "" : "s"} · LKR {formatNumber(currentTotal)}
              </p>
              <p className="text-xs" style={{ color: "var(--pos-muted)" }}>Resuming a held bill puts this one on hold automatically.</p>
            </div>
            <button
              type="button"
              onClick={() => { void onHoldCurrent(); }}
              className="h-9 px-4 rounded-lg text-sm font-bold text-white shrink-0"
              style={{ background: "var(--pos-accent)" }}
            >
              Hold current <kbd className="ml-1 text-[11px] opacity-80">F3</kbd>
            </button>
          </div>
        )}

        {/* List */}
        <div className="flex-1 min-h-0 overflow-y-auto">
          {loading && bills.length === 0 ? (
            <div className="flex items-center justify-center py-16"><Loader2 className="h-6 w-6 animate-spin" style={{ color: "var(--pos-muted)" }} /></div>
          ) : bills.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 px-6 text-center" style={{ color: "var(--pos-muted-2)" }}>
              <PauseCircle className="h-12 w-12 mb-3 opacity-25" />
              <p className="text-sm font-medium">No bills on hold</p>
              <p className="text-xs mt-1">Press F3 while serving to park the bill. Its stock stays reserved until you resume or delete it.</p>
            </div>
          ) : list.length === 0 ? (
            <p className="py-12 text-center text-sm" style={{ color: "var(--pos-muted-2)" }}>No held bill matches “{query}”.</p>
          ) : (
            <ul className="p-2 space-y-1.5">
              {list.map((bill, idx) => {
                const items = bill.data?.items ?? [];
                const age = heldAge(bill.createdAt, now);
                const style = AGE_STYLE[age.level];
                const on = idx === focus;
                const confirming = confirmId === bill.id;
                const customer = bill.data?.customer?.name;
                const preview = items.slice(0, 2).map((i) => `${i.productName} ×${i.quantity}`).join(", ") + (items.length > 2 ? ` +${items.length - 2} more` : "");
                return (
                  <li key={bill.id}>
                    <div
                      ref={(el) => { rowRefs.current[bill.id] = el; }}
                      onMouseEnter={() => setFocus(idx)}
                      className="flex items-center gap-3 rounded-xl border px-3 py-2.5"
                      style={{
                        background: on ? "rgba(var(--pos-accent-rgb),0.10)" : "var(--pos-card)",
                        borderColor: on ? "var(--pos-accent)" : "var(--pos-border)",
                      }}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm font-bold truncate" style={{ color: "var(--pos-text)" }}>{bill.label || "Held bill"}</p>
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full" style={{ background: style.bg, color: style.fg }}>
                            <Clock className="h-3 w-3" />{age.text}
                          </span>
                          {customer && bill.label !== customer && (
                            <span className="inline-flex items-center gap-1 text-[11px]" style={{ color: "var(--pos-text-soft)" }}>
                              <User className="h-3 w-3" />{customer}
                            </span>
                          )}
                        </div>
                        <p className="text-xs truncate mt-0.5" style={{ color: "var(--pos-muted)" }}>
                          {items.length} item{items.length === 1 ? "" : "s"} · {preview || "empty"}
                          {bill.data?.notes ? ` · “${bill.data.notes}”` : ""}
                        </p>
                      </div>
                      {confirming ? (
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-xs" style={{ color: "var(--pos-warn-soft)" }}>Delete and release the stock?</span>
                          <button type="button" onClick={() => setConfirmId(null)} className="h-8 px-3 rounded-lg text-xs font-semibold" style={{ border: "1px solid var(--pos-border)", color: "var(--pos-text-soft)" }}>
                            Keep <kbd className="opacity-60">Esc</kbd>
                          </button>
                          <button type="button" onClick={() => { setConfirmId(null); void onDelete(bill.id); }} className="h-8 px-3 rounded-lg text-xs font-bold text-white" style={{ background: "#ef4444" }}>
                            Delete <kbd className="opacity-80">Enter</kbd>
                          </button>
                        </div>
                      ) : (
                        <>
                          <p className="text-base font-bold tabular-nums shrink-0" style={{ color: "var(--pos-text)" }}>LKR {formatNumber(heldBillTotal(bill.data))}</p>
                          <button
                            type="button"
                            onClick={() => setConfirmId(bill.id)}
                            className="h-9 w-9 rounded-lg flex items-center justify-center shrink-0 hover:bg-white/10"
                            style={{ color: "var(--pos-muted)" }}
                            aria-label="Delete held bill"
                            title="Delete (Del)"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => resume(bill)}
                            className="h-9 px-4 rounded-lg flex items-center gap-1.5 text-sm font-bold text-white shrink-0"
                            style={{ background: "var(--pos-success)" }}
                          >
                            <Play className="h-3.5 w-3.5" />Resume
                          </button>
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="px-5 h-10 flex items-center justify-between border-t shrink-0 text-[11px]" style={{ borderColor: "var(--pos-border)", color: "var(--pos-muted)" }}>
          <span>↑ ↓ select · Enter resume · Del delete · Esc close</span>
          <span>Held stock stays reserved</span>
        </div>
      </motion.div>
    </div>
  );
}
