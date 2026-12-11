"use client";

import * as React from "react";
import { Check, Copy, Gift, Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { formatNumber } from "@/lib/utils";
import { summarizeVouchers, voucherRemainingPercent, VOUCHER_PRESETS } from "@/lib/pos-orders";

export type VoucherRow = { id: string; code: string; balance: number; initialAmount: number; status: string };

const STATUS_STYLE: Record<string, { bg: string; fg: string }> = {
  ACTIVE: { bg: "rgba(16,185,129,0.14)", fg: "var(--pos-success)" },
  REDEEMED: { bg: "var(--pos-input)", fg: "var(--pos-text-soft)" },
  EXPIRED: { bg: "rgba(239,68,68,0.16)", fg: "#f87171" },
  CANCELLED: { bg: "rgba(239,68,68,0.16)", fg: "#f87171" },
};
const INPUT = "w-full h-11 rounded-lg px-3 text-sm outline-none focus:border-[var(--pos-accent)] transition-colors";
const INPUT_STYLE = { background: "var(--pos-input)", border: "1px solid var(--pos-border)", color: "var(--pos-text)" } as const;
const muted = { color: "var(--pos-muted)" } as const;
const text = { color: "var(--pos-text)" } as const;

/**
 * Gift vouchers: issue one in a few taps (preset amounts, optional recipient) and see every voucher with how
 * much of it is left. The code is shown for the customer / receipt and can be copied.
 */
export function PosVouchersPanel({
  vouchers, amount, onAmount, name, onName, busy, onIssue, issuedCode,
}: {
  vouchers: VoucherRow[];
  amount: string; onAmount: (v: string) => void;
  name: string; onName: (v: string) => void;
  busy: boolean;
  onIssue: () => void;
  /** The code of the voucher just issued (shown big so it can be read out / copied). */
  issuedCode: string | null;
}) {
  const [query, setQuery] = React.useState("");
  const [onlyActive, setOnlyActive] = React.useState(true);
  const [copied, setCopied] = React.useState<string | null>(null);

  const summary = React.useMemo(() => summarizeVouchers(vouchers), [vouchers]);
  const shown = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return vouchers.filter((v) => (!onlyActive || (v.status === "ACTIVE" && v.balance > 0.009)) && (!q || v.code.toLowerCase().includes(q)));
  }, [vouchers, query, onlyActive]);
  const amountNum = parseFloat(amount);
  const amountOk = Number.isFinite(amountNum) && amountNum > 0;

  const copy = async (code: string) => {
    try { await navigator.clipboard.writeText(code); setCopied(code); window.setTimeout(() => setCopied((c) => (c === code ? null : c)), 1500); }
    catch { toast.error("Could not copy"); }
  };

  return (
    <form
      className="flex flex-col h-full min-h-0 p-4 gap-3"
      onSubmit={(e) => { e.preventDefault(); if (amountOk && !busy) onIssue(); }}
    >
      {/* Issue */}
      <div className="rounded-xl border p-4 space-y-3 shrink-0" style={{ background: "var(--pos-card)", borderColor: "var(--pos-border)" }}>
        <div className="flex items-center justify-between">
          <p className="text-sm font-bold" style={text}>Issue a gift voucher</p>
          <p className="text-[11px]" style={muted}>The customer pays with it at checkout (Voucher)</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {VOUCHER_PRESETS.map((a) => (
            <button
              key={a}
              type="button"
              aria-pressed={amountNum === a}
              onClick={() => onAmount(String(a))}
              className="h-9 px-4 rounded-full text-sm font-semibold tabular-nums"
              style={{
                background: amountNum === a ? "rgba(var(--pos-accent-rgb),0.14)" : "var(--pos-input)",
                color: amountNum === a ? "var(--pos-accent)" : "var(--pos-text-soft)",
                border: `1px solid ${amountNum === a ? "var(--pos-accent)" : "var(--pos-border)"}`,
              }}
            >
              {formatNumber(a)}
            </button>
          ))}
        </div>
        <div className="grid gap-2" style={{ gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr) auto" }}>
          <div className="flex items-center gap-2 h-11 px-3 rounded-lg focus-within:border-[var(--pos-accent)]" style={INPUT_STYLE}>
            <span className="text-sm font-semibold" style={muted}>LKR</span>
            <input type="number" inputMode="decimal" min={1} step="1" value={amount} onChange={(e) => onAmount(e.target.value)} placeholder="Amount" aria-label="Amount" className="flex-1 min-w-0 bg-transparent outline-none text-lg font-bold tabular-nums text-right" style={text} />
          </div>
          <input value={name} onChange={(e) => onName(e.target.value)} placeholder="Recipient name (optional)" aria-label="Recipient name" maxLength={60} className={INPUT} style={INPUT_STYLE} />
          <button type="submit" disabled={!amountOk || busy} className="h-11 px-5 rounded-lg inline-flex items-center gap-2 text-sm font-bold text-white disabled:opacity-40" style={{ background: "var(--pos-accent)" }}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Gift className="h-4 w-4" />}
            Issue{amountOk ? ` LKR ${formatNumber(amountNum)}` : ""}
          </button>
        </div>
        {issuedCode && (
          <div className="flex items-center justify-between gap-3 rounded-lg px-3 py-2.5" style={{ background: "rgba(16,185,129,0.10)", border: "1px solid rgba(16,185,129,0.35)" }}>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--pos-success)" }}>Just issued</p>
              <p className="font-mono text-lg font-bold tracking-wider" style={text}>{issuedCode}</p>
            </div>
            <button type="button" onClick={() => void copy(issuedCode)} className="h-9 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5" style={{ background: "var(--pos-input)", border: "1px solid var(--pos-border)", color: "var(--pos-text)" }}>
              {copied === issuedCode ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}{copied === issuedCode ? "Copied" : "Copy code"}
            </button>
          </div>
        )}
      </div>

      {/* List */}
      <div className="flex items-center gap-2 shrink-0">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4" style={muted} />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a voucher by code" className={`${INPUT} pl-9`} style={INPUT_STYLE} />
        </div>
        <div className="flex items-center gap-1.5">
          {([{ v: true, label: `Active ${summary.activeCount}` }, { v: false, label: "All" }]).map((f) => (
            <button key={String(f.v)} type="button" aria-pressed={onlyActive === f.v} onClick={() => setOnlyActive(f.v)} className="h-9 px-3.5 rounded-full text-xs font-semibold"
              style={{
                background: onlyActive === f.v ? "rgba(var(--pos-accent-rgb),0.14)" : "transparent",
                color: onlyActive === f.v ? "var(--pos-accent)" : "var(--pos-text-soft)",
                border: `1px solid ${onlyActive === f.v ? "var(--pos-accent)" : "var(--pos-border)"}`,
              }}>
              {f.label}
            </button>
          ))}
        </div>
        <p className="text-xs whitespace-nowrap" style={muted}>Outstanding <b className="tabular-nums" style={text}>LKR {formatNumber(summary.outstanding)}</b></p>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto rounded-xl border" style={{ borderColor: "var(--pos-border)", background: "var(--pos-panel)" }}>
        {shown.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-6 py-10" style={{ color: "var(--pos-muted-2)" }}>
            <Gift className="h-12 w-12 mb-3 opacity-25" />
            <p className="text-sm font-medium">{vouchers.length === 0 ? "No vouchers yet" : "No voucher matches"}</p>
            <p className="text-xs mt-1 opacity-80">{vouchers.length === 0 ? "Issue the first one above." : "Try All, or a different code."}</p>
          </div>
        ) : (
          <ul className="divide-y" style={{ borderColor: "var(--pos-border)" }}>
            {shown.map((v) => {
              const st = STATUS_STYLE[v.status] ?? { bg: "var(--pos-input)", fg: "var(--pos-text-soft)" };
              const pct = voucherRemainingPercent(v);
              return (
                <li key={v.id} className="flex items-center gap-4 px-4 py-3" style={{ borderColor: "var(--pos-border)" }}>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-bold tracking-wide" style={text}>{v.code}</span>
                      <button type="button" onClick={() => void copy(v.code)} className="h-6 w-6 rounded flex items-center justify-center hover:bg-white/10" style={muted} aria-label="Copy code">
                        {copied === v.code ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      </button>
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full" style={{ background: st.bg, color: st.fg }}>{v.status.charAt(0) + v.status.slice(1).toLowerCase()}</span>
                    </div>
                    <div className="mt-1.5 h-1.5 rounded-full overflow-hidden max-w-[260px]" style={{ background: "var(--pos-input)" }} aria-label={`${pct}% left`}>
                      <div className="h-full rounded-full" style={{ width: `${pct}%`, background: pct > 30 ? "var(--pos-success)" : "var(--pos-warn)" }} />
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-base font-bold tabular-nums" style={{ color: v.balance > 0.009 ? "var(--pos-success)" : "var(--pos-muted)" }}>LKR {formatNumber(v.balance)}</p>
                    <p className="text-[11px] tabular-nums" style={muted}>of {formatNumber(v.initialAmount)}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </form>
  );
}
