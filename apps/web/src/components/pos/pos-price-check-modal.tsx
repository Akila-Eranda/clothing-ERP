"use client";

import * as React from "react";
import { Loader2, Scan, X } from "lucide-react";
import { api } from "@/lib/api";
import { formatNumber } from "@/lib/utils";

type PriceCheckBranch = { branchId: string; branchName: string; isCurrent: boolean; onHand: number; available: number };
type PriceCheckItem = {
  variantId: string;
  productName: string;
  variantName: string;
  sku: string;
  barcode: string | null;
  unit: string | null;
  sellingPrice: number;
  mrp: number;
  isActive: boolean;
  branches: PriceCheckBranch[];
};

/**
 * Price / stock look-up at the till: scan or type a barcode / SKU to see the selling price, MRP and stock in
 * every branch, without adding anything to the cart (standard POS "price check").
 */
export function PosPriceCheckModal({ onClose }: { onClose: () => void }) {
  const [code, setCode] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [items, setItems] = React.useState<PriceCheckItem[] | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  const lookUp = React.useCallback(async () => {
    const c = code.trim();
    if (!c) return;
    setLoading(true);
    setError(null);
    try {
      const r = await api.get<{ items: PriceCheckItem[] }>(`/pos/price-check/${encodeURIComponent(c)}`);
      setItems(r.data.items);
    } catch (e: unknown) {
      setItems(null);
      setError((e as Error).message || "Not found");
    } finally {
      setLoading(false);
      setCode("");
      inputRef.current?.focus();
    }
  }, [code]);

  return (
    <div role="dialog" aria-modal="true" aria-label="Price check" className="fixed inset-0 z-[200] flex items-center justify-center p-4" style={{ background: "var(--pos-overlay)" }} onClick={onClose}>
      <div
        className="w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden max-h-[88vh] flex flex-col"
        style={{ background: "var(--pos-panel)", borderColor: "var(--pos-border)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b shrink-0" style={{ borderColor: "var(--pos-border)" }}>
          <div className="flex items-center gap-2">
            <Scan className="h-5 w-5" style={{ color: "var(--pos-accent)" }} />
            <span className="text-white font-bold">Price check</span>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded hover:bg-white/10" aria-label="Close">
            <X className="h-4 w-4 text-white/60" />
          </button>
        </div>
        <div className="p-5 space-y-4 overflow-y-auto">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void lookUp();
            }}
            className="flex gap-2"
          >
            <input
              ref={inputRef}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Scan or type barcode / SKU"
              className="flex-1 h-11 rounded-xl px-3 text-sm outline-none"
              style={{ background: "var(--pos-input)", border: "1px solid var(--pos-border)", color: "var(--pos-text)" }}
            />
            <button
              type="submit"
              disabled={loading || !code.trim()}
              className="px-4 h-11 rounded-xl text-sm font-bold text-white disabled:opacity-50"
              style={{ background: "var(--pos-accent-grad)" }}
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Check"}
            </button>
          </form>
          <p className="text-[11px]" style={{ color: "var(--pos-muted)" }}>Nothing is added to the cart.</p>
          {error && <p className="text-sm" style={{ color: "#ef4444" }}>{error}</p>}
          {items?.map((it) => (
            <div key={it.variantId} className="rounded-xl p-3 space-y-2" style={{ background: "var(--pos-card)", border: "1px solid var(--pos-border)" }}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-white font-semibold truncate">{it.productName}</p>
                  <p className="text-[11px]" style={{ color: "var(--pos-muted)" }}>
                    {[it.variantName, it.sku, it.barcode].filter(Boolean).join(" · ")}
                    {!it.isActive ? " · inactive" : ""}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-xl font-black tabular-nums" style={{ color: "var(--pos-accent)" }}>LKR {formatNumber(it.sellingPrice)}</p>
                  {it.mrp > 0 && Math.abs(it.mrp - it.sellingPrice) > 0.004 && (
                    <p className="text-[11px] tabular-nums" style={{ color: "var(--pos-muted)" }}>MRP LKR {formatNumber(it.mrp)}</p>
                  )}
                </div>
              </div>
              <div className="border-t pt-2 space-y-1" style={{ borderColor: "var(--pos-border)" }}>
                {it.branches.map((b) => (
                  <div key={b.branchId} className="flex items-center justify-between text-xs">
                    <span className={b.isCurrent ? "text-white font-semibold" : "text-white/70"}>
                      {b.branchName}{b.isCurrent ? " (this branch)" : ""}
                    </span>
                    <span className="tabular-nums" style={{ color: b.available > 0 ? "var(--pos-success)" : "#ef4444" }}>
                      {formatNumber(b.available)}{it.unit ? ` ${it.unit}` : ""} available
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
