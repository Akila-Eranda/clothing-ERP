"use client";

/**
 * Supermarket (scan-first) centre panel: no product grid. The cashier scans or types a code / name in the
 * scan box (F2); matches appear as a short list (↑ ↓ Enter), and the bill is the main thing on screen —
 * a numbered table with code, item, qty, price, discount and amount, the newest line kept in view.
 */

import * as React from "react";
import { ScanLine, X, PackageSearch } from "lucide-react";
import type { CartItem } from "@/types";
import { cn, formatNumber } from "@/lib/utils";
import { calcPosLineDiscount, calcPosLineNet } from "@/lib/pos-totals";
import { isPosWeightedProduct } from "@/lib/pos-weight";
import { QtyControls } from "./pos-cart-items-list";
import type { PosProductsPanelCard, PosProductsPanelProduct } from "./pos-products-panel";

const MAX_RESULTS = 8;

type Props = {
  items: CartItem[];
  search: string;
  loading: boolean;
  productCards: PosProductsPanelCard[];
  focusedProductIdx: number;
  allowNegativeStock: boolean;
  selectedCartIdx: number;
  lastAddedVariantId?: string;
  editingCartQtyIdx: number | null;
  editingCartQtyRaw: string;
  variantLabel: (p: PosProductsPanelProduct) => string;
  onPickProduct: (p: PosProductsPanelProduct) => void;
  onFocusResult: (idx: number) => void;
  onSelectLine: (idx: number) => void;
  onUpdateQty: (variantId: string, qty: number) => void;
  onRemove: (variantId: string, idx: number) => void;
  onEditQtyStart: (idx: number, raw: string) => void;
  onEditQtyRawChange: (raw: string) => void;
  onEditQtyEnd: () => void;
};

function money(n: number) {
  return formatNumber(n);
}

export function PosScanBillPanel(props: Props) {
  const {
    items, search, loading, productCards, focusedProductIdx, allowNegativeStock, selectedCartIdx,
    lastAddedVariantId, editingCartQtyIdx, editingCartQtyRaw, variantLabel, onPickProduct, onFocusResult,
    onSelectLine, onUpdateQty, onRemove, onEditQtyStart, onEditQtyRawChange, onEditQtyEnd,
  } = props;
  const query = search.trim();
  const results = query ? productCards.slice(0, MAX_RESULTS) : [];
  const bodyRef = React.useRef<HTMLDivElement>(null);

  // Keep the newest / selected line in view, like a till roll.
  const focusVariant = selectedCartIdx >= 0 ? items[selectedCartIdx]?.variantId : lastAddedVariantId;
  React.useEffect(() => {
    if (!focusVariant) return;
    const row = bodyRef.current?.querySelector<HTMLElement>(`[data-bill-line="${CSS.escape(focusVariant)}"]`);
    row?.scrollIntoView({ block: "nearest" });
  }, [focusVariant, items.length]);

  const lineCount = items.length;
  const unitCount = items.reduce((s, it) => s + (isPosWeightedProduct(it) ? 1 : it.quantity), 0);

  return (
    <div className="pos-scan-bill flex flex-col h-full min-h-0" style={{ background: "var(--pos-bg)" }}>
      {/* Matches for what is typed in the scan box */}
      {query && (
        <div className="pos-scan-results shrink-0 border-b" style={{ background: "var(--pos-panel)", borderColor: "var(--pos-border)" }}>
          <div className="flex items-center justify-between px-4 pt-2 pb-1">
            <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--pos-muted)" }}>
              {loading ? "Searching…" : results.length ? `Matches for "${query}"` : `No item matches "${query}"`}
            </span>
            <span className="text-xs" style={{ color: "var(--pos-muted-2)" }}>
              {results.length ? "↑ ↓ choose · Enter add · Esc clear" : "Press Enter to look the code up"}
            </span>
          </div>
          {results.length > 0 && (
            <ul className="pb-2" role="listbox" aria-label="Matching items">
              {results.map((card, idx) => {
                const p = card.rep;
                const focused = idx === focusedProductIdx || (focusedProductIdx < 0 && idx === 0);
                const out = card.totalStock <= 0;
                const price = card.minPrice === card.maxPrice
                  ? money(card.minPrice)
                  : `${money(card.minPrice)} – ${money(card.maxPrice)}`;
                return (
                  <li key={p.variantId} role="option" aria-selected={focused}>
                    <button
                      type="button"
                      onMouseEnter={() => onFocusResult(idx)}
                      onClick={() => onPickProduct(p)}
                      className="w-full grid items-center gap-3 px-4 py-2 text-left"
                      style={{
                        gridTemplateColumns: "8rem 1fr 6rem 8rem",
                        background: focused ? "rgba(var(--pos-accent-rgb),0.14)" : "transparent",
                        borderLeft: `3px solid ${focused ? "var(--pos-accent)" : "transparent"}`,
                      }}
                    >
                      <span className="font-mono text-xs truncate" style={{ color: "var(--pos-muted)" }}>{p.sku}</span>
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold truncate" style={{ color: "var(--pos-text)" }}>{p.productName}</span>
                        {card.variants.length > 1 ? (
                          <span className="block text-xs" style={{ color: "var(--pos-muted)" }}>{card.variants.length} options</span>
                        ) : variantLabel(p) && variantLabel(p) !== "Default" ? (
                          <span className="block text-xs truncate" style={{ color: "var(--pos-muted)" }}>{variantLabel(p)}</span>
                        ) : null}
                      </span>
                      <span
                        className="text-xs text-right tabular-nums"
                        style={{ color: out ? (allowNegativeStock ? "var(--pos-warn-soft)" : "var(--pos-warn)") : "var(--pos-muted)" }}
                      >
                        {out ? (allowNegativeStock ? "No stock" : "Out of stock") : `Stock ${formatNumber(card.totalStock)}`}
                      </span>
                      <span className="text-sm font-bold text-right tabular-nums" style={{ color: "var(--pos-text)" }}>LKR {price}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {/* The bill */}
      <div className="flex items-center justify-between px-4 py-2 shrink-0 border-b" style={{ borderColor: "var(--pos-border)", background: "var(--pos-panel)" }}>
        <span className="text-sm font-bold" style={{ color: "var(--pos-text)" }}>Bill</span>
        <span className="text-xs tabular-nums" style={{ color: "var(--pos-muted)" }}>
          {lineCount} line{lineCount === 1 ? "" : "s"} · {formatNumber(unitCount)} item{unitCount === 1 ? "" : "s"}
        </span>
      </div>

      <div ref={bodyRef} className="flex-1 min-h-0 overflow-y-auto">
        {lineCount === 0 ? (
          <div className="h-full flex flex-col items-center justify-center gap-3 px-6 text-center" style={{ color: "var(--pos-muted)" }}>
            {query ? <PackageSearch className="h-12 w-12 opacity-40" /> : <ScanLine className="h-14 w-14 opacity-40" />}
            <p className="text-lg font-semibold" style={{ color: "var(--pos-text-soft)" }}>Scan the first item</p>
            <p className="text-sm max-w-sm">Scan a barcode, or type an item code or name in the scan box (F2) and press Enter.</p>
          </div>
        ) : (
          <table className="pos-scan-bill-table w-full border-collapse text-left">
            <thead className="sticky top-0 z-10" style={{ background: "var(--pos-elevated)" }}>
              <tr className="text-[11px] uppercase tracking-wide" style={{ color: "var(--pos-muted)" }}>
                <th className="py-2 pl-4 pr-2 w-10 font-semibold">#</th>
                <th className="py-2 px-2 w-32 font-semibold">Code</th>
                <th className="py-2 px-2 font-semibold">Item</th>
                <th className="py-2 px-2 w-32 font-semibold text-center">Qty</th>
                <th className="py-2 px-2 w-28 font-semibold text-right">Price</th>
                <th className="py-2 px-2 w-24 font-semibold text-right">Disc</th>
                <th className="py-2 px-2 w-32 font-semibold text-right">Amount</th>
                <th className="py-2 pr-4 w-10" aria-label="Remove" />
              </tr>
            </thead>
            <tbody>
              {items.map((item, idx) => {
                const lineDisc = calcPosLineDiscount(item);
                const afterDisc = calcPosLineNet(item);
                const amount = afterDisc + afterDisc * ((item.taxRate || 0) / 100);
                const selected = selectedCartIdx === idx;
                const fresh = !selected && item.variantId === lastAddedVariantId;
                return (
                  <tr
                    key={item.variantId}
                    data-bill-line={item.variantId}
                    onClick={() => onSelectLine(idx)}
                    className={cn("cursor-pointer border-b")}
                    style={{
                      borderColor: "var(--pos-border)",
                      background: selected
                        ? "rgba(var(--pos-accent-rgb),0.16)"
                        : fresh
                          ? "rgba(var(--pos-success-rgb),0.10)"
                          : idx % 2 ? "var(--pos-panel)" : "transparent",
                    }}
                  >
                    <td className="py-2.5 pl-4 pr-2 text-sm tabular-nums" style={{ color: "var(--pos-muted)" }}>{idx + 1}</td>
                    <td className="py-2.5 px-2 font-mono text-xs truncate max-w-[8rem]" style={{ color: "var(--pos-muted)" }}>
                      {item.barcode || item.sku}
                    </td>
                    <td className="py-2.5 px-2 min-w-0">
                      <p className="text-[15px] font-semibold leading-snug" style={{ color: "var(--pos-text)" }}>{item.productName}</p>
                      {item.variantName && item.variantName !== "Default" && (
                        <p className="text-xs" style={{ color: "var(--pos-muted)" }}>{item.variantName}</p>
                      )}
                    </td>
                    <td className="py-2.5 px-2">
                      <QtyControls
                        item={item}
                        idx={idx}
                        editing={editingCartQtyIdx === idx}
                        editingCartQtyRaw={editingCartQtyRaw}
                        onUpdateQty={onUpdateQty}
                        onEditQtyStart={onEditQtyStart}
                        onEditQtyRawChange={onEditQtyRawChange}
                        onEditQtyEnd={onEditQtyEnd}
                      />
                    </td>
                    <td className="py-2.5 px-2 text-right text-sm tabular-nums" style={{ color: "var(--pos-text-soft)" }}>{money(item.unitPrice)}</td>
                    <td className="py-2.5 px-2 text-right text-sm tabular-nums" style={{ color: lineDisc > 0.001 ? "var(--pos-success-soft)" : "var(--pos-muted-2)" }}>
                      {lineDisc > 0.001 ? `−${money(lineDisc)}` : "—"}
                    </td>
                    <td className="py-2.5 px-2 text-right text-base font-bold tabular-nums" style={{ color: "var(--pos-text)" }}>{money(amount)}</td>
                    <td className="py-2.5 pr-4 text-right">
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); onRemove(item.variantId, idx); }}
                        className="h-7 w-7 inline-flex items-center justify-center rounded hover:bg-red-500/15"
                        title="Remove line"
                        aria-label={`Remove ${item.productName}`}
                      >
                        <X className="h-4 w-4" style={{ color: "var(--pos-warn)" }} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
