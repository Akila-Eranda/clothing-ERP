"use client";

import * as React from "react";
import { Minus, Plus, ShoppingCart, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { formatNumber } from "@/lib/utils";
import type { CartItem } from "@/types";

const RECENT_KEY = "pos.demo-items.recent";
const MAX_RECENT = 6;
type Recent = { name: string; price: number };

function readRecent(): Recent[] {
  try {
    const raw = JSON.parse(window.localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(raw)
      ? raw.filter((r): r is Recent => typeof r?.name === "string" && typeof r?.price === "number").slice(0, MAX_RECENT)
      : [];
  } catch {
    return [];
  }
}
function rememberRecent(name: string, price: number) {
  try {
    const next = [{ name, price }, ...readRecent().filter((r) => r.name.toLowerCase() !== name.toLowerCase())].slice(0, MAX_RECENT);
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch { /* storage unavailable: recents are a convenience only */ }
}

const FIELD = "w-full h-11 rounded-lg px-3 text-sm outline-none focus:border-[var(--pos-accent)] transition-colors";
const FIELD_STYLE = { background: "var(--pos-input)", border: "1px solid var(--pos-border)", color: "var(--pos-text)" } as const;
const LABEL = "block text-[11px] font-semibold uppercase tracking-wider mb-1.5";

/**
 * Demo item: a one-off, bill-only line (not saved in Products, no stock). Type a name and price, Enter to add.
 * "Add & another" keeps the popup open for the next line; recent items come back with one tap.
 */
export function PosDemoProductPanel({
  onBack,
  onAddToCart,
  taxRate = 0,
  needsManager = false,
}: {
  onBack: () => void;
  onAddToCart: (item: CartItem) => void;
  taxRate?: number;
  /** The signed-in operator is not allowed to check out a bill that has demo items (the API enforces it). */
  needsManager?: boolean;
}) {
  const [name, setName] = React.useState("");
  const [price, setPrice] = React.useState("");
  const [cost, setCost] = React.useState("");
  const [showCost, setShowCost] = React.useState(false);
  const [qty, setQty] = React.useState(1);
  const [recent, setRecent] = React.useState<Recent[]>([]);
  const nameRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => { setRecent(readRecent()); }, []);

  const priceNum = parseFloat(price);
  const priceOk = Number.isFinite(priceNum) && priceNum > 0;
  const lineTotal = priceOk ? Math.round(priceNum * qty * 100) / 100 : 0;

  const add = (another: boolean) => {
    const label = name.trim();
    if (!label) { toast.error("Enter the item name"); nameRef.current?.focus(); return; }
    if (!priceOk) { toast.error("Enter a selling price above 0"); return; }
    const costNum = parseFloat(cost);
    const id = `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    onAddToCart({
      variantId: id,
      productName: label,
      variantName: "",
      sku: "",
      unitPrice: priceNum,
      mrp: priceNum,
      quantity: qty,
      discountAmount: 0,
      discountType: "fixed",
      taxRate,
      stock: 999999,
      isCustom: true,
      costPrice: Number.isFinite(costNum) && costNum > 0 ? costNum : 0,
    });
    rememberRecent(label, priceNum);
    setRecent(readRecent());
    toast.success(`Added: ${label} × ${qty}`);
    if (another) {
      setName(""); setPrice(""); setCost(""); setQty(1);
      nameRef.current?.focus();
    } else {
      onBack();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center p-4 backdrop-blur-[2px]"
      style={{ background: "var(--pos-overlay)" }}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onBack(); }}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="pos-demo-title"
        data-pos-own-keys="true"
        onSubmit={(e) => { e.preventDefault(); add(false); }}
        onKeyDown={(e) => {
          if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onBack(); }
          // Enter in ANY field (name, price, qty, cost) adds the line; Shift+Enter adds it and keeps the popup open.
          else if (e.key === "Enter" && (e.target as HTMLElement).tagName !== "BUTTON") { e.preventDefault(); add(e.shiftKey); }
        }}
        className="w-full max-w-[460px] max-h-[92vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden"
        style={{ background: "var(--pos-panel)", borderColor: "var(--pos-border)" }}
      >
        <div className="flex items-center gap-3 px-5 h-16 border-b shrink-0" style={{ borderColor: "var(--pos-border)" }}>
          <div className="h-9 w-9 rounded-lg flex items-center justify-center shrink-0" style={{ background: "rgba(var(--pos-accent-rgb),0.14)" }}>
            <Sparkles className="h-4 w-4" style={{ color: "var(--pos-accent)" }} />
          </div>
          <div className="min-w-0 flex-1">
            <h2 id="pos-demo-title" className="text-base font-bold leading-tight" style={{ color: "var(--pos-text)" }}>Demo item</h2>
            <p className="text-xs truncate" style={{ color: "var(--pos-muted)" }}>One-off line for this bill · not saved in Products</p>
          </div>
          <button type="button" onClick={onBack} className="h-8 w-8 rounded-md flex items-center justify-center hover:bg-white/10" style={{ color: "var(--pos-muted)" }} aria-label="Close (Esc)" title="Close (Esc)">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-5 py-4 space-y-4 overflow-y-auto">
          {recent.length > 0 && (
            <div>
              <span className={LABEL} style={{ color: "var(--pos-muted)" }}>Recent</span>
              <div className="flex flex-wrap gap-1.5">
                {recent.map((r) => (
                  <button
                    key={r.name}
                    type="button"
                    onClick={() => { setName(r.name); setPrice(String(r.price)); }}
                    className="h-8 px-3 rounded-full text-xs font-medium"
                    style={{ background: "var(--pos-input)", border: "1px solid var(--pos-border)", color: "var(--pos-text-soft)" }}
                  >
                    {r.name} · {formatNumber(r.price)}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <label htmlFor="pos-demo-name" className={LABEL} style={{ color: "var(--pos-muted)" }}>Item name</label>
            <input
              id="pos-demo-name"
              ref={nameRef}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Alteration, Gift wrap, Delivery"
              maxLength={80}
              className={FIELD}
              style={FIELD_STYLE}
              autoFocus
            />
          </div>

          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 items-end">
            <div>
              <label htmlFor="pos-demo-price" className={LABEL} style={{ color: "var(--pos-muted)" }}>Selling price</label>
              <div className="flex items-center gap-2 h-11 px-3 rounded-lg focus-within:border-[var(--pos-accent)]" style={FIELD_STYLE}>
                <span className="text-sm font-semibold" style={{ color: "var(--pos-muted)" }}>LKR</span>
                <input
                  id="pos-demo-price"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="0.01"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="0.00"
                  className="flex-1 min-w-0 bg-transparent outline-none text-lg font-bold tabular-nums text-right"
                  style={{ color: "var(--pos-text)" }}
                />
              </div>
            </div>
            <div>
              <span className={LABEL} style={{ color: "var(--pos-muted)" }}>Qty</span>
              <div className="flex items-center h-11 rounded-lg overflow-hidden" style={FIELD_STYLE}>
                <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} className="h-full w-10 flex items-center justify-center hover:bg-white/10" aria-label="Less"><Minus className="h-4 w-4" /></button>
                <input
                  value={qty}
                  onChange={(e) => setQty(Math.min(999, Math.max(1, parseInt(e.target.value.replace(/\D/g, ""), 10) || 1)))}
                  inputMode="numeric"
                  className="w-10 text-center bg-transparent outline-none text-sm font-bold tabular-nums"
                  style={{ color: "var(--pos-text)" }}
                  aria-label="Quantity"
                />
                <button type="button" onClick={() => setQty((q) => Math.min(999, q + 1))} className="h-full w-10 flex items-center justify-center hover:bg-white/10" aria-label="More"><Plus className="h-4 w-4" /></button>
              </div>
            </div>
          </div>

          {showCost ? (
            <div>
              <label htmlFor="pos-demo-cost" className={LABEL} style={{ color: "var(--pos-muted)" }}>Cost price (optional, for margin reports)</label>
              <input id="pos-demo-cost" type="number" inputMode="decimal" min={0} step="0.01" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="0.00" className={FIELD} style={FIELD_STYLE} />
            </div>
          ) : (
            <button type="button" onClick={() => setShowCost(true)} className="text-xs font-semibold hover:underline" style={{ color: "var(--pos-accent)" }}>
              + Add cost price
            </button>
          )}

          {needsManager && (
            <p className="text-xs rounded-lg px-3 py-2" style={{ background: "var(--pos-warn-bg)", color: "var(--pos-warn-soft)", border: "1px solid var(--pos-warn-border)" }}>
              You can add this line, but demo items can only be checked out by a cashier or manager. Sign in with a cashier / manager PIN before paying.
            </p>
          )}
        </div>

        <div className="px-5 py-3 border-t shrink-0 space-y-3" style={{ borderColor: "var(--pos-border)" }}>
          <div className="flex items-baseline justify-between">
            <span className="text-xs" style={{ color: "var(--pos-muted)" }}>Line total{taxRate > 0 ? " (tax added at checkout)" : ""}</span>
            <span className="text-xl font-bold tabular-nums" style={{ color: "var(--pos-text)" }}>LKR {formatNumber(lineTotal)}</span>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => add(true)}
              className="h-11 px-4 rounded-lg text-sm font-semibold hover:bg-white/5"
              style={{ border: "1px solid var(--pos-border)", color: "var(--pos-text-soft)" }}
              title="Add this line and keep the popup open (Shift+Enter)"
            >
              Add & another
            </button>
            <button
              type="submit"
              className="flex-1 h-11 rounded-lg flex items-center justify-center gap-2 text-sm font-bold text-white"
              style={{ background: "var(--pos-accent)" }}
            >
              <ShoppingCart className="h-4 w-4" />
              Add to bill <kbd className="text-[11px] opacity-80">Enter</kbd>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
