"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { Banknote, Loader2, StopCircle, X, AlertTriangle, Printer } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { formatNumber } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DEFAULT_DENOMINATIONS } from "@/components/cash/denomination-input";
import { useReceiptSettings } from "@/lib/use-receipt-settings";
import { printDayEndReport } from "@/lib/day-end-print";
import { usePosDialogs } from "@/components/pos/pos-dialogs";

const VARIANCE_THRESHOLD = 500;

interface ActiveShift {
  id: string;
  openingCash: number;
  summary?: { expectedCash: number | null; cashSales: number | null; cashExpenses: number | null; cashRefunds: number | null };
  /** Blind cash count: the API hid the drawer figures (cashier counts without seeing the expected amount). */
  blindCount?: boolean;
  /** Other cashiers open on the same counter drawer (names only) and the whole drawer's expected cash. */
  sharedWith?: string[];
  expectedTotal?: number | null;
}

interface PosCashCloseProps {
  onClosed: (result: { needsApproval?: boolean; variance?: number }) => void;
  onCancel: () => void;
}

export function PosCashClose({ onClosed, onCancel }: PosCashCloseProps) {
  const { askConfirm, dialogs } = usePosDialogs();
  const [loading, setLoading] = React.useState(true);
  const [closing, setClosing] = React.useState(false);
  const [active, setActive] = React.useState<ActiveShift | null>(null);
  const [denominations, setDenominations] = React.useState<Record<string, number>>({});
  const [notes, setNotes] = React.useState("");
  const [printAfterClose, setPrintAfterClose] = React.useState(true);
  const [printing, setPrinting] = React.useState(false);
  const { settings: receiptSettings } = useReceiptSettings();

  /** Day-end report for this shift on the thermal printer (58 / 80 mm, same printer as receipts). */
  const printReport = React.useCallback(async (registerId: string) => {
    setPrinting(true);
    try {
      await printDayEndReport({ registerId }, receiptSettings);
    } catch (e: unknown) {
      toast.error((e as Error).message || "Could not print the day-end report");
    } finally {
      setPrinting(false);
    }
  }, [receiptSettings]);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await api.get<ActiveShift | null>("/cash/active");
        if (!cancelled) setActive(res.data ?? null);
      } catch {
        if (!cancelled) setActive(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const actualTotal = React.useMemo(
    () => Object.entries(denominations).reduce((s, [d, q]) => s + parseFloat(d) * (Number(q) || 0), 0),
    [denominations],
  );
  const blind = active?.blindCount === true || (!!active?.summary && active.summary.expectedCash === null);
  const sharedWith = active?.sharedWith ?? [];
  const shared = sharedWith.length > 0;
  // A shared drawer is counted once, as a whole.
  const expected = (shared ? active?.expectedTotal : active?.summary?.expectedCash) ?? 0;
  const variance = !blind && actualTotal > 0 ? Math.round((actualTotal - expected) * 100) / 100 : 0;
  const needsApproval = !blind && Math.abs(variance) > VARIANCE_THRESHOLD;

  const setCount = (denom: number, qty: string) => {
    const n = Math.max(0, parseInt(qty, 10) || 0);
    setDenominations((prev) => ({ ...prev, [String(denom)]: n }));
  };

  const handleClose = React.useCallback(async () => {
    if (!active) return;
    // An empty drawer (all cash dropped / transferred) is a valid count, but must be confirmed so a
    // forgotten count is never submitted as zero.
    if (actualTotal <= 0 && !(await askConfirm({
      title: "Close with an empty drawer?",
      message: "Your count is LKR 0. Only continue if the drawer really is empty (everything dropped or transferred).",
      confirmLabel: "Close the shift",
      danger: true,
    }))) {
      return;
    }
    setClosing(true);
    try {
      const res = await api.post<{ needsApproval?: boolean; variance?: number | null }>(
        `/cash/${active.id}/close`,
        { actualCash: actualTotal, denominations, notes: notes || undefined, ...(shared ? { wholeCounter: true } : {}) },
      );
      const needs = res.data?.needsApproval;
      const serverVariance = res.data?.variance;
      const v = typeof serverVariance === "number" ? serverVariance : blind ? undefined : variance;
      if (needs) {
        toast.warning(
          v === undefined
            ? "Shift closed. The count differs from the system: a manager will review it."
            : `Shift closed — variance LKR ${formatNumber(Math.abs(v))} pending manager approval`,
        );
      } else {
        toast.success(blind ? "Shift closed. Count submitted." : "Cash shift closed successfully");
      }
      if (printAfterClose) await printReport(active.id);
      onClosed({ needsApproval: needs, variance: v });
    } catch (e: unknown) {
      toast.error((e as Error).message || "Failed to close shift");
    } finally {
      setClosing(false);
    }
  }, [active, actualTotal, blind, denominations, notes, variance, onClosed, printAfterClose, printReport]);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // A dialog opened from here (empty-drawer confirm) owns its own Escape / Enter.
      if ((e.target as HTMLElement | null)?.closest?.('[data-pos-own-keys="true"]')) return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onCancel();
        return;
      }
      if ((e.key === "F9" || ((e.ctrlKey || e.metaKey) && e.key === "Enter")) && !closing && actualTotal > 0 && active) {
        e.preventDefault();
        e.stopPropagation();
        void handleClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onCancel, closing, actualTotal, active, handleClose]);

  if (loading) {
    return (
      <div role="dialog" aria-modal="true" aria-label="Close cash shift" className="fixed inset-0 z-[200] flex items-center justify-center" style={{ background: "var(--pos-overlay)" }}>
        <Loader2 className="h-10 w-10 animate-spin" style={{ color: "#ffffff" }} data-pos-on-accent="" />
      </div>
    );
  }

  if (!active) {
    return (
      <div role="dialog" aria-modal="true" aria-label="Close cash shift" className="fixed inset-0 z-[200] flex items-center justify-center p-4" style={{ background: "var(--pos-overlay)" }}>
        <div className="rounded-2xl border p-6 text-center max-w-sm w-full" style={{ background: "var(--pos-panel)", borderColor: "var(--pos-border)" }}>
          <p className="text-white text-sm mb-4">No open cash shift to close.</p>
          <Button onClick={onCancel} className="w-full">Back</Button>
        </div>
      </div>
    );
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Close cash shift" className="fixed inset-0 z-[200] flex items-center justify-center p-4" style={{ background: "var(--pos-overlay)" }}>
      {dialogs}
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
        style={{ background: "var(--pos-panel)", borderColor: "var(--pos-border)" }}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b shrink-0" style={{ borderColor: "var(--pos-border)" }}>
          <div className="flex items-center gap-2">
            <StopCircle className="h-5 w-5" style={{ color: "#ef4444" }} />
            <span className="text-white font-bold">Close Cash Shift</span>
          </div>
          <button type="button" onClick={onCancel} className="p-1 rounded hover:bg-white/10" aria-label="Close">
            <X className="h-4 w-4 text-white/60" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          {shared && (
            <div className="rounded-xl p-3 text-sm" style={{ background: "rgba(59,130,246,0.10)", border: "1px solid rgba(59,130,246,0.35)" }}>
              <p className="text-white font-semibold">Shared drawer</p>
              <p className="text-xs mt-1" style={{ color: "var(--pos-muted)" }}>
                {sharedWith.join(", ")} also sold from this drawer today. Count the whole drawer once: closing ends the shift of
                everyone on this counter, and any difference is recorded on this close.
              </p>
            </div>
          )}
          {blind ? (
            <div className="rounded-xl p-3 text-sm" style={{ background: "var(--pos-card)", border: "1px solid var(--pos-border)" }}>
              <p className="text-white font-semibold">Blind count</p>
              <p className="text-xs mt-1" style={{ color: "var(--pos-muted)" }}>
                Count every note and coin in the drawer and enter the quantities below. The expected amount is not
                shown; the system compares your count after you close, and a manager reviews any difference.
              </p>
            </div>
          ) : (
          <div className="rounded-xl p-3 text-sm space-y-1.5" style={{ background: "var(--pos-card)", border: "1px solid var(--pos-border)" }}>
            {[
              ["Opening float", active.openingCash],
              ["Cash sales", active.summary?.cashSales ?? 0],
              ["Cash out", active.summary?.cashExpenses ?? 0],
              ["Refunds", active.summary?.cashRefunds ?? 0],
            ].map(([label, val]) => (
              <div key={String(label)} className="flex justify-between">
                <span style={{ color: "var(--pos-muted)" }}>{label}</span>
                <span className="text-white font-semibold tabular-nums">LKR {formatNumber(Number(val))}</span>
              </div>
            ))}
            <div className="flex justify-between pt-2 border-t font-bold" style={{ borderColor: "var(--pos-border)" }}>
              <span style={{ color: "var(--pos-success)" }}>{shared ? "Expected in the whole drawer" : "Expected in drawer"}</span>
              <span style={{ color: "var(--pos-success)" }} className="tabular-nums">LKR {formatNumber(expected)}</span>
            </div>
          </div>
          )}

          <div>
            <Label className="text-white/70 text-xs uppercase tracking-wide">Physical count</Label>
            <div className="mt-2 space-y-2">
              {DEFAULT_DENOMINATIONS.map((denom) => {
                const qty = denominations[String(denom)] ?? 0;
                const line = denom * qty;
                return (
                  <div key={denom} className="flex items-center gap-2 text-sm">
                    <span className="w-14 font-mono shrink-0" style={{ color: "var(--pos-muted)" }}>{denom.toLocaleString()}</span>
                    <span style={{ color: "var(--pos-muted-2)" }}>×</span>
                    <Input
                      type="number"
                      min={0}
                      className="h-8 w-20 text-center bg-[var(--pos-input)] border-[var(--pos-border)]"
                      value={qty || ""}
                      placeholder="0"
                      onChange={(e) => setCount(denom, e.target.value)}
                    />
                    <span className="flex-1 text-right font-semibold tabular-nums text-white">
                      {line > 0 ? formatNumber(line) : "—"}
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="flex justify-between mt-3 pt-3 border-t" style={{ borderColor: "var(--pos-border)" }}>
              <span className="text-white font-semibold">Actual total</span>
              <span className="text-lg font-bold tabular-nums" style={{ color: "var(--pos-accent)" }}>LKR {formatNumber(actualTotal)}</span>
            </div>
          </div>

          {!blind && actualTotal > 0 && (
            <div className="rounded-xl p-3 text-sm" style={{ background: variance < 0 ? "rgba(239,68,68,0.1)" : "rgba(16,185,129,0.08)", border: `1px solid ${variance < 0 ? "rgba(239,68,68,0.3)" : "rgba(16,185,129,0.25)"}` }}>
              <div className="flex justify-between">
                <span style={{ color: "var(--pos-muted)" }}>Variance</span>
                <span className="font-bold tabular-nums" style={{ color: variance < 0 ? "#ef4444" : "var(--pos-success)" }}>
                  {variance >= 0 ? "+" : ""}{formatNumber(variance)}
                </span>
              </div>
              {needsApproval && (
                <p className="text-xs mt-2 flex items-center gap-1" style={{ color: "var(--pos-warn)" }}>
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Manager approval required (over LKR {VARIANCE_THRESHOLD})
                </p>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <Label className="text-white/70 text-xs">Notes (optional)</Label>
            <Input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="End of day notes…"
              className="bg-[var(--pos-input)] border-[var(--pos-border)]"
            />
          </div>
        </div>

        <div className="p-5 pt-0 shrink-0 space-y-2">
          <label className="flex items-center gap-2 text-xs text-white/80">
            <input type="checkbox" checked={printAfterClose} onChange={(e) => setPrintAfterClose(e.target.checked)} />
            Print day-end report after closing ({receiptSettings.paperWidth === "58mm" ? "58" : "80"} mm thermal)
          </label>
          {/* Blind count: the server gives the report only after the count is submitted. */}
          {!blind && (
          <Button
            type="button"
            variant="outline"
            onClick={() => void printReport(active.id)}
            disabled={printing || closing}
            className="w-full h-9 gap-2 text-xs"
          >
            {printing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Printer className="h-3.5 w-3.5" />}
            Print current totals (shift stays open)
          </Button>
          )}
          <Button
            onClick={() => void handleClose()}
            variant="danger"
            disabled={closing}
            className="w-full h-11 gap-2 font-bold"
          >
            {closing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Banknote className="h-4 w-4" />}
            Close Shift
          </Button>
          <Button variant="ghost" onClick={onCancel} className="w-full text-white/60 hover:text-white hover:bg-white/5">
            Cancel
          </Button>
        </div>
      </motion.div>
    </div>
  );
}
