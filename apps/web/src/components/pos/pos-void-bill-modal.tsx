"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { AlertTriangle, CheckCircle2, Loader2, X, XCircle } from "lucide-react";
import { api } from "@/lib/api";
import { ManagerApprovalCancelled, withManagerApproval } from "@/lib/cash-approval";
import { formatNumber } from "@/lib/utils";

type SaleDetail = {
  invoiceNumber: string;
  total: number;
  changeDue?: number;
  status?: string;
  items: { productName: string; variantName?: string; quantity: number; total: number; variantId?: string | null }[];
  payments?: { method: string; amount: number }[];
};

const REASONS = ["Wrong item or price", "Customer cancelled", "Cashier mistake", "Duplicate bill", "Other"] as const;
const METHOD_LABEL: Record<string, string> = {
  CASH: "Cash", CARD: "Card", QR: "QR", BANK_TRANSFER: "Bank transfer", CHEQUE: "Cheque", WALLET: "Wallet",
  CUSTOMER_CREDIT: "Customer credit", GIFT_VOUCHER: "Gift voucher",
};
const label = (m: string) => METHOD_LABEL[m] ?? m.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());

/**
 * Void a bill: see exactly what is returned and where the money goes, pick a reason, confirm once.
 * The API is idempotent on `clientRequestId`, so a retry after a timeout can never refund twice.
 */
export function PosVoidBillModal({
  saleId,
  invoiceNumber,
  customerName,
  clientRequestId,
  onClose,
  onVoided,
}: {
  saleId: string;
  invoiceNumber: string;
  customerName?: string;
  clientRequestId: string;
  onClose: () => void;
  onVoided: () => void;
}) {
  const [detail, setDetail] = React.useState<SaleDetail | null>(null);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [reason, setReason] = React.useState<(typeof REASONS)[number] | "">("");
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState<{ returnNumber: string; refundAmount: number } | null>(null);
  const noteRef = React.useRef<HTMLTextAreaElement>(null);

  React.useEffect(() => {
    let cancelled = false;
    api.get<SaleDetail>(`/pos/sales/${saleId}`)
      .then((r) => { if (!cancelled) setDetail(r.data); })
      .catch((e: unknown) => { if (!cancelled) setLoadError((e as Error).message ?? "Could not load the bill"); });
    return () => { cancelled = true; };
  }, [saleId]);

  const fullReason = [reason, note.trim()].filter(Boolean).join(": ");
  const reasonOk = reason !== "" && (reason !== "Other" || note.trim().length >= 5) && fullReason.length >= 5;
  const demoLines = (detail?.items ?? []).filter((i) => !i.variantId);
  const cashNet = Math.max(0, (detail?.payments ?? []).filter((p) => p.method === "CASH").reduce((s, p) => s + p.amount, 0) - (detail?.changeDue ?? 0));
  const others = (detail?.payments ?? []).filter((p) => p.method !== "CASH" && p.amount > 0);

  const confirm = async () => {
    if (!reasonOk || busy || !detail) return;
    setBusy(true);
    setError(null);
    try {
      // A manager / admin types THEIR OWN PIN (the approval dialog always asks, even on a manager's terminal).
      const res = await withManagerApproval(`Void bill ${invoiceNumber}`, (headers) =>
        api.post<{ void: { returnNumber: string; refundAmount: number } }>(
          `/returns/sales/${saleId}/void`,
          { reason: fullReason.slice(0, 300), clientRequestId },
          headers ? { headers } : undefined,
        ));
      setDone({ returnNumber: res.data.void.returnNumber, refundAmount: res.data.void.refundAmount });
      onVoided();
    } catch (e: unknown) {
      // Cancelling the PIN dialog is a normal "not now": nothing was changed, stay on this screen.
      setError(e instanceof ManagerApprovalCancelled ? "Not voided: a manager or admin PIN is needed to void a bill." : ((e as Error).message ?? "Failed to void the bill"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-4 backdrop-blur-[2px]"
      style={{ background: "var(--pos-overlay)" }}
      onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.14, ease: "easeOut" }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pos-void-title"
        data-pos-own-keys="true"
        onKeyDown={(e) => {
          if (e.key === "Escape" && !busy) { e.preventDefault(); e.stopPropagation(); onClose(); }
          else if (e.key === "Enter" && !done && (e.target as HTMLElement).tagName !== "TEXTAREA" && (e.target as HTMLElement).tagName !== "BUTTON") {
            e.preventDefault(); void confirm();
          }
        }}
        className="w-full max-w-[520px] max-h-[92vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden"
        style={{ background: "var(--pos-panel)", borderColor: "var(--pos-border)" }}
      >
        <div className="flex items-center gap-3 px-5 h-16 border-b shrink-0" style={{ borderColor: "var(--pos-border)" }}>
          <div className="h-9 w-9 rounded-lg flex items-center justify-center shrink-0" style={{ background: "rgba(239,68,68,0.14)" }}>
            <XCircle className="h-4 w-4" style={{ color: "#ef4444" }} />
          </div>
          <div className="min-w-0 flex-1">
            <h2 id="pos-void-title" className="text-base font-bold leading-tight" style={{ color: "var(--pos-text)" }}>Void bill {invoiceNumber}</h2>
            <p className="text-xs truncate" style={{ color: "var(--pos-muted)" }}>{customerName || "Walk-in customer"}</p>
          </div>
          <button type="button" onClick={onClose} disabled={busy} className="h-8 w-8 rounded-md flex items-center justify-center hover:bg-white/10 disabled:opacity-40" style={{ color: "var(--pos-muted)" }} aria-label="Close (Esc)">
            <X className="h-4 w-4" />
          </button>
        </div>

        {done ? (
          <div className="px-5 py-8 text-center space-y-3">
            <CheckCircle2 className="h-12 w-12 mx-auto" style={{ color: "var(--pos-success)" }} />
            <p className="text-lg font-bold" style={{ color: "var(--pos-text)" }}>Bill voided</p>
            <p className="text-sm" style={{ color: "var(--pos-muted)" }}>
              {done.returnNumber} · refund <span className="font-bold" style={{ color: "var(--pos-text)" }}>LKR {formatNumber(done.refundAmount)}</span> sent back to the original payment.
            </p>
            <button type="button" autoFocus onClick={onClose} className="h-11 px-8 rounded-lg text-sm font-bold text-white" style={{ background: "var(--pos-accent)" }}>Done</button>
          </div>
        ) : (
          <>
            <div className="px-5 py-4 space-y-4 overflow-y-auto">
              {loadError ? (
                <p className="text-sm" style={{ color: "#f87171" }}>{loadError}</p>
              ) : !detail ? (
                <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin" style={{ color: "var(--pos-muted)" }} /></div>
              ) : (
                <>
                  <div className="rounded-xl border overflow-hidden" style={{ borderColor: "var(--pos-border)" }}>
                    <ul className="max-h-40 overflow-y-auto divide-y" style={{ borderColor: "var(--pos-border)" }}>
                      {detail.items.map((i, idx) => (
                        <li key={idx} className="flex justify-between gap-3 px-3 py-2 text-sm" style={{ borderColor: "var(--pos-border)" }}>
                          <span className="truncate" style={{ color: "var(--pos-text-soft)" }}>{i.productName}{i.variantName ? ` · ${i.variantName}` : ""} × {i.quantity}</span>
                          <span className="tabular-nums shrink-0" style={{ color: "var(--pos-text)" }}>{formatNumber(i.total)}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="flex justify-between px-3 py-2.5 border-t font-bold" style={{ borderColor: "var(--pos-border)", background: "var(--pos-elevated)", color: "var(--pos-text)" }}>
                      <span>Bill total</span><span className="tabular-nums">LKR {formatNumber(detail.total)}</span>
                    </div>
                  </div>

                  <div className="text-sm space-y-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--pos-muted)" }}>The customer gets back</p>
                    {cashNet > 0.009 && <p style={{ color: "var(--pos-text-soft)" }}>Cash <span className="font-semibold" style={{ color: "var(--pos-text)" }}>LKR {formatNumber(cashNet)}</span> · paid out of this cash drawer</p>}
                    {others.map((p, i) => (
                      <p key={i} style={{ color: "var(--pos-text-soft)" }}>{label(p.method)} <span className="font-semibold" style={{ color: "var(--pos-text)" }}>LKR {formatNumber(p.amount)}</span> · back to the original payment</p>
                    ))}
                    <p className="text-xs pt-1" style={{ color: "var(--pos-muted)" }}>Stock goes back on the shelf. Anything already returned is not refunded twice.</p>
                  </div>

                  {demoLines.length > 0 && (
                    <p className="text-xs rounded-lg px-3 py-2" style={{ background: "rgba(var(--pos-accent-rgb),0.10)", color: "var(--pos-text-soft)" }}>
                      Demo items ({demoLines.map((l) => l.productName).join(", ")}) are refunded in money only; they have no stock.
                    </p>
                  )}

                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider mb-1.5" style={{ color: "var(--pos-muted)" }}>Reason</p>
                    <div className="flex flex-wrap gap-1.5">
                      {REASONS.map((r) => (
                        <button
                          key={r}
                          type="button"
                          aria-pressed={reason === r}
                          onClick={() => { setReason(r); if (r === "Other") window.setTimeout(() => noteRef.current?.focus(), 0); }}
                          className="h-9 px-3 rounded-lg text-xs font-semibold"
                          style={{
                            background: reason === r ? "rgba(var(--pos-accent-rgb),0.14)" : "var(--pos-input)",
                            color: reason === r ? "var(--pos-accent)" : "var(--pos-text-soft)",
                            border: `1px solid ${reason === r ? "var(--pos-accent)" : "var(--pos-border)"}`,
                          }}
                        >
                          {r}
                        </button>
                      ))}
                    </div>
                    <textarea
                      ref={noteRef}
                      value={note}
                      onChange={(e) => setNote(e.target.value.slice(0, 200))}
                      rows={2}
                      placeholder={reason === "Other" ? "Say why (at least 5 characters)" : "Add a note (optional)"}
                      className="mt-2 w-full rounded-lg px-3 py-2 text-sm outline-none focus:border-[var(--pos-accent)]"
                      style={{ background: "var(--pos-input)", border: "1px solid var(--pos-border)", color: "var(--pos-text)" }}
                    />
                  </div>

                  {error && (
                    <p className="flex items-start gap-2 text-sm rounded-lg px-3 py-2" style={{ background: "rgba(239,68,68,0.12)", color: "#f87171" }}>
                      <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />{error}
                    </p>
                  )}
                </>
              )}
            </div>

            <div className="flex items-center justify-between gap-3 px-5 h-16 border-t shrink-0" style={{ borderColor: "var(--pos-border)" }}>
              <p className="text-xs" style={{ color: "var(--pos-muted)" }}>A manager or admin PIN is asked next. This cannot be undone.</p>
              <div className="flex gap-2">
                <button type="button" onClick={onClose} disabled={busy} className="h-11 px-5 rounded-lg text-sm font-semibold hover:bg-white/5 disabled:opacity-40" style={{ border: "1px solid var(--pos-border)", color: "var(--pos-text-soft)" }}>
                  Keep bill
                </button>
                <button
                  type="button"
                  onClick={() => void confirm()}
                  disabled={!reasonOk || busy || !detail}
                  className="h-11 px-5 rounded-lg flex items-center gap-2 text-sm font-bold text-white disabled:opacity-40"
                  style={{ background: "#ef4444" }}
                >
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                  Void & refund{detail ? ` LKR ${formatNumber(detail.total)}` : ""} <kbd className="text-[11px] opacity-80">Enter</kbd>
                </button>
              </div>
            </div>
          </>
        )}
      </motion.div>
    </div>
  );
}
