"use client";

import * as React from "react";
import Link from "next/link";
import { CheckCircle2, Loader2, PackagePlus, RefreshCw, ShoppingCart } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { formatNumber } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { TableStatusBadge } from "@/components/ui/table-status-badge";
import { groupReorderLines, reorderStatusLabel, type ReorderLine } from "@/lib/reorder";

type Plan = { lookbackDays: number; lines: ReorderLine[] };

const STATUS_VARIANT: Record<string, "danger" | "warning"> = { OUT: "danger", COVER_LOW: "warning", BELOW_POINT: "warning" };

export function ReorderHub() {
  const [plan, setPlan] = React.useState<Plan | null>(null);
  const [loading, setLoading] = React.useState(true);
  /** variantId -> quantity the user wants to order (editable); absent = not selected. */
  const [picked, setPicked] = React.useState<Record<string, number>>({});
  const [creating, setCreating] = React.useState(false);
  const [created, setCreated] = React.useState<{ poNumber: string; supplier: string; lines: number }[]>([]);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const r = await api.get<Plan>("/inventory/reorder-plan");
      setPlan(r.data);
      // Everything with a supplier starts selected, at the suggested quantity.
      const next: Record<string, number> = {};
      for (const l of r.data.lines) if (l.supplierId) next[l.variantId] = l.suggestedQty;
      setPicked(next);
    } catch (e: unknown) {
      toast.error((e as Error).message ?? "Could not load the reorder plan");
    } finally {
      setLoading(false);
    }
  }, []);
  React.useEffect(() => { void load(); }, [load]);

  const groups = React.useMemo(() => groupReorderLines(plan?.lines ?? []), [plan]);
  const selected = (plan?.lines ?? []).filter((l) => l.supplierId && picked[l.variantId] > 0);
  const selectedTotal = selected.reduce((s, l) => s + picked[l.variantId] * l.unitCost, 0);

  const createDrafts = async () => {
    if (!selected.length) return;
    setCreating(true);
    const done: { poNumber: string; supplier: string; lines: number }[] = [];
    try {
      for (const g of groups) {
        if (!g.supplierId) continue;
        const lines = g.lines.filter((l) => picked[l.variantId] > 0);
        if (!lines.length) continue;
        const lead = Math.max(...lines.map((l) => l.leadTimeDays ?? 0), 0);
        const expected = new Date(Date.now() + lead * 86_400_000).toISOString().slice(0, 10);
        const key = `reorder-${g.supplierId}-${Date.now().toString(36)}`.slice(0, 64);
        const r = await api.post<{ poNumber: string }>("/purchases", {
          supplierId: g.supplierId,
          expectedDate: lead > 0 ? expected : undefined,
          notes: "Created from the reorder plan",
          reference: "Reorder plan",
          clientRequestId: key,
          items: lines.map((l) => ({
            variantId: l.variantId,
            productName: l.productName,
            variantName: l.variantName,
            sku: l.sku,
            orderedQty: picked[l.variantId],
            unitCost: l.unitCost,
          })),
        });
        done.push({ poNumber: r.data.poNumber, supplier: g.supplierName ?? "Supplier", lines: lines.length });
      }
      setCreated(done);
      toast.success(`${done.length} draft purchase order${done.length === 1 ? "" : "s"} created`);
      void load();
    } catch (e: unknown) {
      if (done.length) setCreated(done);
      toast.error(`${(e as Error).message ?? "Could not create the purchase order"}${done.length ? ` (${done.length} were created before this)` : ""}`);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="page-shell">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <p className="page-description text-sm text-muted-foreground">What to buy and how much: from what is on the shelf, what is already ordered, how fast it sells and how long the supplier takes.</p>
        <Button variant="outline" onClick={() => void load()} disabled={loading}><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />Refresh</Button>
      </div>

      {created.length > 0 && (
        <div className="rounded-lg border border-success/40 bg-success/10 px-4 py-3 text-sm space-y-1">
          <p className="flex items-center gap-2 font-semibold"><CheckCircle2 className="h-4 w-4 text-success-text" />Draft purchase orders created</p>
          <ul className="text-muted-foreground">
            {created.map((c) => <li key={c.poNumber}><b className="text-foreground">{c.poNumber}</b> · {c.supplier} · {c.lines} item{c.lines === 1 ? "" : "s"}</li>)}
          </ul>
          <Link href="/purchases" className="text-primary underline text-sm font-medium">Review and send them in Purchases</Link>
        </div>
      )}

      {loading && !plan ? (
        <div className="py-20 flex justify-center"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      ) : !plan || plan.lines.length === 0 ? (
        <EmptyState icon={ShoppingCart} compact={false} title="Nothing to reorder right now" description="Everything is above its reorder point and covers the supplier lead time. Items without a reorder point set are not watched: set one on the product." />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card px-4 py-3">
            <p className="text-sm"><b>{plan.lines.length}</b> item{plan.lines.length === 1 ? "" : "s"} to reorder · sales speed from the last {plan.lookbackDays} days</p>
            <div className="ml-auto flex items-center gap-3">
              <p className="text-sm tabular-nums">{selected.length} selected · <b>LKR {formatNumber(selectedTotal)}</b> at last cost</p>
              <Button onClick={() => void createDrafts()} disabled={creating || selected.length === 0} className="gap-2">
                {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <PackagePlus className="h-4 w-4" />}Create draft purchase orders
              </Button>
            </div>
          </div>

          {groups.map((g) => (
            <div key={g.supplierId ?? "none"} className="rounded-xl border bg-card overflow-hidden">
              <div className={`px-4 py-3 border-b flex items-center gap-3 flex-wrap ${g.supplierId ? "bg-muted/30" : "bg-warning/5"}`}>
                <span className={`h-9 w-9 rounded-lg flex items-center justify-center text-sm font-bold shrink-0 ${g.supplierId ? "bg-primary/10 text-primary" : "bg-warning/15 text-warning-text"}`} aria-hidden>
                  {(g.supplierName ?? "?").trim().charAt(0).toUpperCase() || "?"}
                </span>
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold truncate">{g.supplierName ?? "No supplier set"}</h2>
                  {g.supplierId ? (
                    <p className="text-xs text-muted-foreground">{g.lines.length} item{g.lines.length === 1 ? "" : "s"}{g.lines.some((l) => l.leadTimeDays) ? ` · delivers in about ${Math.max(...g.lines.map((l) => l.leadTimeDays ?? 0))} days` : ""}</p>
                  ) : (
                    <p className="text-xs text-muted-foreground">Assign a supplier to these items (Suppliers → Products) so they can be ordered from here.</p>
                  )}
                </div>
                {g.supplierId && (() => {
                  const chosen = g.lines.filter((l) => (picked[l.variantId] ?? 0) > 0);
                  const sub = chosen.reduce((s, l) => s + picked[l.variantId] * l.unitCost, 0);
                  return (
                    <p className="ml-auto text-sm tabular-nums text-right">
                      <span className="text-muted-foreground">{chosen.length} selected · </span><b>LKR {formatNumber(sub)}</b>
                    </p>
                  );
                })()}
              </div>
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wide text-muted-foreground border-b">
                    {g.supplierId && <th className="px-4 py-2 w-8" />}
                    <th className="px-3 py-2 font-semibold">Item</th>
                    <th className="px-3 py-2 font-semibold">Status</th>
                    <th className="px-3 py-2 font-semibold text-right">Available</th>
                    <th className="px-3 py-2 font-semibold text-right">On order</th>
                    <th className="px-3 py-2 font-semibold text-right">Sells / day</th>
                    <th className="px-3 py-2 font-semibold text-right">Lasts</th>
                    <th className="px-3 py-2 font-semibold text-right w-28">Order qty</th>
                    <th className="px-3 py-2 font-semibold text-right">Cost</th>
                  </tr>
                </thead>
                <tbody>
                  {g.lines.map((l) => {
                    const on = (picked[l.variantId] ?? 0) > 0;
                    return (
                      <tr key={l.variantId} className="border-b last:border-0">
                        {g.supplierId && (
                          <td className="px-4 py-2.5">
                            <input
                              type="checkbox"
                              checked={on}
                              onChange={(e) => setPicked((p) => ({ ...p, [l.variantId]: e.target.checked ? l.suggestedQty : 0 }))}
                              aria-label={`Order ${l.productName}`}
                            />
                          </td>
                        )}
                        <td className="px-3 py-2.5">
                          <p className="font-medium">{l.productName}</p>
                          <p className="text-xs text-muted-foreground">{l.sku}{l.categoryName ? ` · ${l.categoryName}` : ""}</p>
                        </td>
                        <td className="px-3 py-2.5"><TableStatusBadge status={l.status.toLowerCase()} label={reorderStatusLabel(l.status)} variant={STATUS_VARIANT[l.status] ?? "warning"} /></td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{formatNumber(l.available)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-muted-foreground">{l.onOrder > 0 ? formatNumber(l.onOrder) : "-"}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-muted-foreground">{l.dailySales > 0 ? l.dailySales : "-"}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-muted-foreground">{l.daysOfCover === null ? "-" : `${l.daysOfCover} d`}</td>
                        <td className="px-3 py-2 text-right">
                          {g.supplierId ? (
                            <input
                              type="number"
                              min={0}
                              step="any"
                              value={picked[l.variantId] ?? ""}
                              onChange={(e) => setPicked((p) => ({ ...p, [l.variantId]: Math.max(0, Number(e.target.value) || 0) }))}
                              aria-label={`Quantity of ${l.productName}`}
                              className="w-24 h-9 rounded-md border bg-background px-2 text-right tabular-nums"
                            />
                          ) : (
                            <span className="tabular-nums text-muted-foreground">{formatNumber(l.suggestedQty)}</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-muted-foreground">{l.unitCost > 0 ? formatNumber(l.unitCost) : "-"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ))}
        </>
      )}
    </div>
  );
}
