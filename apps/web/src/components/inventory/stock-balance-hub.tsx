"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, ArrowDownToLine, ArrowUpFromLine, Boxes, CheckCircle2, Package, RefreshCw, Scale } from "lucide-react";
import type { ColumnDef } from "@tanstack/react-table";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { parseApiList } from "@/lib/parse-api-list";
import { formatNumber } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageKpiGrid, pageKpi } from "@/components/ui/page-kpi";
import { TableStatusBadge } from "@/components/ui/table-status-badge";
import { ClientSideTable, DataTableColumnHeader } from "@/components/table";
import { rangeFor, type DatePreset } from "@/lib/date-presets";

type Row = {
  variantId: string; productName: string; sku: string; barcode: string | null; unit: string | null; categoryName: string | null;
  opening: number; received: number; transferIn: number; sold: number; returned: number; transferOut: number; adjusted: number; damaged: number;
  closing: number; status: "OK" | "GAP" | "OUTSIDE_LEDGER"; difference: number; moved: boolean;
};
type Report = {
  from: string; to: string; approximate: boolean; includesNow: boolean; truncated?: boolean;
  totals: { items: number; moved: number; opening: number; received: number; transferIn: number; sold: number; returned: number; transferOut: number; adjusted: number; damaged: number; closing: number; outOfBalance: number };
  rows: Row[];
};
type Category = { id: string; name: string };

const PRESETS: { id: DatePreset; label: string }[] = [
  { id: "today", label: "Today" }, { id: "yesterday", label: "Yesterday" }, { id: "last7", label: "Last 7 days" },
  { id: "month", label: "This month" }, { id: "lastMonth", label: "Last month" },
];
const CHECK_LABEL = { GAP: "Ledger gap", OUTSIDE_LEDGER: "Changed outside ledger" } as const;

const signed = (n: number) => (n === 0 ? "-" : `${n > 0 ? "+" : ""}${formatNumber(n)}`);

function qtyColumn(id: keyof Row, title: string, strong = false): ColumnDef<Row> {
  return {
    id: String(id),
    accessorKey: id,
    header: ({ column }) => <DataTableColumnHeader column={column} title={title} />,
    cell: ({ row }) => {
      const v = row.original[id] as number;
      return <span className={`tabular-nums ${strong ? "font-bold" : ""}`}>{id === "opening" || id === "closing" ? formatNumber(v) : signed(v)}</span>;
    },
  };
}

export function StockBalanceHub() {
  const [preset, setPreset] = React.useState<DatePreset | "custom">("today");
  const [range, setRange] = React.useState(() => rangeFor("today"));
  const [categoryId, setCategoryId] = React.useState("");
  const [includeIdle, setIncludeIdle] = React.useState(false);
  const [onlyIssues, setOnlyIssues] = React.useState(false);
  const [categories, setCategories] = React.useState<Category[]>([]);
  const [report, setReport] = React.useState<Report | null>(null);
  const [loading, setLoading] = React.useState(true);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams({ from: range.from, to: range.to });
      if (categoryId) q.set("categoryId", categoryId);
      if (includeIdle) q.set("includeIdle", "1");
      if (onlyIssues) q.set("onlyIssues", "1");
      const r = await api.get<Report>(`/inventory/stock-balance?${q.toString()}`);
      setReport(r.data);
    } catch (e: unknown) {
      toast.error((e as Error).message ?? "Could not load the stock balance");
    } finally {
      setLoading(false);
    }
  }, [range, categoryId, includeIdle, onlyIssues]);
  React.useEffect(() => { void load(); }, [load]);
  React.useEffect(() => {
    api.get<Category[] | { data: Category[] }>("/categories?limit=200").then((r) => setCategories(parseApiList<Category>(r.data))).catch(() => setCategories([]));
  }, []);

  const columns = React.useMemo<ColumnDef<Row>[]>(() => [
    {
      id: "item",
      accessorFn: (r) => r.productName,
      header: ({ column }) => <DataTableColumnHeader column={column} title="Item" />,
      cell: ({ row }) => (
        <div>
          <p className="font-medium">{row.original.productName}</p>
          <p className="text-xs text-muted-foreground">{row.original.sku}{row.original.categoryName ? ` · ${row.original.categoryName}` : ""}</p>
        </div>
      ),
    },
    { id: "sku", accessorKey: "sku", header: ({ column }) => <DataTableColumnHeader column={column} title="SKU" />, cell: ({ row }) => <span className="text-xs">{row.original.sku}</span> },
    qtyColumn("opening", "Opening"),
    qtyColumn("received", "Received"),
    qtyColumn("transferIn", "Transfer in"),
    qtyColumn("returned", "Returns"),
    qtyColumn("sold", "Sold"),
    qtyColumn("transferOut", "Transfer out"),
    qtyColumn("adjusted", "Adjusted"),
    qtyColumn("damaged", "Damaged"),
    qtyColumn("closing", "Closing", true),
    {
      id: "check",
      accessorFn: (r) => (r.status === "OK" ? "Balances" : CHECK_LABEL[r.status]),
      header: ({ column }) => <DataTableColumnHeader column={column} title="Check" />,
      cell: ({ row }) =>
        row.original.status === "OK" ? (
          <TableStatusBadge status="balanced" label="Balances" variant="success" />
        ) : (
          <TableStatusBadge
            status="unbalanced"
            label={`${CHECK_LABEL[row.original.status]} (${row.original.difference > 0 ? "+" : ""}${formatNumber(row.original.difference)})`}
            variant={row.original.status === "GAP" ? "danger" : "warning"}
          />
        ),
    },
  ], []);

  const t = report?.totals;

  return (
    <div className="page-shell">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <p className="page-description text-sm text-muted-foreground">Opening + what came in - what went out = closing, for every item, from the inventory ledger. Items that do not balance are listed first.</p>
        <Button variant="outline" onClick={() => void load()} disabled={loading}><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />Refresh</Button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {PRESETS.map((p) => (
          <Button key={p.id} size="sm" variant={preset === p.id ? "success" : "chip"} onClick={() => { setPreset(p.id); setRange(rangeFor(p.id)); }}>{p.label}</Button>
        ))}
        <div className="flex items-center gap-1.5 text-sm">
          <input type="date" value={range.from} max={range.to} onChange={(e) => { if (e.target.value) { setPreset("custom"); setRange((r) => ({ ...r, from: e.target.value })); } }} className="h-9 rounded-md border bg-background px-2" aria-label="From date" />
          <span className="text-muted-foreground">to</span>
          <input type="date" value={range.to} min={range.from} onChange={(e) => { if (e.target.value) { setPreset("custom"); setRange((r) => ({ ...r, to: e.target.value })); } }} className="h-9 rounded-md border bg-background px-2" aria-label="To date" />
        </div>
        <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} aria-label="Category" className="h-9 rounded-md border bg-background px-3 text-sm">
          <option value="">All categories</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <label className="flex items-center gap-1.5 text-sm cursor-pointer"><input type="checkbox" checked={onlyIssues} onChange={(e) => setOnlyIssues(e.target.checked)} />Only what does not balance</label>
        <label className="flex items-center gap-1.5 text-sm cursor-pointer"><input type="checkbox" checked={includeIdle} onChange={(e) => setIncludeIdle(e.target.checked)} />Include items with no movement</label>
      </div>

      {report?.approximate && (
        <p className="flex items-start gap-2 text-sm rounded-lg border border-warning/40 bg-warning/10 px-4 py-3" role="status"><AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />This branch has more than one warehouse, so the balance check is not exact. The movements are right; the "does it balance" check is switched off.</p>
      )}

      <PageKpiGrid
        loading={loading && !report}
        cols={5}
        items={[
          { ...pageKpi("Opening", t ? formatNumber(t.opening) : "-", Package, "neutral"), sub: "Units at the start" },
          { ...pageKpi("In", t ? formatNumber(t.received + t.transferIn + t.returned) : "-", ArrowDownToLine, "success"), sub: "Received, transfers in, returns" },
          { ...pageKpi("Out", t ? formatNumber(Math.abs(t.sold + t.transferOut + t.damaged)) : "-", ArrowUpFromLine, "warning"), sub: "Sold, transfers out, damage" },
          { ...pageKpi("Closing", t ? formatNumber(t.closing) : "-", Boxes, "primary"), sub: "Units at the end" },
          t && t.outOfBalance > 0
            ? { ...pageKpi("Balance check", `${t.outOfBalance} item${t.outOfBalance === 1 ? "" : "s"}`, AlertTriangle, "danger"), sub: `${t.moved} moved · do not balance` }
            : { ...pageKpi("Balance check", "All balance", CheckCircle2, "success"), sub: t ? `${t.moved} item${t.moved === 1 ? "" : "s"} moved` : undefined },
        ]}
      />

      {report && report.rows.length === 0 ? (
        <EmptyState icon={Scale} title={onlyIssues ? "Everything balances" : "No stock movement in this period"} description={onlyIssues ? "Nothing in this period is out of balance." : "Pick a longer period, or tick “Include items with no movement”."} />
      ) : (
        <ClientSideTable
          fillHeight={false}
          data={report?.rows ?? []}
          columns={columns}
          pageCount={Math.ceil((report?.rows.length ?? 0) / 10) || 1}
          searchableColumns={[{ id: "item", title: "Item" }, { id: "sku", title: "SKU" }]}
          filterableColumns={[]}
          isShowExportButtons={{ isShow: true, fileName: `stock-balance-${range.from}-to-${range.to}` }}
        />
      )}
      {report?.truncated && <p className="text-xs text-muted-foreground">Showing the first 1,000 items. Narrow the category to see the rest.</p>}
      {t && t.outOfBalance > 0 && (
        <p className="text-sm text-muted-foreground">
          To put an item right, count it on the shelf in a <Link href="/inventory/stock-take" className="text-primary underline">stock take</Link>; the difference is posted as an adjustment with a reason.
        </p>
      )}
    </div>
  );
}
