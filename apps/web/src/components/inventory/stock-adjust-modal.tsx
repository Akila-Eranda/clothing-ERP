"use client";

import { useState, useEffect } from "react";
import { X, ArrowUpDown, Loader2, Plus, Minus, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { modalBarFooterClass } from "@/components/ui/modal-footer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { parseQty } from "@/lib/utils";
import { useShopProfile, hasExpiryTracking, hasBatchTracking } from "@/lib/use-shop-profile";
import { useAuthStore } from "@/stores/auth-store";
import { reasonRequired, reasonsFor, withReason } from "@/lib/stock-reasons";
import { bypassesWorkflowApproval } from "@/lib/workflow-access";

export interface InventoryItem {
  id: string;
  variantId: string;
  quantity: number;
  reservedQty?: number;
  damagedQty?: number;
  returnedQty?: number;
  reorderPoint?: number | null;
  locationLabel?: string | null;
  variant: {
    id: string;
    name: string;
    sku: string;
    product: { id: string; name: string; category?: { name: string } | null };
  };
}

interface Props {
  open: boolean;
  onClose: () => void;
  onAdjusted: () => void;
  item?: InventoryItem | null;
}

const MOVEMENT_TYPES = [
  { value: "ADJUSTMENT", label: "Manual Adjustment", icon: RotateCcw, desc: "Set stock to exact quantity" },
  { value: "PURCHASE",   label: "Purchase / Restock", icon: Plus,        desc: "Add stock from purchase" },
  { value: "RETURN",     label: "Customer Return",    icon: Plus,        desc: "Add stock from return" },
  { value: "SALE",       label: "Sale Correction",    icon: Minus,       desc: "Deduct stock (correction)" },
  { value: "DAMAGE",     label: "Damage / Write-off", icon: Minus,       desc: "Remove damaged stock" },
];

export function StockAdjustModal({ open, onClose, onAdjusted, item }: Props) {
  const profile = useShopProfile();
  const { user } = useAuthStore();
  const adminBypass = bypassesWorkflowApproval(user?.role);
  const showBatch = hasBatchTracking(profile);
  const showExpiry = hasExpiryTracking(profile);
  const [movementType, setMovementType] = useState("ADJUSTMENT");
  const [quantity, setQuantity]         = useState("");
  const [batchNumber, setBatchNumber]   = useState("");
  const [expiryDate, setExpiryDate]     = useState("");
  const [manufactureDate, setManufactureDate] = useState("");
  const [notes, setNotes]               = useState("");
  const [reason, setReason]             = useState("");
  const [loading, setLoading]           = useState(false);

  useEffect(() => {
    if (open) {
      setMovementType("ADJUSTMENT");
      setQuantity(item ? String(item.quantity) : "");
      setBatchNumber("");
      setExpiryDate("");
      setManufactureDate("");
      setNotes("");
      setReason("");
    }
  }, [open, item]);

  // A reason of one kind of adjustment does not carry over to another.
  useEffect(() => { setReason(""); }, [movementType]);

  const handleClose = () => { onClose(); };

  const submit = async () => {
    if (!item) return;
    const qty = parseQty(quantity, NaN);
    if (isNaN(qty) || qty < 0) { toast.error("Enter a valid quantity"); return; }
    if (reasonRequired(movementType) && !reason) { toast.error("Choose a reason for this adjustment"); return; }
    setLoading(true);
    try {
      const needsApproval = !adminBypass && (movementType === "ADJUSTMENT" || movementType === "DAMAGE");
      const endpoint = needsApproval ? "/inventory/adjust/request" : "/inventory/adjust";
      await api.post(endpoint, {
        variantId: item.variantId,
        quantity: qty,
        movementType,
        notes: withReason(reason, notes),
        ...(showBatch && batchNumber ? { batchNumber } : {}),
        ...(showExpiry && expiryDate ? { expiryDate } : {}),
        ...((showBatch || showExpiry) && manufactureDate ? { manufactureDate } : {}),
      });
      toast.success(
        needsApproval
          ? "Adjustment submitted for approval — check Workflows"
          : "Stock adjusted successfully",
      );
      onAdjusted();
      handleClose();
    } catch (e: unknown) {
      toast.error((e as Error).message ?? "Adjustment failed");
    } finally { setLoading(false); }
  };

  if (!open || !item) return null;

  // Changing the kind of adjustment clears a reason that no longer applies.
  const selected = MOVEMENT_TYPES.find((m) => m.value === movementType);

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
      onClick={(e) => { if (e.target === e.currentTarget) handleClose(); }}>
      <div className="bg-background rounded-2xl shadow-2xl w-full max-w-md border overflow-hidden">
        {/* Header */}
        <div className="flex items-center gap-3 px-6 py-4 border-b">
          <div className="h-9 w-9 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
            <ArrowUpDown className="h-4.5 w-4.5 text-primary" />
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-base font-bold">Stock Adjustment</h2>
            <p className="text-xs text-muted-foreground truncate">{item.variant.product.name} — {item.variant.name}</p>
          </div>
          <button onClick={handleClose} className="p-1.5 rounded-lg hover:bg-muted transition-colors shrink-0" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-4">
          {/* Current stock */}
          <div className="flex gap-3">
            <div className="flex-1 rounded-xl bg-muted/30 border p-3 text-center">
              <p className="text-xs text-muted-foreground">Current Stock</p>
              <p className="text-2xl font-black mt-0.5">{item.quantity}</p>
            </div>
            <div className="flex-1 rounded-xl bg-muted/30 border p-3 text-center">
              <p className="text-xs text-muted-foreground">SKU</p>
              <p className="text-sm font-mono font-bold mt-1 truncate">{item.variant.sku}</p>
            </div>
          </div>

          {/* Movement type */}
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">Movement Type</Label>
            <Select value={movementType} onValueChange={setMovementType}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {MOVEMENT_TYPES.map((m) => (
                  <SelectItem key={m.value} value={m.value}>
                    <span className="font-medium">{m.label}</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {selected && (
              <p className="text-[11px] text-muted-foreground">{selected.desc}</p>
            )}
          </div>

          {/* Quantity */}
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">
              {movementType === "ADJUSTMENT" ? "New Total Quantity" : "Quantity"}
              {item && item.quantity < 0 && movementType === "ADJUSTMENT" && (
                <button
                  type="button"
                  className="ml-2 text-[11px] font-semibold text-destructive-text underline"
                  onClick={() => setQuantity("0")}
                >
                  Set to 0 (clear minus {item.quantity})
                </button>
              )}
            </Label>
            <Input
              type="number" min={0} step="any" placeholder="0" value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && submit()}
              autoFocus
            />
            {movementType !== "ADJUSTMENT" && quantity && !isNaN(parseQty(quantity, NaN)) && (
              <p className="text-[11px] text-muted-foreground">
                New total:{" "}
                <span className="font-semibold text-foreground">
                  {["SALE","TRANSFER_OUT","DAMAGE"].includes(movementType)
                    ? Math.max(0, item.quantity - parseQty(quantity, NaN))
                    : item.quantity + parseQty(quantity, NaN)}
                </span>
              </p>
            )}
          </div>

          {(showBatch || showExpiry) && (movementType === "PURCHASE" || movementType === "RETURN" || movementType === "ADJUSTMENT") && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {showBatch && (
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Batch Number</Label>
                  <Input value={batchNumber} onChange={(e) => setBatchNumber(e.target.value)} placeholder="e.g. BATCH-2026-001" />
                </div>
              )}
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Manufacturing Date</Label>
                <Input type="date" value={manufactureDate} onChange={(e) => setManufactureDate(e.target.value)} />
              </div>
              {showExpiry && (
                <div className="space-y-1.5 sm:col-span-2">
                  <Label className="text-xs font-semibold">Expiry Date</Label>
                  <Input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} />
                </div>
              )}
            </div>
          )}

          {/* Reason */}
          {reasonsFor(movementType).length > 0 && (
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Reason {reasonRequired(movementType) ? <span className="text-destructive-text">*</span> : null}</Label>
              <div className="flex flex-wrap gap-1.5">
                {reasonsFor(movementType).map((r) => (
                  <Button key={r} type="button" size="sm" variant={reason === r ? "success" : "chip"} onClick={() => setReason(reason === r ? "" : r)} aria-pressed={reason === r}>{r}</Button>
                ))}
              </div>
            </div>
          )}

          {/* Notes */}
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">Notes <span className="text-muted-foreground font-normal">(optional)</span></Label>
            <Textarea rows={2} placeholder="Reason for adjustment..." value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
        </div>

        <div className={modalBarFooterClass}>
          <Button variant="outline" onClick={handleClose} disabled={loading}>Cancel</Button>
          <Button onClick={submit} disabled={loading} className="gap-1.5 min-w-[120px]">
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ArrowUpDown className="h-3.5 w-3.5" />}
            Apply Adjustment
          </Button>
        </div>
      </div>
    </div>
  );
}
