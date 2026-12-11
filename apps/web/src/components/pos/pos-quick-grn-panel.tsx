"use client";

import * as React from "react";
import { AlertTriangle, Banknote, Loader2, Minus, PackageCheck, Plus, RefreshCw, Scan, Search, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { withManagerApproval } from "@/lib/cash-approval";
import { useSubmitKey } from "@/lib/submit-key";
import { defaultGrnLineCost, grnLineCostPayload } from "@/lib/grn-line-cost";
import { barcodeLookupCandidates, findAllProductsByBarcodeCode, isLikelyBarcodeScan } from "@/lib/pos-barcode";
import { useShopWorkspace, hasExpiryTracking, hasBatchTracking } from "@/lib/use-shop-profile";
import { formatNumber } from "@/lib/utils";
import { useReceiptSettings } from "@/lib/use-receipt-settings";
import { printGrnReceipt } from "@/lib/grn-receipt-print";
import { useAuthStore } from "@/stores/auth-store";
import { PosRegisterSupplier } from "@/components/pos/pos-register-supplier";
import { parseApiList } from "@/lib/parse-api-list";
import { keepSelectedSupplier, parseSupplierPage, supplierBrowsePath, SUPPLIER_PRELOAD_LIMIT } from "@/lib/supplier-search";
import { PosSupplierCombobox } from "@/components/pos/pos-supplier-combobox";
import { withExactStock } from "@/lib/exact-stock";
import { usePosDialogs } from "@/components/pos/pos-dialogs";

const INPUT_CLS =
  "w-full h-9 rounded-xl px-3 text-sm text-white outline-none focus:border-[var(--pos-accent)] transition-colors";
const INPUT_STYLE = { background: "var(--pos-input)", border: "1px solid var(--pos-border)", color: "var(--pos-text)" } as const;

type CartLine = {
  variantId: string;
  productName: string;
  variantName: string;
  sku: string;
  quantity: number;
};

type SupplierProduct = {
  variantId: string;
  productName: string;
  variantName: string;
  sku: string;
  barcode?: string | null;
  costPrice: number;
  stock: number;
  lastBuyingPrice?: number | null;
  supplierProductCode?: string | null;
  lastPurchaseDate?: string | null;
  lastPurchaseQty?: number | null;
  stockAtLastPurchase?: number | null;
  soldAfterLastPurchase?: number | null;
  stockDecreased?: boolean;
};

type SupplierRow = {
  id: string;
  name: string;
  phone?: string | null;
  code?: string | null;
};

type OpenPo = {
  id: string;
  poNumber: string;
  status: string;
  supplier: { id: string; name: string };
};

function fmtDate(d?: string | null) {
  if (!d) return "-";
  return new Date(d).toLocaleDateString("en-LK", { day: "2-digit", month: "short", year: "numeric" });
}

export function PosQuickGrnPanel({
  onPosted,
  onBack,
}: {
  onPosted: () => void;
  onBack: () => void;
}) {
  const { profile } = useShopWorkspace();
  const { askConfirm, dialogs } = usePosDialogs();
  const showExpiry = hasExpiryTracking(profile);
  const showBatch = hasBatchTracking(profile);
  const { settings: receiptSettings } = useReceiptSettings();
  const userName = useAuthStore((s) => s.user?.name);

  const [suppliers, setSuppliers] = React.useState<SupplierRow[]>([]);
  const [supplierLoading, setSupplierLoading] = React.useState(true);
  const [supplierTotal, setSupplierTotal] = React.useState<number | null>(null);
  const [supplierId, setSupplierId] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const submitKey = useSubmitKey();
  const [productsLoading, setProductsLoading] = React.useState(false);
  const [supplierProducts, setSupplierProducts] = React.useState<SupplierProduct[]>([]);
  const [productSearch, setProductSearch] = React.useState("");
  const [scanBusy, setScanBusy] = React.useState(false);
  const searchRef = React.useRef<HTMLInputElement>(null);
  const [lineCosts, setLineCosts] = React.useState<Record<string, string>>({});
  const [lineExpiries, setLineExpiries] = React.useState<Record<string, string>>({});
  const [lineBatches, setLineBatches] = React.useState<Record<string, string>>({});
  const [openPos, setOpenPos] = React.useState<OpenPo[]>([]);
  /** Local GRN bill — never writes to the POS sales cart. */
  const [grnItems, setGrnItems] = React.useState<CartLine[]>([]);

  // Pay supplier now
  const [payNow, setPayNow] = React.useState(true);
  const [payAmount, setPayAmount] = React.useState("");
  const [payAmountTouched, setPayAmountTouched] = React.useState(false);
  const [payMethod, setPayMethod] = React.useState("CASH");
  const [payReference, setPayReference] = React.useState("");
  const [chequeNumber, setChequeNumber] = React.useState("");
  const [chequeDueDate, setChequeDueDate] = React.useState("");
  const [chequeBankName, setChequeBankName] = React.useState("");

  const addGrnItem = React.useCallback((p: SupplierProduct, qty = 1) => {
    setGrnItems((prev) => {
      const existing = prev.find((i) => i.variantId === p.variantId);
      if (existing) {
        return prev.map((i) =>
          i.variantId === p.variantId ? { ...i, quantity: i.quantity + qty } : i,
        );
      }
      return [
        ...prev,
        {
          variantId: p.variantId,
          productName: p.productName,
          variantName: p.variantName,
          sku: p.sku,
          quantity: qty,
        },
      ];
    });
    setLineCosts((prev) => ({
      ...prev,
      [p.variantId]: prev[p.variantId] ?? String(defaultGrnLineCost(p)),
    }));
  }, []);

  const updateGrnQuantity = React.useCallback((variantId: string, quantity: number) => {
    if (quantity <= 0) {
      setGrnItems((prev) => prev.filter((i) => i.variantId !== variantId));
      return;
    }
    setGrnItems((prev) =>
      prev.map((i) => (i.variantId === variantId ? { ...i, quantity } : i)),
    );
  }, []);

  const removeGrnItem = React.useCallback((variantId: string) => {
    setGrnItems((prev) => prev.filter((i) => i.variantId !== variantId));
  }, []);

  const cartByVariant = React.useMemo(
    () => new Map(grnItems.map((i) => [i.variantId, i])),
    [grnItems],
  );

  const filteredProducts = React.useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return supplierProducts;
    return supplierProducts.filter((p) =>
      p.productName.toLowerCase().includes(q)
      || p.variantName.toLowerCase().includes(q)
      || p.sku.toLowerCase().includes(q)
      || (p.barcode ?? "").toLowerCase().includes(q)
      || (p.supplierProductCode ?? "").toLowerCase().includes(q),
    );
  }, [supplierProducts, productSearch]);

  const grnLines = React.useMemo(() => {
    return grnItems
      .filter((i) => i.quantity > 0)
      .map((i) => {
        const p = supplierProducts.find((x) => x.variantId === i.variantId);
        const unitCost = parseFloat(lineCosts[i.variantId] ?? "") || (p ? defaultGrnLineCost(p) : 0);
        return { ...i, unitCost, lineTotal: unitCost * i.quantity, product: p };
      });
  }, [grnItems, supplierProducts, lineCosts]);

  const total = React.useMemo(
    () => grnLines.reduce((s, l) => s + l.lineTotal, 0),
    [grnLines],
  );

  // Keep pay amount synced to the GRN total until the cashier edits it manually
  React.useEffect(() => {
    if (payNow && !payAmountTouched) {
      setPayAmount(total > 0 ? String(Math.round(total * 100) / 100) : "");
    }
  }, [payNow, payAmountTouched, total]);

  // read inside loadSuppliers without making it (and the initial-load effect) depend on the selection
  const supplierIdRef = React.useRef(supplierId);
  supplierIdRef.current = supplierId;

  // Initial load + Refresh: lightweight lookup (first 100 by name + total) — no balance recalculation, no writes.
  const loadSuppliers = React.useCallback(async () => {
    setSupplierLoading(true);
    try {
      const res = await api.get<{ data: SupplierRow[] }>(supplierBrowsePath(SUPPLIER_PRELOAD_LIMIT));
      const page = parseSupplierPage<SupplierRow>(res);
      const rows = page.rows.length ? page.rows : parseApiList<SupplierRow>(res.data);
      setSuppliers((prev) => keepSelectedSupplier(rows, prev, supplierIdRef.current));
      setSupplierTotal(page.total);
    } catch (e: unknown) {
      toast.error((e as Error).message ?? "Failed to load suppliers");
    } finally {
      setSupplierLoading(false);
    }
  }, []);

  const loadSupplierProducts = React.useCallback(async (sid: string) => {
    if (!sid) {
      setSupplierProducts([]);
      setOpenPos([]);
      setGrnItems([]);
      return;
    }
    setProductsLoading(true);
    try {
      const [prodRes, poRes] = await Promise.all([
        api.get<SupplierProduct[]>(`/pos/products?supplierId=${encodeURIComponent(sid)}&limit=500`),
        api.get<{ data: OpenPo[] }>("/purchases?limit=200"),
      ]);
      // exact stock (negative included), not the clamped selling figure
      const rows = (Array.isArray(prodRes.data) ? prodRes.data : []).map(withExactStock);
      setSupplierProducts(rows);

      const allPos = parseApiList<OpenPo>(poRes.data);
      const receivable = ["CONFIRMED", "SENT", "PARTIALLY_RECEIVED"];
      setOpenPos(allPos.filter((p) => p.supplier?.id === sid && receivable.includes(p.status)));

      const costs: Record<string, string> = {};
      for (const p of rows) {
        costs[p.variantId] = String(defaultGrnLineCost(p));
      }
      setLineCosts(costs);

      // Prefill local GRN bill only — never the POS sales cart
      setGrnItems(rows.map((p) => ({
        variantId: p.variantId,
        productName: p.productName,
        variantName: p.variantName,
        sku: p.sku,
        quantity: 1,
      })));
      if (rows.length > 0) {
        toast.success(`${rows.length} assigned item(s) loaded to GRN bill`);
      } else {
        toast.info("No products assigned to this supplier");
      }
    } catch (e: unknown) {
      toast.error((e as Error).message ?? "Failed to load supplier products");
      setSupplierProducts([]);
      setOpenPos([]);
      setGrnItems([]);
    } finally {
      setProductsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadSuppliers();
  }, [loadSuppliers]);

  React.useEffect(() => {
    if (!supplierId) {
      setGrnItems([]);
      setSupplierProducts([]);
      setOpenPos([]);
      return;
    }
    void loadSupplierProducts(supplierId);
  }, [supplierId, loadSupplierProducts]);

  React.useEffect(() => {
    setProductSearch("");
  }, [supplierId]);

  const addMatchedProduct = React.useCallback((p: SupplierProduct) => {
    addGrnItem(p, 1);
    toast.success(`${p.productName} added to GRN`);
    setProductSearch("");
    requestAnimationFrame(() => searchRef.current?.focus());
  }, [addGrnItem]);

  const handleProductSearchEnter = React.useCallback(async () => {
    const q = productSearch.trim();
    if (!q || !supplierId || scanBusy) return;

    const localExact = findAllProductsByBarcodeCode(q, supplierProducts.map((p) => ({
      ...p,
      barcode: p.barcode ?? undefined,
    })));
    if (localExact.length === 1) {
      addMatchedProduct(localExact[0]);
      return;
    }
    if (localExact.length > 1) {
      toast.info(`${localExact.length} items match this barcode — pick from list`);
      return;
    }

    // Name search: if only one filtered row, add it
    if (!isLikelyBarcodeScan(q) && filteredProducts.length === 1) {
      addMatchedProduct(filteredProducts[0]);
      return;
    }

    if (!isLikelyBarcodeScan(q) && filteredProducts.length > 1) {
      toast.info(`${filteredProducts.length} matches — pick from list`);
      return;
    }

    // Barcode API lookup scoped to this supplier
    setScanBusy(true);
    try {
      type Lookup = SupplierProduct & { requiresVariantPick?: boolean; variants?: SupplierProduct[]; supplierAssigned?: boolean };
      let found: Lookup | null = null;
      for (const key of barcodeLookupCandidates(q)) {
        try {
          const r = await api.get<Lookup>(
            `/pos/barcode/${encodeURIComponent(key)}?supplierId=${encodeURIComponent(supplierId)}`,
          );
          found = r.data ? { ...withExactStock(r.data), variants: r.data.variants?.map(withExactStock) } : r.data;
          break;
        } catch {
          /* try next */
        }
      }
      if (!found) {
        toast.error(`Not found for this supplier: ${q}`);
        return;
      }
      const variants = Array.isArray(found.variants) ? found.variants : [];
      if (found.requiresVariantPick || variants.length > 1) {
        const assigned = variants.filter((v) =>
          supplierProducts.some((p) => p.variantId === v.variantId),
        );
        const pool = assigned.length > 0 ? assigned : variants;
        if (pool.length === 1) {
          const row = pool[0];
          setSupplierProducts((prev) =>
            prev.some((p) => p.variantId === row.variantId) ? prev : [...prev, row],
          );
          addMatchedProduct(row);
          return;
        }
        toast.info(`${pool.length} items share this barcode — pick from list`);
        setProductSearch(q);
        setSupplierProducts((prev) => {
          const map = new Map(prev.map((p) => [p.variantId, p]));
          for (const v of pool) map.set(v.variantId, { ...map.get(v.variantId), ...v });
          return [...map.values()];
        });
        return;
      }
      if (found.supplierAssigned === false) {
        setSupplierProducts((prev) =>
          prev.some((p) => p.variantId === found!.variantId) ? prev : [...prev, found!],
        );
        addMatchedProduct(found);
        toast.info(`${found.productName} will be linked to this supplier when GRN is posted`);
        return;
      }
      setSupplierProducts((prev) =>
        prev.some((p) => p.variantId === found!.variantId) ? prev : [...prev, found!],
      );
      addMatchedProduct(found);
    } catch (e: unknown) {
      toast.error((e as Error).message ?? "Barcode lookup failed");
    } finally {
      setScanBusy(false);
    }
  }, [productSearch, supplierId, scanBusy, supplierProducts, filteredProducts, addMatchedProduct]);

  const postQuickGrn = async () => {
    if (!supplierId) {
      toast.error("Select supplier");
      return;
    }
    if (grnLines.length === 0) {
      toast.error("GRN bill is empty — add products first");
      return;
    }
    if (grnLines.some((l) => l.unitCost <= 0)) {
      toast.error("A product has no buying price yet - ask a manager to set its cost");
      return;
    }
    if (payNow) {
      const amt = parseFloat(payAmount);
      if (!(amt > 0)) {
        toast.error("Enter payment amount");
        return;
      }
      if (payMethod === "CHEQUE" && !chequeNumber.trim()) {
        toast.error("Cheque number is required");
        return;
      }
      if (payMethod === "CHEQUE" && !chequeDueDate.trim()) {
        toast.error("Cheque due date is required");
        return;
      }
    }
    if (openPos.length > 0) {
      const names = openPos.map((p) => p.poNumber).join(", ");
      const ok = await askConfirm({
        title: "Open purchase orders exist",
        message: `Open PO(s): ${names}.\n\nThe best way is to receive against the PO (Purchases page). Post this Quick GRN anyway?`,
        confirmLabel: "Post Quick GRN",
      });
      if (!ok) return;
    }

    setBusy(true);
    try {
      const res = await withManagerApproval("Approve supplier cash payment", (headers) => api.post<{ grnNumber?: string; id?: string }>("/procurement/grn/quick", {
        supplierId,
        notes: notes || undefined,
        lines: grnLines.map((l) => ({
          variantId: l.variantId,
          quantity: l.quantity,
          // Only a changed cost is sent (and only authorised roles may change it); otherwise the server uses the product's cost.
          ...grnLineCostPayload(l.unitCost, l.product?.costPrice),
          ...(showExpiry && lineExpiries[l.variantId]
            ? { expiryDate: lineExpiries[l.variantId] }
            : {}),
          ...(showBatch && lineBatches[l.variantId]?.trim()
            ? { batchNumber: lineBatches[l.variantId].trim() }
            : {}),
        })),
        ...(payNow
          ? {
              payment: {
                amount: parseFloat(payAmount),
                method: payMethod,
                reference: payReference.trim() || undefined,
                notes: "Paid on POS Quick GRN",
                ...(payMethod === "CHEQUE"
                  ? {
                      chequeNumber: chequeNumber.trim(),
                      chequeDueDate: chequeDueDate || undefined,
                      chequeBankName: chequeBankName.trim() || undefined,
                    }
                  : {}),
              },
            }
          : {}),
        // same key on retry / approval re-send: the API returns the first GRN, stock is not added twice
        clientRequestId: submitKey.current(),
      }, headers ? { headers } : undefined));
      submitKey.reset();
      const grnNo = res.data?.grnNumber ?? res.data?.id ?? "GRN";
      const supplierName = suppliers.find((s) => s.id === supplierId)?.name ?? "Supplier";
      const payAmt = payNow ? parseFloat(payAmount) : 0;
      try {
        await printGrnReceipt({
          settings: receiptSettings,
          data: {
            grnNumber: grnNo,
            supplierName,
            source: "QUICK",
            notes: notes || null,
            cashierName: userName ?? null,
            paymentMethod: payNow ? payMethod : null,
            paymentAmount: payAmt > 0 ? payAmt : null,
            items: grnLines.map((l) => ({
              name: l.variantName && l.variantName !== "Default"
                ? `${l.productName} · ${l.variantName}`
                : l.productName,
              sku: l.sku,
              qty: l.quantity,
              unitCost: l.unitCost,
              lineTotal: l.lineTotal,
              batchNumber: lineBatches[l.variantId] || null,
              expiryDate: lineExpiries[l.variantId] || null,
            })),
          },
        });
      } catch (printErr: unknown) {
        toast.error((printErr as Error).message ?? "GRN print failed — GRN was saved");
      }
      toast.success(payNow ? `GRN posted & supplier paid — ${grnNo}` : `Quick GRN posted — ${grnNo}`);
      setNotes("");
      setSupplierId("");
      setSupplierProducts([]);
      setGrnItems([]);
      setLineCosts({});
      setLineExpiries({});
      setLineBatches({});
      setPayNow(true);
      setPayAmount("");
      setPayAmountTouched(false);
      setPayMethod("CASH");
      setPayReference("");
      setChequeNumber("");
      setChequeDueDate("");
      setChequeBankName("");
      onPosted();
    } catch (e: unknown) {
      toast.error((e as Error).message ?? "Quick GRN failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col h-full overflow-hidden p-4 gap-3">
      {dialogs}
      <div className="flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <div className="pos-dup-title h-8 w-8 rounded-xl flex items-center justify-center shrink-0" style={{ background: "rgba(var(--pos-accent-rgb),0.15)" }}>
            <PackageCheck className="h-4 w-4" style={{ color: "var(--pos-accent)" }} />
          </div>
          <h2 className="pos-dup-title text-white font-bold text-base">Quick GRN (Cashier)</h2>
          <span className="ml-1 text-[11px] font-bold px-2 py-0.5 rounded-full" style={{ background: "var(--pos-warn-bg)", color: "var(--pos-warn-soft)" }}>
            Exception
          </span>
          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full" style={{ background: "rgba(var(--pos-accent-rgb),0.15)", color: "var(--pos-violet-soft)" }}>
            {profile.label}
          </span>
        </div>
        <button
          onClick={onBack}
          className="pos-dup-back text-xs font-semibold px-3 h-8 rounded-lg transition-colors hover:bg-white/10"
          style={{ color: "var(--pos-muted)" }}
        >
          ← Back
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_380px] gap-3 flex-1 min-h-0">
        {/* Left: supplier + assigned products */}
        <div
          className="rounded-xl border p-4 space-y-3 overflow-y-auto min-h-0"
          style={{ background: "var(--pos-card)", borderColor: "var(--pos-border)" }}
        >
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold" style={{ color: "var(--pos-muted)" }}>Supplier</label>
              <PosRegisterSupplier
                disabled={busy}
                onRegistered={(s) => {
                  setSuppliers((prev) => (prev.some((x) => x.id === s.id) ? prev : [s, ...prev]));
                  setSupplierId(s.id);
                }}
              />
            </div>
            <div className="flex gap-2">
              <PosSupplierCombobox
                suppliers={suppliers}
                totalSuppliers={supplierTotal}
                value={supplierId}
                loading={supplierLoading}
                disabled={busy}
                onSelect={(s) => {
                  // a supplier found by the server search may not be in the preloaded page yet
                  setSuppliers((prev) => (prev.some((x) => x.id === s.id) ? prev : [...prev, s]));
                  setSupplierId(s.id);
                }}
              />
              <button
                type="button"
                onClick={() => void loadSuppliers()}
                disabled={supplierLoading || busy}
                className="h-10 w-10 rounded-xl flex items-center justify-center shrink-0 transition-all hover:bg-white/10 disabled:opacity-50"
                style={{ border: "1px solid var(--pos-border)", color: "var(--pos-muted)", background: "transparent" }}
               aria-label="Refresh">
                <RefreshCw className={`h-4 w-4 ${supplierLoading ? "animate-spin" : ""}`} />
              </button>
            </div>
            {supplierId && (
              <p className="text-[11px]" style={{ color: "var(--pos-muted)" }}>
                Use for walk-in cash only. Planned orders → Purchases → Receive from PO.
              </p>
            )}
            {openPos.length > 0 && (
              <div
                className="rounded-lg border p-2.5 space-y-1.5"
                style={{ background: "var(--pos-warn-bg)", borderColor: "var(--pos-warn-border)" }}
              >
                <p className="text-[11px] font-bold flex items-center gap-1.5" style={{ color: "var(--pos-warn-soft)" }}>
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Open PO(s) for this supplier — prefer Receive against PO
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {openPos.slice(0, 4).map((p) => (
                    <a
                      key={p.id}
                      href={`/purchases/${p.id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded border"
                      style={{ color: "var(--pos-accent-soft)", borderColor: "var(--pos-border)", background: "var(--pos-panel)" }}
                    >
                      {p.poNumber}
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wide" style={{ color: "var(--pos-muted)" }}>
                Assigned Products
              </p>
              {productsLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" style={{ color: "var(--pos-accent)" }} />}
            </div>

            {supplierId && (
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 pointer-events-none" style={{ color: "var(--pos-muted)" }} />
                <input
                  ref={searchRef}
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handleProductSearchEnter();
                    }
                    if (e.key === "Escape" && productSearch) {
                      e.preventDefault();
                      setProductSearch("");
                    }
                  }}
                  disabled={!supplierId || productsLoading || busy || scanBusy}
                  placeholder="Search name / SKU / barcode · Enter to add" aria-label="Search name / SKU / barcode · Enter to add"
                  className="w-full h-10 pl-9 pr-16 rounded-xl text-sm text-white outline-none placeholder:text-white/30"
                  style={{ background: "var(--pos-input)", border: "1px solid var(--pos-border)" }}
                />
                <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                  {scanBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" style={{ color: "var(--pos-accent)" }} />
                  ) : (
                    <Scan className="h-3.5 w-3.5" style={{ color: "var(--pos-muted-2)" }} />
                  )}
                  {productSearch ? (
                    <button
                      type="button"
                      onClick={() => {
                        setProductSearch("");
                        searchRef.current?.focus();
                      }}
                      className="p-1 rounded hover:bg-white/10"
                     aria-label="Close">
                      <X className="h-3.5 w-3.5" style={{ color: "var(--pos-muted)" }} />
                    </button>
                  ) : null}
                </div>
              </div>
            )}

            {!supplierId ? (
              <p className="text-xs" style={{ color: "var(--pos-muted-2)" }}>Select a supplier to load assigned items.</p>
            ) : supplierProducts.length === 0 && !productsLoading ? (
              <p className="text-xs" style={{ color: "var(--pos-muted-2)" }}>No products assigned to this supplier.</p>
            ) : filteredProducts.length === 0 && !productsLoading ? (
              <p className="text-xs" style={{ color: "var(--pos-muted-2)" }}>
                No match for “{productSearch.trim()}”. Press Enter to lookup barcode.
              </p>
            ) : (
              <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                {productSearch.trim() && (
                  <p className="text-[11px]" style={{ color: "var(--pos-muted)" }}>
                    Showing {filteredProducts.length} of {supplierProducts.length}
                  </p>
                )}
                {filteredProducts.map((p) => {
                  const inCart = cartByVariant.has(p.variantId);
                  return (
                    <div
                      key={p.variantId}
                      className="rounded-lg border p-3"
                      style={{ background: "var(--pos-panel)", borderColor: inCart ? "var(--pos-accent)" : "var(--pos-border)" }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-bold text-white truncate">{p.productName}</p>
                          <p className="text-[11px] truncate" style={{ color: "var(--pos-muted)" }}>
                            {p.variantName !== "Default" ? p.variantName : p.sku}
                            {p.barcode ? ` · ${p.barcode}` : ""}
                            {p.supplierProductCode ? ` · ${p.supplierProductCode}` : ""}
                          </p>
                        </div>
                        <button
                          type="button"
                          className="h-7 px-2.5 rounded-lg text-[11px] font-bold flex items-center gap-1 shrink-0 transition-all hover:opacity-90"
                          style={inCart
                            ? { border: "1px solid var(--pos-accent)", color: "var(--pos-accent-soft)", background: "transparent" }
                            : { background: "var(--pos-accent)", color: "#fff" }}
                          onClick={() => addGrnItem(p, 1)}
                        >
                          <Plus className="h-3 w-3" />
                          {inCart ? "Add +1" : "Add"}
                        </button>
                      </div>

                      <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
                        <span style={{ color: "var(--pos-muted)" }}>Current stock</span>
                        <span className="text-right font-bold text-white tabular-nums">{p.stock}</span>
                        <span style={{ color: "var(--pos-muted)" }}>Last GRN qty</span>
                        <span className="text-right tabular-nums" style={{ color: "var(--pos-violet-soft)" }}>{p.lastPurchaseQty ?? "-"}</span>
                        <span style={{ color: "var(--pos-muted)" }}>Last GRN date</span>
                        <span className="text-right" style={{ color: "var(--pos-violet-soft)" }}>{fmtDate(p.lastPurchaseDate)}</span>
                        <span style={{ color: "var(--pos-muted)" }}>Stock after last GRN</span>
                        <span className="text-right tabular-nums" style={{ color: "var(--pos-violet-soft)" }}>{p.stockAtLastPurchase ?? "-"}</span>
                        <span style={{ color: "var(--pos-muted)" }}>Sold since last GRN</span>
                        <span className="text-right tabular-nums" style={{ color: p.soldAfterLastPurchase ? "var(--pos-warn)" : "var(--pos-muted)" }}>
                          {p.soldAfterLastPurchase ?? "-"}
                        </span>
                      </div>

                      {p.stockDecreased && (
                        <div className="mt-2 flex items-center gap-1.5 text-[11px] font-semibold rounded-md px-2 py-1"
                          style={{ background: "var(--pos-warn-bg)", color: "var(--pos-warn-soft)" }}>
                          <AlertTriangle className="h-3 w-3 shrink-0" />
                          Stock decreased since last GRN ({p.stockAtLastPurchase} → {p.stock})
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right: GRN bill / cart lines */}
        <div
          className="rounded-xl border p-4 space-y-3 overflow-y-auto min-h-0 flex flex-col"
          style={{ background: "var(--pos-card)", borderColor: "var(--pos-border)" }}
        >
          <div className="space-y-1.5">
            <label className="text-xs font-semibold" style={{ color: "var(--pos-muted)" }}>Notes (optional)</label>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Cash purchase GRN"
              className={INPUT_CLS}
              style={INPUT_STYLE}
            />
          </div>

          <div className="flex-1 min-h-0 rounded-xl border flex flex-col" style={{ background: "var(--pos-panel)", borderColor: "var(--pos-border)" }}>
            <div className="p-3 space-y-2 h-full flex flex-col">
              <div className="flex items-center justify-between shrink-0">
                <p className="text-xs font-bold uppercase tracking-wide" style={{ color: "var(--pos-muted)" }}>GRN Bill (Cart)</p>
                <p className="text-sm font-mono font-bold text-white">
                  LKR {formatNumber(total)}
                </p>
              </div>

              <div className="flex-1 overflow-y-auto space-y-2 min-h-0">
                {grnLines.length === 0 ? (
                  <p className="text-xs" style={{ color: "var(--pos-muted-2)" }}>
                    Select supplier — assigned items will load here.
                  </p>
                ) : (
                  grnLines.map((l) => (
                    <div key={l.variantId} className="rounded-xl border p-3 space-y-2.5" style={{ background: "var(--pos-card)", borderColor: "var(--pos-border)" }}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-white truncate">{l.productName}</p>
                          <p className="text-[11px] truncate" style={{ color: "var(--pos-muted)" }}>{l.sku}</p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button type="button" onClick={() => updateGrnQuantity(l.variantId, Math.max(1, l.quantity - 1))} className="h-7 w-7 rounded flex items-center justify-center transition-all hover:opacity-80" style={{ background: "var(--pos-input)" }} aria-label="Remove">
                            <Minus className="h-3.5 w-3.5 text-white" />
                          </button>
                          <span className="text-white text-sm font-bold w-7 text-center select-none tabular-nums">{l.quantity}</span>
                          <button type="button" onClick={() => updateGrnQuantity(l.variantId, l.quantity + 1)} className="h-7 w-7 rounded flex items-center justify-center transition-all hover:opacity-80" style={{ background: "var(--pos-input)" }} aria-label="Add">
                            <Plus className="h-3.5 w-3.5 text-white" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeGrnItem(l.variantId)}
                            className="p-1 rounded hover:bg-white/10 ml-0.5"
                           aria-label="Delete">
                            <Trash2 className="h-3.5 w-3.5" style={{ color: "#ef4444" }} />
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[11px] font-semibold block mb-1" style={{ color: "var(--pos-muted)" }}>Buying</label>
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={lineCosts[l.variantId] ?? ""}
                            title="The product's existing cost. Only authorised roles (manager / inventory / finance) can change it."
                            onChange={(e) => setLineCosts((prev) => ({ ...prev, [l.variantId]: e.target.value }))}
                            className={INPUT_CLS}
                            style={INPUT_STYLE}
                          />
                        </div>
                        {showExpiry && (
                          <div>
                            <label className="text-[11px] font-semibold block mb-1" style={{ color: "var(--pos-muted)" }}>Expiry</label>
                            <input
                              type="date"
                              value={lineExpiries[l.variantId] ?? ""}
                              onChange={(e) => setLineExpiries((prev) => ({ ...prev, [l.variantId]: e.target.value }))}
                              className={INPUT_CLS}
                              style={INPUT_STYLE}
                            />
                          </div>
                        )}
                        {showBatch && (
                          <div>
                            <label className="text-[11px] font-semibold block mb-1" style={{ color: "var(--pos-muted)" }}>Batch</label>
                            <input
                              value={lineBatches[l.variantId] ?? ""}
                              onChange={(e) => setLineBatches((prev) => ({ ...prev, [l.variantId]: e.target.value }))}
                              placeholder="Optional"
                              className={`${INPUT_CLS} font-mono`}
                              style={INPUT_STYLE}
                            />
                          </div>
                        )}
                      </div>
                      <div className="flex items-center justify-between pt-1 border-t" style={{ borderColor: "var(--pos-border)" }}>
                        <p className="text-[11px]" style={{ color: "var(--pos-muted)" }}>Line total</p>
                        <p className="text-sm font-bold text-white tabular-nums">LKR {formatNumber(l.lineTotal)}</p>
                      </div>
                      {l.product?.stockDecreased && (
                        <p className="text-[11px] flex items-center gap-1" style={{ color: "var(--pos-warn-soft)" }}>
                          <AlertTriangle className="h-3 w-3" /> Stock down since last GRN
                        </p>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Pay supplier now */}
          <div
            className="rounded-xl border p-3 space-y-2.5 shrink-0"
            style={{ background: "var(--pos-panel)", borderColor: payNow ? "rgba(16,185,129,0.45)" : "var(--pos-border)" }}
          >
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-xs font-bold text-white cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={payNow}
                  onChange={(e) => setPayNow(e.target.checked)}
                  disabled={busy}
                  className="h-4 w-4 rounded accent-emerald-500"
                />
                <Banknote className="h-4 w-4" style={{ color: "var(--pos-success-soft)" }} />
                Pay supplier now
              </label>
              <span className="text-[11px]" style={{ color: "var(--pos-muted)" }}>
                GRN total <span className="font-bold text-white tabular-nums">LKR {formatNumber(total)}</span>
              </span>
            </div>
            {payNow && (
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-[11px] font-semibold block mb-1" style={{ color: "var(--pos-muted)" }}>Amount (LKR)</label>
                  <input
                    type="number"
                    min={0.01}
                    step="0.01"
                    value={payAmount}
                    onChange={(e) => {
                      setPayAmount(e.target.value);
                      setPayAmountTouched(true);
                    }}
                    disabled={busy}
                    className={INPUT_CLS}
                    style={INPUT_STYLE}
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold block mb-1" style={{ color: "var(--pos-muted)" }}>Method</label>
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value)}
                    disabled={busy}
                    className={INPUT_CLS}
                    style={INPUT_STYLE}
                  >
                    <option value="CASH">Cash</option>
                    <option value="CARD">Card</option>
                    <option value="BANK_TRANSFER">Bank</option>
                    <option value="CHEQUE">Cheque</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-semibold block mb-1" style={{ color: "var(--pos-muted)" }}>Reference</label>
                  <input
                    value={payReference}
                    onChange={(e) => setPayReference(e.target.value)}
                    placeholder="Optional"
                    disabled={busy}
                    className={INPUT_CLS}
                    style={INPUT_STYLE}
                  />
                </div>
                {payMethod === "CHEQUE" && (
                  <>
                    <div>
                      <label className="text-[11px] font-semibold block mb-1" style={{ color: "var(--pos-muted)" }}>Cheque # *</label>
                      <input
                        value={chequeNumber}
                        onChange={(e) => setChequeNumber(e.target.value)}
                        disabled={busy}
                        className={`${INPUT_CLS} font-mono`}
                        style={INPUT_STYLE}
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold block mb-1" style={{ color: "var(--pos-muted)" }}>Cheque Date</label>
                      <input
                        type="date"
                        value={chequeDueDate}
                        min="2000-01-01"
                        max="2099-12-31"
                        onChange={(e) => setChequeDueDate(e.target.value)}
                        disabled={busy}
                        className={INPUT_CLS}
                        style={INPUT_STYLE}
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold block mb-1" style={{ color: "var(--pos-muted)" }}>Bank</label>
                      <input
                        value={chequeBankName}
                        onChange={(e) => setChequeBankName(e.target.value)}
                        disabled={busy}
                        className={INPUT_CLS}
                        style={INPUT_STYLE}
                      />
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => void postQuickGrn()}
            disabled={busy || grnLines.length === 0}
            className="h-12 gap-2 w-full shrink-0 rounded-xl flex items-center justify-center text-sm font-bold transition-all hover:opacity-90 active:scale-[0.99] disabled:opacity-40 disabled:cursor-not-allowed"
            style={{
              background: payNow
                ? "linear-gradient(135deg,var(--pos-success-2),#0d9488)"
                : "var(--pos-accent-grad)",
              color: "#fff",
              boxShadow: payNow ? "0 4px 16px rgba(16,185,129,0.35)" : "0 4px 16px rgba(var(--pos-accent-rgb),0.35)",
            }}
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : payNow ? <Banknote className="h-4 w-4" /> : <PackageCheck className="h-4 w-4" />}
            {payNow ? "Post GRN & Pay Supplier" : "Post Quick GRN Bill"}
          </button>
        </div>
      </div>
    </div>
  );
}