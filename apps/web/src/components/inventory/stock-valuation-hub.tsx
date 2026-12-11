"use client";

import * as React from "react";
import { AlertTriangle, Boxes, Coins, Percent, RefreshCw, Tag, Wallet } from "lucide-react";
import type { ColumnDef } from "@tanstack/react-table";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { parseApiList } from "@/lib/parse-api-list";
import { formatNumber } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageKpiGrid, pageKpi } from "@/components/ui/page-kpi";
import { ClientSideTable, DataTableColumnHeader } from "@/components/table";

type CategoryRow = { categoryId: string | null; name: string; items: number; units: number; costValue: number; retailValue: number; marginPercent: number };
type ItemRow = { variantId: string; productName: string; sku: string; units: number; unitCost: number; costValue: number; retailValue: number };
type Valuation = {
  asOf: string;
  totals: { items: number; units: number; costValue: number; retailValue: number; potentialMargin: number; marginPercent: number };
  byCategory: CategoryRow[];
  topItems: ItemRow[];
  negativeItems: number;
  noCostItems: number;
};
type Category = { id: string; name: string };

const money = (n: number) => `LKR ${formatNumber(n)}`;

export function StockValuationHub() {
  const [data, setData] = React.useState<Valuation | null>(null);
  const [categories, setCategories] = React.useState<Category[]>([]);
  const [categoryId, setCategoryId] = React.useState("");
  const [loading, setLoading] = React.useState(true);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const r = await api.get<Valuation>(`/inventory/valuation${categoryId ? `?categoryId=${encodeURIComponent(categoryId)}` : ""}`);
      setData(r.data);
    } catch (e: unknown) {
      toast.error((e as Error).message ?? "Could not load the stock valuation");
    } finally {
      setLoading(false);
    }
  }, [categoryId]);
  React.useEffect(() => { void load(); }, [load]);
  React.useEffect(() => {
    api.get<Category[] | { data: Category[] }>("/categories?limit=200").then((r) => setCategories(parseApiList<Category>(r.data))).catch(() => setCategories([]));
  }, []);

  const categoryColumns = React.useMemo<ColumnDef<CategoryRow>[]>(() => [
    { id: "name", accessorKey: "name", header: ({ column }) => <DataTableColumnHeader column={column} title="Category" />, cell: ({ row }) => <span className="font-medium">{row.original.name}</span> },
    { id: "items", accessorKey: "items", header: ({ column }) => <DataTableColumnHeader column={column} title="Items" />, cell: ({ row }) => <span className="tabular-nums">{formatNumber(row.original.items)}</span> },
    { id: "units", accessorKey: "units", header: ({ column }) => <DataTableColumnHeader column={column} title="Units" />, cell: ({ row }) => <span className="tabular-nums">{formatNumber(row.original.units)}</span> },
    { id: "cost", accessorKey: "costValue", header: ({ column }) => <DataTableColumnHeader column={column} title="Cost value" />, cell: ({ row }) => <span className="tabular-nums font-semibold">{money(row.original.costValue)}</span> },
    { id: "retail", accessorKey: "retailValue", header: ({ column }) => <DataTableColumnHeader column={column} title="Retail value" />, cell: ({ row }) => <span className="tabular-nums">{money(row.original.retailValue)}</span> },
    { id: "margin", accessorKey: "marginPercent", header: ({ column }) => <DataTableColumnHeader column={column} title="Margin" />, cell: ({ row }) => <span className="tabular-nums">{row.original.marginPercent}%</span> },
  ], []);

  const itemColumns = React.useMemo<ColumnDef<ItemRow>[]>(() => [
    {
      id: "item",
      accessorKey: "productName",
      header: ({ column }) => <DataTableColumnHeader column={column} title="Item" />,
      cell: ({ row }) => (
        <div>
          <p className="font-medium">{row.original.productName}</p>
          <p className="text-xs text-muted-foreground">{row.original.sku}</p>
        </div>
      ),
    },
    { id: "sku", accessorKey: "sku", header: ({ column }) => <DataTableColumnHeader column={column} title="SKU" />, cell: ({ row }) => <span className="text-xs">{row.original.sku}</span> },
    { id: "units", accessorKey: "units", header: ({ column }) => <DataTableColumnHeader column={column} title="Units" />, cell: ({ row }) => <span className="tabular-nums">{formatNumber(row.original.units)}</span> },
    { id: "unitCost", accessorKey: "unitCost", header: ({ column }) => <DataTableColumnHeader column={column} title="Unit cost" />, cell: ({ row }) => <span className="tabular-nums">{formatNumber(row.original.unitCost)}</span> },
    { id: "cost", accessorKey: "costValue", header: ({ column }) => <DataTableColumnHeader column={column} title="Cost value" />, cell: ({ row }) => <span className="tabular-nums font-semibold">{money(row.original.costValue)}</span> },
  ], []);

  const t = data?.totals;

  return (
    <div className="page-shell">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <p className="page-description text-sm text-muted-foreground">The money tied up in the stock on the shelves: at what you paid, and at what it sells for.</p>
        <div className="flex items-center gap-2 flex-wrap">
          <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} aria-label="Category" className="h-9 rounded-md border bg-background px-3 text-sm">
            <option value="">All categories</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <Button variant="outline" onClick={() => void load()} disabled={loading}><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />Refresh</Button>
        </div>
      </div>

      <PageKpiGrid
        loading={loading && !data}
        cols={4}
        items={[
          { ...pageKpi("Stock at cost", t ? money(t.costValue) : "-", Wallet, "primary"), sub: t ? `${formatNumber(t.items)} items · ${formatNumber(t.units)} units` : undefined },
          { ...pageKpi("Stock at retail", t ? money(t.retailValue) : "-", Coins, "neutral"), sub: "If everything sold at the shelf price" },
          { ...pageKpi("Potential margin", t ? money(t.potentialMargin) : "-", Percent, "success"), sub: t ? `${t.marginPercent}% of retail` : undefined },
          { ...pageKpi("Valued as of", data ? new Date(data.asOf).toLocaleTimeString("en-LK", { hour: "2-digit", minute: "2-digit" }) : "-", Boxes, "info"), sub: data ? new Date(data.asOf).toLocaleDateString("en-LK", { dateStyle: "medium" }) : undefined },
        ]}
      />

      {data && (data.negativeItems > 0 || data.noCostItems > 0) && (
        <div className="rounded-lg border border-warning/40 bg-warning/10 px-4 py-3 text-sm space-y-1" role="status">
          {data.negativeItems > 0 && <p className="flex items-start gap-2"><AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" /><span><b>{data.negativeItems}</b> item{data.negativeItems === 1 ? " has" : "s have"} negative stock (sold before it was booked in). They are not valued; book the purchases in.</span></p>}
          {data.noCostItems > 0 && <p className="flex items-start gap-2"><AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" /><span><b>{data.noCostItems}</b> item{data.noCostItems === 1 ? " has" : "s have"} no cost price, so the cost value is understated. Set the cost on the product, or receive them through a GRN.</span></p>}
        </div>
      )}

      {data && data.byCategory.length > 1 && (() => {
        const palette = ["#2563eb", "#10b981", "#f59e0b", "#a855f7", "#ec4899", "#06b6d4"];
        const total = data.byCategory.reduce((s, c) => s + c.costValue, 0) || 1;
        const top = data.byCategory.slice(0, 6);
        const rest = data.byCategory.slice(6).reduce((s, c) => s + c.costValue, 0);
        const parts = [...top.map((c, i) => ({ name: c.name, value: c.costValue, color: palette[i] })), ...(rest > 0 ? [{ name: "Other", value: rest, color: "#94a3b8" }] : [])];
        return (
          <section className="rounded-xl border bg-card p-4 space-y-3" aria-label="Share of stock value by category">
            <h2 className="text-sm font-semibold">Where the stock value sits</h2>
            <div className="flex h-3 w-full overflow-hidden rounded-full bg-muted">
              {parts.map((p) => <div key={p.name} title={`${p.name}: ${Math.round((p.value / total) * 100)}%`} style={{ width: `${(p.value / total) * 100}%`, background: p.color }} />)}
            </div>
            <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs">
              {parts.map((p) => (
                <li key={p.name} className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm" style={{ background: p.color }} aria-hidden />
                  <span className="font-medium">{p.name}</span>
                  <span className="text-muted-foreground tabular-nums">{Math.round((p.value / total) * 100)}%</span>
                </li>
              ))}
            </ul>
          </section>
        );
      })()}

      {data && data.byCategory.length === 0 ? (
        <EmptyState icon={Tag} title="No stock to value" description="Receive stock (GRN) or add opening stock, and its value shows up here." />
      ) : (
        <>
          <section className="space-y-2">
            <h2 className="text-sm font-semibold">By category</h2>
            <ClientSideTable
              fillHeight={false}
              data={data?.byCategory ?? []}
              columns={categoryColumns}
              pageCount={Math.ceil((data?.byCategory.length ?? 0) / 10) || 1}
              searchableColumns={[{ id: "name", title: "Category" }]}
              filterableColumns={[]}
              isShowExportButtons={{ isShow: true, fileName: "stock-valuation-by-category" }}
            />
          </section>
          <section className="space-y-2">
            <h2 className="text-sm font-semibold">Where the money is: top items at cost</h2>
            <ClientSideTable
              fillHeight={false}
              data={data?.topItems ?? []}
              columns={itemColumns}
              pageCount={Math.ceil((data?.topItems.length ?? 0) / 10) || 1}
              searchableColumns={[{ id: "item", title: "Item" }, { id: "sku", title: "SKU" }]}
              filterableColumns={[]}
              isShowExportButtons={{ isShow: true, fileName: "stock-valuation-top-items" }}
            />
          </section>
        </>
      )}
    </div>
  );
}
