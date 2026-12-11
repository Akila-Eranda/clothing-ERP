"use client";

import * as React from "react";
import { AlertTriangle, ArrowLeft, Check, CheckCircle2, ClipboardCheck, EyeOff, Loader2, Minus, Plus, ScanLine, Search, X } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { parseApiList } from "@/lib/parse-api-list";
import { formatNumber } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/empty-state";
import { PageKpiGrid, pageKpi } from "@/components/ui/page-kpi";
import { TableStatusBadge } from "@/components/ui/table-status-badge";
import type { TableStatusVariant } from "@/lib/table-status";
import {
  filterTakeLines, findScannedLine, formatQty, parseCountInput, type TakeFilter, type TakeLine,
} from "@/lib/stock-take";

type SessionRow = {
  id: string; status: string; blind: boolean; notes: string | null; categoryName: string | null;
  createdAt: string; postedAt: string | null; lines: number; counted: number; progressPercent: number;
};
type Summary = {
  lines: number; counted: number; uncounted: number; withVariance: number;
  shortValue: number; overValue: number; netValue: number; progressPercent: number;
};
type Line = TakeLine & { id: string; unit: string | null; unitCost: number | null; note: string | null };
type Session = {
  id: string; status: string; blind: boolean; hidden: boolean; notes: string | null; createdAt: string; postedAt: string | null;
  summary: Summary | null; progress: { lines: number; counted: number }; lines: Line[];
};
type Category = { id: string; name: string };

const STATUS: Record<string, { label: string; variant: TableStatusVariant }> = {
  IN_PROGRESS: { label: "In progress", variant: "info" },
  DRAFT: { label: "Draft", variant: "secondary" },
  POSTED: { label: "Posted", variant: "success" },
  CANCELLED: { label: "Cancelled", variant: "secondary" },
};

/** Circular progress: the number is the thing a counter looks at from across the room. */
function ProgressRing({ pct, size = 52 }: { pct: number; size?: number }) {
  const r = (size - 8) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Counting progress">
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={5} className="stroke-muted" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={5} strokeLinecap="round" className="stroke-primary transition-all duration-300" strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-[13px] font-bold tabular-nums">{pct}%</span>
    </div>
  );
}

const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("") || "?";

export function StockTakeHub() {
  const [sessions, setSessions] = React.useState<SessionRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [openId, setOpenId] = React.useState<string | null>(null);

  const loadSessions = React.useCallback(async () => {
    setLoading(true);
    try {
      const r = await api.get<SessionRow[]>("/inventory/cycle-count");
      setSessions(Array.isArray(r.data) ? r.data : []);
    } catch (e: unknown) {
      toast.error((e as Error).message ?? "Could not load stock takes");
    } finally {
      setLoading(false);
    }
  }, []);
  React.useEffect(() => { void loadSessions(); }, [loadSessions]);

  if (openId) {
    return <CountScreen id={openId} onBack={() => { setOpenId(null); void loadSessions(); }} />;
  }

  return (
    <div className="page-shell">
      <p className="page-description text-sm text-muted-foreground">Count the shelves, review the differences, then post them so the system matches the shop.</p>

      <StartCount onStarted={(id) => { void loadSessions(); setOpenId(id); }} hasOpen={sessions.some((s) => s.status === "IN_PROGRESS")} />

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold">Recent stock takes</h2>
          {loading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
        </div>
        {sessions.length === 0 && !loading ? (
          <EmptyState icon={ClipboardCheck} compact={false} title="No stock take yet" description="Start one above: count a category, or the whole branch." />
        ) : (
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {sessions.map((s) => {
              const st = STATUS[s.status] ?? STATUS.DRAFT;
              const live = s.status === "IN_PROGRESS";
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => setOpenId(s.id)}
                    className={`w-full text-left rounded-xl border bg-card p-4 flex items-center gap-4 transition-colors hover:border-primary/40 hover:bg-primary/[0.03] ${live ? "border-primary/40" : ""}`}
                  >
                    <ProgressRing pct={s.status === "POSTED" ? 100 : s.progressPercent} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-semibold truncate">{s.categoryName ?? "Whole branch"}</p>
                        {s.blind && <EyeOff className="h-3.5 w-3.5 text-muted-foreground" aria-label="Blind count" />}
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">{s.counted} of {s.lines} counted</p>
                      <p className="text-xs text-muted-foreground truncate">{new Date(s.createdAt).toLocaleString("en-LK", { dateStyle: "medium", timeStyle: "short" })}{s.notes ? ` · ${s.notes}` : ""}</p>
                    </div>
                    <TableStatusBadge status={s.status.toLowerCase()} label={st.label} variant={st.variant} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

function StartCount({ onStarted, hasOpen }: { onStarted: (id: string) => void; hasOpen: boolean }) {
  const [categories, setCategories] = React.useState<Category[]>([]);
  const [categoryId, setCategoryId] = React.useState("");
  const [blind, setBlind] = React.useState(true);
  const [notes, setNotes] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    api.get<Category[] | { data: Category[] }>("/categories?limit=200")
      .then((r) => setCategories(parseApiList<Category>(r.data)))
      .catch(() => setCategories([]));
  }, []);

  const start = async () => {
    setBusy(true);
    try {
      const r = await api.post<{ id: string }>("/inventory/cycle-count", {
        blind,
        categoryId: categoryId || undefined,
        notes: notes.trim() || undefined,
      });
      toast.success("Stock take started");
      onStarted(r.data.id);
    } catch (e: unknown) {
      toast.error((e as Error).message ?? "Could not start the stock take");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border bg-card p-5 space-y-4">
      <div className="flex items-center gap-3">
        <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center"><ClipboardCheck className="h-5 w-5 text-primary" /></div>
        <div>
          <h2 className="text-sm font-semibold">Start a stock take</h2>
          <p className="text-xs text-muted-foreground">The system quantities are frozen when you start, so sales during the count do not confuse it.</p>
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end">
        <label className="text-xs font-medium space-y-1.5 block">
          <span>What to count</span>
          <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="w-full h-11 rounded-lg border bg-background px-3 text-sm">
            <option value="">Everything in this branch</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name} only</option>)}
          </select>
        </label>
        <label className="text-xs font-medium space-y-1.5 block">
          <span>Note (optional)</span>
          <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Month-end, aisle 3" maxLength={300} className="h-11" />
        </label>
        <Button onClick={() => void start()} disabled={busy} className="h-11 px-5 gap-2">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}Start counting
        </Button>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={blind}
        onClick={() => setBlind((b) => !b)}
        className={`w-full text-left flex items-start gap-3 rounded-lg border p-3 transition-colors ${blind ? "border-primary/40 bg-primary/[0.04]" : "hover:bg-muted/40"}`}
      >
        <span className={`mt-0.5 h-5 w-9 rounded-full p-0.5 transition-colors shrink-0 ${blind ? "bg-primary" : "bg-muted"}`}>
          <span className={`block h-4 w-4 rounded-full bg-white shadow transition-transform ${blind ? "translate-x-4" : ""}`} />
        </span>
        <span className="text-sm">
          <b>Blind count</b>
          <span className="block text-xs text-muted-foreground">Counters do not see what the system expects, so they count what is really on the shelf. Managers still see the differences.</span>
        </span>
      </button>
      {hasOpen && <p className="text-xs text-muted-foreground">A count is already in progress. Continue it below, or cancel it before starting another for the same scope.</p>}
    </div>
  );
}

function CountScreen({ id, onBack }: { id: string; onBack: () => void }) {
  const [session, setSession] = React.useState<Session | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [filter, setFilter] = React.useState<TakeFilter>("all");
  const [query, setQuery] = React.useState("");
  const [plusOne, setPlusOne] = React.useState(false);
  const [editing, setEditing] = React.useState<string | null>(null);
  const [draft, setDraft] = React.useState("");
  const [posting, setPosting] = React.useState(false);
  const [postOpen, setPostOpen] = React.useState(false);
  const [uncountedZero, setUncountedZero] = React.useState(false);
  const [postNote, setPostNote] = React.useState("");
  const [cancelling, setCancelling] = React.useState(false);
  const [cancelArmed, setCancelArmed] = React.useState(false);
  const [done, setDone] = React.useState<{ adjustedLines: number } | null>(null);
  const [lastCount, setLastCount] = React.useState<{ name: string; qty: number } | null>(null);
  const scanRef = React.useRef<HTMLInputElement>(null);
  const qtyRef = React.useRef<HTMLInputElement>(null);

  const load = React.useCallback(async () => {
    try {
      const r = await api.get<Session>(`/inventory/cycle-count/${id}`);
      setSession(r.data);
      setError(null);
    } catch (e: unknown) {
      setError((e as Error).message ?? "Could not load this stock take");
    }
  }, [id]);
  React.useEffect(() => { void load(); }, [load]);
  React.useEffect(() => { if (session?.status === "IN_PROGRESS") scanRef.current?.focus(); }, [session?.status]);
  React.useEffect(() => { if (editing) qtyRef.current?.select(); }, [editing]);

  const open = session?.status === "IN_PROGRESS" || session?.status === "DRAFT";
  const shown = React.useMemo(() => (session ? filterTakeLines(session.lines, filter, query) : []), [session, filter, query]);

  /** Saves one counted quantity (optimistic: the row updates at once, the server confirms). */
  const saveCount = async (line: Line, qty: number) => {
    if (!session) return;
    setLastCount({ name: line.productName, qty });
    const prev = session;
    const variance = line.systemQty === null ? null : Math.round((qty - line.systemQty) * 1000) / 1000;
    setSession({
      ...session,
      lines: session.lines.map((l) => (l.variantId === line.variantId ? { ...l, countedQty: qty, counted: true, variance } : l)),
      progress: { ...session.progress, counted: session.progress.counted + (line.counted ? 0 : 1) },
    });
    try {
      await api.put(`/inventory/cycle-count/${id}/lines`, { lines: [{ variantId: line.variantId, countedQty: qty }] });
    } catch (e: unknown) {
      setSession(prev);
      toast.error((e as Error).message ?? "Could not save the count");
    }
  };

  const onScan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !open) return;
    const code = query.trim();
    if (!code) return;
    const hit = findScannedLine(session.lines, code);
    if (!hit) {
      toast.error(`No item with code "${code}" in this count`);
      return;
    }
    if (plusOne) {
      void saveCount(hit, (hit.countedQty ?? 0) + 1);
      setQuery("");
      return;
    }
    setQuery("");
    setEditing(hit.variantId);
    setDraft(hit.countedQty !== null ? String(hit.countedQty) : "");
  };

  const commitEdit = (line: Line) => {
    const qty = parseCountInput(draft);
    if (draft.trim() !== "" && qty === null) { toast.error("Enter a number (up to 3 decimals)"); return; }
    setEditing(null);
    if (qty !== null) void saveCount(line, qty);
    window.setTimeout(() => scanRef.current?.focus(), 0);
  };

  const post = async () => {
    setPosting(true);
    try {
      const r = await api.post<{ adjustedLines: number }>(`/inventory/cycle-count/${id}/post`, {
        uncountedAsZero: uncountedZero,
        note: postNote.trim() || undefined,
      });
      setDone({ adjustedLines: r.data.adjustedLines });
      setPostOpen(false);
      void load();
    } catch (e: unknown) {
      toast.error((e as Error).message ?? "Could not post the stock take");
    } finally {
      setPosting(false);
    }
  };

  const cancel = async () => {
    // Two taps: the first arms the button (nothing is cancelled by one accidental click).
    if (!cancelArmed) {
      setCancelArmed(true);
      window.setTimeout(() => setCancelArmed(false), 4000);
      return;
    }
    setCancelling(true);
    try {
      await api.post(`/inventory/cycle-count/${id}/cancel`, {});
      toast.success("Stock take cancelled");
      onBack();
    } catch (e: unknown) {
      toast.error((e as Error).message ?? "Could not cancel");
    } finally {
      setCancelling(false);
    }
  };

  if (error) {
    return (
      <div className="page-shell">
        <Button variant="outline" size="sm" onClick={onBack} className="w-fit"><ArrowLeft className="h-4 w-4 mr-1" />Back</Button>
        <p className="text-sm text-destructive-text">{error}</p>
      </div>
    );
  }
  if (!session) return <div className="py-20 flex justify-center"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;

  const st = STATUS[session.status] ?? STATUS.DRAFT;
  const pct = session.progress.lines ? Math.round((session.progress.counted / session.progress.lines) * 100) : 0;
  const sum = session.summary;
  const uncounted = session.progress.lines - session.progress.counted;

  return (
    <div className="page-shell">
      {/* Always-visible bar: where am I, how far, what next */}
      <div className="sticky top-0 z-20 -mx-1 px-1 py-2 bg-background/95 backdrop-blur border-b flex flex-wrap items-center gap-3">
        <Button variant="outline" size="sm" onClick={onBack}><ArrowLeft className="h-4 w-4 mr-1" />All stock takes</Button>
        <ProgressRing pct={session.status === "POSTED" ? 100 : pct} size={44} />
        <div className="min-w-0">
          <p className="text-sm font-semibold flex items-center gap-2">
            <span className="tabular-nums">{session.progress.counted} of {session.progress.lines} counted</span>
            <TableStatusBadge status={session.status.toLowerCase()} label={st.label} variant={st.variant} />
          </p>
          {session.blind && <p className="text-xs text-muted-foreground inline-flex items-center gap-1"><EyeOff className="h-3 w-3" />Blind count{session.hidden ? ": system quantities hidden" : ""}</p>}
        </div>
        <div className="ml-auto flex gap-2">
          {open && <Button variant={cancelArmed ? "danger" : "outline"} size="sm" onClick={() => void cancel()} disabled={cancelling}>{cancelArmed ? "Tap again to cancel" : "Cancel count"}</Button>}
          {open && <Button size="sm" onClick={() => setPostOpen(true)} disabled={session.progress.counted === 0}>Review &amp; post</Button>}
        </div>
      </div>

      {done && (
        <div className="flex items-center gap-2 rounded-lg border border-success/40 bg-success/10 px-4 py-3 text-sm" role="status">
          <CheckCircle2 className="h-4 w-4 text-success-text" />
          Posted. <b>{done.adjustedLines}</b> stock adjustment{done.adjustedLines === 1 ? "" : "s"} recorded against this count in the inventory ledger.
        </div>
      )}

      {sum ? (
        <PageKpiGrid
          cols={4}
          items={[
            { ...pageKpi("Counted", `${session.progress.counted} of ${session.progress.lines}`, ClipboardCheck, "primary"), sub: `${pct}% done` },
            { ...pageKpi("Items with a difference", String(sum.withVariance), AlertTriangle, sum.withVariance > 0 ? "warning" : "neutral") },
            { ...pageKpi("Short (at cost)", `LKR ${formatNumber(sum.shortValue)}`, AlertTriangle, sum.shortValue > 0 ? "danger" : "neutral") },
            { ...pageKpi("Extra (at cost)", `LKR ${formatNumber(sum.overValue)}`, CheckCircle2, sum.overValue > 0 ? "success" : "neutral") },
          ]}
        />
      ) : (
        <div className="flex items-center gap-2 rounded-xl border bg-card p-4 text-sm text-muted-foreground">
          <EyeOff className="h-4 w-4 shrink-0" />Blind count: the differences are shown to a manager when the count is reviewed.
        </div>
      )}

      {/* Scan card */}
      <div className="rounded-xl border bg-card p-4 space-y-3">
        <form onSubmit={onScan} className="relative">
          {open ? <ScanLine className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-primary" /> : <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />}
          <Input
            ref={scanRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={open ? "Scan a barcode or SKU, or type to search" : "Search items"}
            className="pl-12 pr-24 h-14 text-lg"
            autoComplete="off"
            aria-label="Scan or search"
          />
          {query && (
            <button type="button" onClick={() => setQuery("")} className="absolute right-3 top-1/2 -translate-y-1/2 h-8 w-8 rounded-md flex items-center justify-center text-muted-foreground hover:bg-muted" aria-label="Clear"><X className="h-4 w-4" /></button>
          )}
          {open && !query && <kbd className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-muted-foreground border rounded px-1.5 py-0.5">Enter</kbd>}
        </form>
        <div className="flex flex-wrap items-center gap-3">
          {open && (
            <div role="radiogroup" aria-label="How a scan counts" className="inline-flex rounded-lg border p-0.5 bg-muted/40">
              {([{ v: false, label: "Enter the quantity" }, { v: true, label: "+1 per scan" }]).map((o) => (
                <button key={String(o.v)} type="button" role="radio" aria-checked={plusOne === o.v} onClick={() => setPlusOne(o.v)}
                  className={`h-8 px-3 rounded-md text-xs font-semibold transition-colors ${plusOne === o.v ? "bg-card shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"}`}>
                  {o.label}
                </button>
              ))}
            </div>
          )}
          <p className="text-sm min-h-5 flex-1 min-w-[220px]" role="status" aria-live="polite">
            {lastCount ? (
              <span className="inline-flex items-center gap-1.5 text-success-text"><CheckCircle2 className="h-4 w-4" />Counted: <b>{lastCount.name}</b> = <b className="tabular-nums">{formatQty(lastCount.qty)}</b></span>
            ) : open ? (
              <span className="text-muted-foreground">Scan an item to start. The last item you counted shows here.</span>
            ) : null}
          </p>
        </div>
        <div className="flex gap-1.5 flex-wrap">
          {([
            { id: "all" as const, label: `All ${session.lines.length}` },
            { id: "uncounted" as const, label: `Not counted ${uncounted}` },
            { id: "counted" as const, label: `Counted ${session.progress.counted}` },
            ...(sum ? [{ id: "variance" as const, label: `Differences ${sum.withVariance}` }] : []),
          ]).map((f) => (
            <Button key={f.id} size="sm" variant={filter === f.id ? "success" : "chip"} onClick={() => setFilter(f.id)}>{f.label}</Button>
          ))}
        </div>
      </div>

      {/* Items */}
      {shown.length === 0 ? (
        <EmptyState icon={Search} compact={false} title="No item matches" description="Clear the search, or choose “All”." />
      ) : (
        <ul className="rounded-xl border bg-card divide-y overflow-hidden">
          {shown.map((l) => {
            const isEditing = editing === l.variantId;
            const diff = l.variance;
            const hasDiff = l.counted && diff !== null && Math.abs(diff) > 0.0005;
            const tone = !l.counted ? "bg-muted text-muted-foreground" : hasDiff ? "bg-warning/15 text-warning-text" : "bg-success/15 text-success-text";
            return (
              <li key={l.variantId} className={`flex items-center gap-3 px-4 py-3 transition-colors ${isEditing ? "bg-primary/[0.06]" : "hover:bg-muted/30"}`}>
                <span className={`h-10 w-10 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${tone}`} aria-hidden>
                  {l.counted && !hasDiff ? <Check className="h-4 w-4" /> : initials(l.productName)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold truncate">{l.productName}{l.variantName && l.variantName !== l.productName ? ` · ${l.variantName}` : ""}</p>
                  <p className="text-xs text-muted-foreground truncate font-mono">{l.sku ?? ""}{l.barcode ? ` · ${l.barcode}` : ""}{l.categoryName ? <span className="font-sans"> · {l.categoryName}</span> : null}</p>
                </div>
                {!session.hidden && (
                  <div className="text-right shrink-0 hidden sm:block">
                    <p className="text-[11px] uppercase tracking-wide text-muted-foreground">System</p>
                    <p className="text-sm tabular-nums">{formatQty(l.systemQty)}{l.unit ? <span className="text-xs text-muted-foreground"> {l.unit}</span> : null}</p>
                  </div>
                )}
                <div className="shrink-0 w-32 text-right">
                  {isEditing ? (
                    <div className="inline-flex items-center">
                      <input
                        ref={qtyRef}
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") { e.preventDefault(); commitEdit(l); }
                          if (e.key === "Escape") { e.preventDefault(); setEditing(null); scanRef.current?.focus(); }
                        }}
                        onBlur={() => commitEdit(l)}
                        inputMode="decimal"
                        aria-label={`Counted quantity for ${l.productName}`}
                        className="w-28 h-11 rounded-lg border-2 border-primary bg-background px-3 text-right text-lg font-semibold tabular-nums outline-none"
                      />
                    </div>
                  ) : (
                    <div className="inline-flex items-center gap-1.5">
                      {open && l.counted && (
                        <button type="button" onClick={() => void saveCount(l, Math.max(0, (l.countedQty ?? 0) - 1))} className="h-9 w-9 rounded-lg border flex items-center justify-center text-muted-foreground hover:bg-muted" aria-label={`One less ${l.productName}`}><Minus className="h-4 w-4" /></button>
                      )}
                      <button
                        type="button"
                        disabled={!open}
                        onClick={() => { setEditing(l.variantId); setDraft(l.countedQty !== null ? String(l.countedQty) : ""); }}
                        className={`min-w-[4.5rem] h-11 rounded-lg px-3 text-right tabular-nums text-lg ${l.counted ? "font-bold" : "text-muted-foreground text-sm border border-dashed"} ${open ? "hover:bg-muted" : ""}`}
                      >
                        {l.counted ? formatQty(l.countedQty) : open ? "Count" : "-"}
                      </button>
                      {open && l.counted && (
                        <button type="button" onClick={() => void saveCount(l, (l.countedQty ?? 0) + 1)} className="h-9 w-9 rounded-lg border flex items-center justify-center text-muted-foreground hover:bg-muted" aria-label={`One more ${l.productName}`}><Plus className="h-4 w-4" /></button>
                      )}
                    </div>
                  )}
                </div>
                {!session.hidden && (
                  <div className="w-16 text-right shrink-0">
                    {hasDiff ? (
                      <span className={`inline-block text-xs font-bold px-2 py-1 rounded-md tabular-nums ${diff! < 0 ? "bg-destructive/15 text-destructive-text" : "bg-success/15 text-success-text"}`}>{diff! > 0 ? "+" : ""}{formatQty(diff)}</span>
                    ) : l.counted ? (
                      <span className="text-xs text-muted-foreground">match</span>
                    ) : null}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {/* Review & post */}
      {postOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-[2px]" role="dialog" aria-modal="true" aria-label="Review and post the stock take" onMouseDown={(e) => { if (e.target === e.currentTarget && !posting) setPostOpen(false); }}>
          <div className="w-full max-w-lg rounded-2xl border bg-card shadow-xl p-5 space-y-4">
            <h2 className="text-lg font-bold">Post this stock take?</h2>
            {sum ? (
              <div className="rounded-lg border divide-y text-sm">
                <Row k="Items counted" v={`${sum.counted} of ${sum.lines}`} />
                <Row k="Items with a difference" v={String(sum.withVariance)} />
                <Row k="Short (loss at cost)" v={`LKR ${formatNumber(sum.shortValue)}`} bad={sum.shortValue > 0} />
                <Row k="Extra (gain at cost)" v={`LKR ${formatNumber(sum.overValue)}`} />
                <Row k="Net" v={`LKR ${formatNumber(sum.netValue)}`} bold bad={sum.netValue < 0} />
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">This is a blind count; posting applies every difference to the stock.</p>
            )}
            {uncounted > 0 && (
              <label className="flex items-start gap-2 text-sm rounded-lg border border-warning/40 bg-warning/10 p-3 cursor-pointer">
                <input type="checkbox" checked={uncountedZero} onChange={(e) => setUncountedZero(e.target.checked)} className="mt-1" />
                <span>
                  <b>{uncounted} item{uncounted === 1 ? " was" : "s were"} not counted.</b> Leave them as they are, or tick to treat them as <b>zero on the shelf</b> (only for a full count where everything was counted).
                </span>
              </label>
            )}
            <Input value={postNote} onChange={(e) => setPostNote(e.target.value)} placeholder="Note for the ledger (optional)" maxLength={200} />
            <p className="flex items-start gap-2 text-xs text-muted-foreground">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              Each difference is applied to what is on hand now (so sales made while you counted stay), and recorded in the ledger against this count. This cannot be undone.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setPostOpen(false)} disabled={posting}>Back to counting</Button>
              <Button onClick={() => void post()} disabled={posting}>{posting && <Loader2 className="h-4 w-4 animate-spin mr-2" />}Post adjustments</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Row({ k, v, bold, bad }: { k: string; v: string; bold?: boolean; bad?: boolean }) {
  return (
    <div className="flex justify-between px-3 py-2">
      <span className="text-muted-foreground">{k}</span>
      <span className={`tabular-nums ${bold ? "font-bold" : "font-medium"} ${bad ? "text-destructive-text" : ""}`}>{v}</span>
    </div>
  );
}
