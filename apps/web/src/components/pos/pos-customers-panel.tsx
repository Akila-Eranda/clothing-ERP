"use client";

import * as React from "react";
import { AlertCircle, Cake, Check, Copy, Loader2, Mail, MapPin, Pencil, Phone, Plus, Receipt, Search, Star, Wallet, X } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { formatNumber } from "@/lib/utils";
import {
  averageBill, creditUsedPercent, customerInitials, filterCustomers, isBirthdayMonth, lastVisitText, type CustomerFilter,
} from "@/lib/pos-customers";

export type PanelCustomer = {
  id: string; name: string; phone: string; email?: string; tier?: string; loyaltyPoints: number;
  walletBalance: number; creditLimit: number; creditBalance: number; lastPurchaseAt?: string | null;
};
type Bill = {
  id: string; invoiceNumber: string; invoiceDate: string; total: number; amountPaid?: number; paymentStatus?: string; status: string;
  balanceDue?: number; _count?: { items: number }; payments?: { method: string; amount: number }[];
};
type Entry = {
  id: string; createdAt: string; category: string; amount: number; description: string; reference?: string | null;
  walletBalanceAfter?: number | null; creditBalanceAfter?: number | null;
};
export type PanelInsight = {
  sales: Bill[];
  topProducts: { productName: string; qty: number; spent: number; variantId: string }[];
  totalOrders?: number; totalSpent?: number; walletBalance?: number; creditBalance?: number; creditLimit?: number; creditAvailable?: number;
  profile?: {
    firstName?: string; lastName?: string | null; code?: string; email?: string | null; dateOfBirth?: string | null;
    address?: string | null; notes?: string | null; createdAt?: string; lastPurchaseAt?: string | null; tier?: string; loyaltyPoints?: number;
  };
};
export type CreditPay = {
  amount: string; setAmount: (v: string) => void; method: string; setMethod: (v: string) => void;
  cardLast4: string; setCardLast4: (v: string) => void; chequeNumber: string; setChequeNumber: (v: string) => void;
  chequeDue: string; setChequeDue: (v: string) => void; busy: boolean; submit: () => void;
};

const PAYMENT_COLOR: Record<string, string> = { CASH: "#10b981", CARD: "#3b82f6", QR: "#a855f7", BANK_TRANSFER: "#06b6d4", CHEQUE: "#f59e0b", WALLET: "#ec4899", CUSTOMER_CREDIT: "#f97316" };
const payLabel = (m: string) => m.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
const INPUT = "w-full h-11 rounded-lg px-3 text-sm outline-none focus:border-[var(--pos-accent)] transition-colors";
const INPUT_STYLE = { background: "var(--pos-input)", border: "1px solid var(--pos-border)", color: "var(--pos-text)" } as const;
const muted = { color: "var(--pos-muted)" } as const;
const text = { color: "var(--pos-text)" } as const;

type PanelProps = {
  label: string;
  showLoyalty: boolean;
  search: string; onSearch: (v: string) => void; searchRef: React.RefObject<HTMLInputElement | null>;
  loading: boolean; customers: PanelCustomer[]; limit: number; onShowMore: () => void;
  focusedIdx: number; onFocusIdx: (i: number) => void;
  billCustomerId: string | null; onAddToBill: (c: PanelCustomer) => void; onRemoveFromBill: () => void;
  previewId: string | null; onPreview: (id: string) => void;
  insight: PanelInsight | null; insightLoading: boolean; insightError: boolean; onRefresh: () => void;
  history: Entry[]; historyFull: boolean; historyLoading: boolean; historyError: boolean; historyHasMore: boolean;
  historyOmitted: boolean; onLoadHistory: (append: boolean) => void;
  onRegister: (prefillPhone?: string) => void; onWalletTopUp: () => void; credit: CreditPay;
  onOpenBill: (saleId: string) => void; onSaved: () => void;
};

/**
 * POS Customers: find a customer fast, see who they are (profile, spend, balances, credit use, history) and act
 * on it (add to bill, wallet top-up, receive payment, edit). Keyboard: up/down move, Enter add to bill, N new customer.
 */
export function PosCustomersPanel(p: PanelProps) {
  const [filter, setFilter] = React.useState<CustomerFilter>("all");
  const [tab, setTab] = React.useState<"bills" | "activity" | "products">("bills");
  const [payOpen, setPayOpen] = React.useState(false);
  const [editing, setEditing] = React.useState(false);
  const now = React.useMemo(() => new Date(), [p.previewId]); // eslint-disable-line react-hooks/exhaustive-deps

  const shown = React.useMemo(() => filterCustomers(p.customers, filter), [p.customers, filter]);
  const owesCount = p.customers.filter((c) => c.creditBalance > 0.009).length;
  const walletCount = p.customers.filter((c) => c.walletBalance > 0.009).length;
  const selected = p.customers.find((c) => c.id === p.previewId) ?? null;
  const onBill = !!p.previewId && p.previewId === p.billCustomerId;

  const credit = p.insight?.creditBalance ?? selected?.creditBalance ?? 0;
  const limit = p.insight?.creditLimit ?? selected?.creditLimit ?? 0;
  const wallet = p.insight?.walletBalance ?? selected?.walletBalance ?? 0;
  const usedPct = creditUsedPercent(credit, limit);
  const profile = p.insight?.profile;
  const displayName = selected?.name ?? `${profile?.firstName ?? ""} ${profile?.lastName ?? ""}`.trim();

  const copyPhone = async (phone: string) => {
    try { await navigator.clipboard.writeText(phone); toast.success("Phone copied"); } catch { toast.error("Could not copy"); }
  };

  return (
    <div className="flex flex-col h-full min-h-0 p-4 gap-3">
      {/* Search + register */}
      <div className="flex items-center gap-2 shrink-0">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4" style={muted} />
          <input
            ref={p.searchRef}
            data-pos-customer-search
            value={p.search}
            onChange={(e) => p.onSearch(e.target.value)}
            placeholder="Search name, phone, email or code"
            autoComplete="off"
            className={`${INPUT} pl-9 pr-9`}
            style={INPUT_STYLE}
          />
          {p.loading ? (
            <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin" style={{ color: "var(--pos-accent)" }} />
          ) : p.search ? (
            <button type="button" onClick={() => p.onSearch("")} className="absolute right-2 top-1/2 -translate-y-1/2 h-7 w-7 rounded-md flex items-center justify-center hover:bg-white/10" style={muted} aria-label="Clear search">
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>
        <button
          type="button"
          onClick={() => p.onRegister(/^\d+$/.test(p.search.trim()) ? p.search.trim() : undefined)}
          className="h-11 px-4 rounded-lg flex items-center gap-1.5 text-sm font-bold text-white shrink-0"
          style={{ background: "var(--pos-accent)" }}
        >
          <Plus className="h-4 w-4" />New {p.label.toLowerCase()} <kbd className="text-[11px] opacity-80">N</kbd>
        </button>
      </div>

      <div className="flex-1 min-h-0 grid gap-3" style={{ gridTemplateColumns: "minmax(300px,380px) minmax(0,1fr)" }}>
        {/* LIST */}
        <div className="min-h-0 flex flex-col rounded-xl border overflow-hidden" style={{ borderColor: "var(--pos-border)", background: "var(--pos-panel)" }}>
          <div className="flex items-center gap-1.5 px-3 py-2 border-b shrink-0" style={{ borderColor: "var(--pos-border)" }}>
            {([
              { id: "all" as const, label: `All ${p.customers.length}` },
              { id: "owes" as const, label: `Owes ${owesCount}` },
              { id: "wallet" as const, label: `Wallet ${walletCount}` },
            ]).map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={filter === f.id}
                onClick={() => setFilter(f.id)}
                className="h-8 px-3 rounded-full text-xs font-semibold"
                style={{
                  background: filter === f.id ? "rgba(var(--pos-accent-rgb),0.14)" : "transparent",
                  color: filter === f.id ? "var(--pos-accent)" : "var(--pos-text-soft)",
                  border: `1px solid ${filter === f.id ? "var(--pos-accent)" : "var(--pos-border)"}`,
                }}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1.5">
            {!p.loading && shown.length === 0 && (
              <div className="flex flex-col items-center justify-center py-12 gap-3 text-center" style={{ color: "var(--pos-muted-2)" }}>
                <AlertCircle className="h-8 w-8 opacity-40" />
                <p className="text-sm">{p.search ? `No ${p.label.toLowerCase()} found for "${p.search}"` : filter === "all" ? `No ${p.label.toLowerCase()}s yet` : "Nobody matches this filter"}</p>
                {p.search && (
                  <button type="button" onClick={() => p.onRegister(/^\d+$/.test(p.search.trim()) ? p.search.trim() : undefined)} className="h-9 px-4 rounded-lg text-sm font-bold text-white" style={{ background: "var(--pos-accent)" }}>
                    Register "{p.search.trim()}"
                  </button>
                )}
              </div>
            )}
            {p.customers.length >= p.limit && (
              <p className="text-[11px] text-center py-1" style={muted}>
                Showing the first {p.customers.length}. Type more of the name or phone
                {p.limit < 50 && <> · <button type="button" onClick={p.onShowMore} className="underline font-semibold" style={{ color: "var(--pos-accent)" }}>show up to 50</button></>}
              </p>
            )}
            {shown.map((c) => {
              const idx = p.customers.findIndex((x) => x.id === c.id);
              const active = p.previewId === c.id;
              const focused = p.focusedIdx === idx;
              const isOnBill = p.billCustomerId === c.id;
              return (
                <div
                  key={c.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => { p.onFocusIdx(idx); p.onPreview(c.id); }}
                  onDoubleClick={() => p.onAddToBill(c)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); p.onAddToBill(c); } }}
                  className="flex items-center gap-3 rounded-xl border px-3 py-2.5 cursor-pointer"
                  style={{
                    background: active || focused ? "rgba(var(--pos-accent-rgb),0.10)" : "var(--pos-card)",
                    borderColor: isOnBill ? "var(--pos-success)" : active || focused ? "var(--pos-accent)" : "var(--pos-border)",
                  }}
                >
                  <div className="h-10 w-10 rounded-full flex items-center justify-center text-sm font-bold text-white shrink-0" style={{ background: "var(--pos-accent)" }}>
                    {customerInitials(c.name)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold truncate" style={text}>{c.name}</p>
                    <p className="text-xs truncate" style={muted}>{c.phone}</p>
                    <div className="flex flex-wrap items-center gap-1 mt-1">
                      {p.showLoyalty && c.tier && <span className="text-[11px] font-bold capitalize px-1.5 py-0.5 rounded" style={{ background: "var(--pos-input)", color: "var(--pos-text-soft)" }}>{c.tier}</span>}
                      {c.creditBalance > 0.009 && <span className="text-[11px] font-bold px-1.5 py-0.5 rounded" style={{ background: "var(--pos-warn-bg)", color: "var(--pos-warn-soft)" }}>Owes {formatNumber(c.creditBalance)}</span>}
                      {c.walletBalance > 0.009 && <span className="text-[11px] font-bold px-1.5 py-0.5 rounded" style={{ background: "rgba(16,185,129,0.14)", color: "var(--pos-success)" }}>Wallet {formatNumber(c.walletBalance)}</span>}
                      {c.lastPurchaseAt && <span className="text-[11px]" style={muted}>{lastVisitText(c.lastPurchaseAt, now)}</span>}
                    </div>
                  </div>
                  {isOnBill && <Check className="h-4 w-4 shrink-0" style={{ color: "var(--pos-success)" }} aria-label="On bill" />}
                </div>
              );
            })}
          </div>
          <div className="px-3 h-9 flex items-center border-t shrink-0 text-[11px]" style={{ borderColor: "var(--pos-border)", ...muted }}>
            Up / Down move · Enter add to bill · double-click add · N new
          </div>
        </div>

        {/* PROFILE */}
        <div className="min-h-0 overflow-y-auto rounded-xl border" style={{ borderColor: "var(--pos-border)", background: "var(--pos-panel)" }}>
          {!p.previewId ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-6" style={{ color: "var(--pos-muted-2)" }}>
              <Receipt className="h-12 w-12 mb-3 opacity-25" />
              <p className="text-sm font-medium">Pick a {p.label.toLowerCase()}</p>
              <p className="text-xs mt-1 opacity-80">See their bills, balances and favourites, then add them to the bill.</p>
            </div>
          ) : p.insightLoading && !p.insight ? (
            <div className="h-full flex items-center justify-center"><Loader2 className="h-6 w-6 animate-spin" style={muted} /></div>
          ) : p.insightError && !p.insight ? (
            <div className="h-full flex flex-col items-center justify-center gap-3" style={muted}>
              <p className="text-sm">Could not load this {p.label.toLowerCase()}.</p>
              <button type="button" onClick={p.onRefresh} className="h-9 px-4 rounded-lg text-sm font-semibold" style={{ border: "1px solid var(--pos-border)", color: "var(--pos-text)" }}>Retry</button>
            </div>
          ) : (
            <div className="p-4 space-y-4">
              {/* Identity */}
              <div className="flex items-start gap-4">
                <div className="h-14 w-14 rounded-full flex items-center justify-center text-lg font-bold text-white shrink-0" style={{ background: "var(--pos-accent)" }}>
                  {customerInitials(displayName)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-bold truncate" style={text}>{displayName}</h3>
                    {p.showLoyalty && (selected?.tier ?? profile?.tier) && (
                      <span className="text-[11px] font-bold capitalize px-2 py-0.5 rounded-full" style={{ background: "rgba(var(--pos-accent-rgb),0.14)", color: "var(--pos-accent)" }}>{(selected?.tier ?? profile?.tier ?? "").toLowerCase()}</span>
                    )}
                    {p.showLoyalty && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold" style={{ color: "var(--pos-text-soft)" }}>
                        <Star className="h-3 w-3" />{formatNumber(selected?.loyaltyPoints ?? profile?.loyaltyPoints ?? 0)} pts
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1 text-xs" style={{ color: "var(--pos-text-soft)" }}>
                    {selected?.phone && (
                      <span className="inline-flex items-center gap-1.5"><Phone className="h-3 w-3" />{selected.phone}
                        <button type="button" onClick={() => void copyPhone(selected.phone)} className="h-5 w-5 rounded flex items-center justify-center hover:bg-white/10" aria-label="Copy phone"><Copy className="h-3 w-3" /></button>
                      </span>
                    )}
                    {(profile?.email ?? selected?.email) && <span className="inline-flex items-center gap-1.5"><Mail className="h-3 w-3" />{profile?.email ?? selected?.email}</span>}
                    {profile?.address && <span className="inline-flex items-center gap-1.5"><MapPin className="h-3 w-3" />{profile.address}</span>}
                    {profile?.dateOfBirth && (
                      <span className="inline-flex items-center gap-1.5" style={isBirthdayMonth(profile.dateOfBirth, now) ? { color: "var(--pos-warn-soft)", fontWeight: 700 } : undefined}>
                        <Cake className="h-3 w-3" />{new Date(profile.dateOfBirth).toLocaleDateString("en-LK", { day: "numeric", month: "short", timeZone: "UTC" })}
                        {isBirthdayMonth(profile.dateOfBirth, now) && " · birthday this month"}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] mt-1" style={muted}>
                    {profile?.code ? `${profile.code} · ` : ""}{profile?.createdAt ? `Customer since ${new Date(profile.createdAt).toLocaleDateString("en-LK", { month: "short", year: "numeric" })}` : ""}
                  </p>
                  {profile?.notes && <p className="text-xs mt-1.5 rounded-lg px-2.5 py-1.5" style={{ background: "var(--pos-input)", color: "var(--pos-text-soft)" }}>{profile.notes}</p>}
                </div>
              </div>

              {/* Actions */}
              <div className="grid grid-cols-4 gap-2">
                {onBill ? (
                  <button type="button" onClick={p.onRemoveFromBill} className="h-11 rounded-lg text-sm font-bold text-white" style={{ background: "var(--pos-success)" }} title="Remove from bill" aria-label="Remove from bill">On bill ✓</button>
                ) : (
                  <button type="button" disabled={!selected} onClick={() => selected && p.onAddToBill(selected)} className="h-11 rounded-lg text-sm font-bold text-white disabled:opacity-50" style={{ background: "var(--pos-accent)" }}>Add to bill</button>
                )}
                <button type="button" onClick={p.onWalletTopUp} className="h-11 rounded-lg text-sm font-semibold inline-flex items-center justify-center gap-1.5" style={{ background: "var(--pos-input)", border: "1px solid var(--pos-border)", color: "var(--pos-text)" }}>
                  <Wallet className="h-4 w-4" />Top up
                </button>
                <button
                  type="button"
                  onClick={() => setPayOpen((v) => !v)}
                  className="h-11 rounded-lg text-sm font-semibold"
                  style={{
                    background: payOpen || credit > 0.009 ? "rgba(var(--pos-accent-rgb),0.14)" : "var(--pos-input)",
                    border: `1px solid ${payOpen || credit > 0.009 ? "var(--pos-accent)" : "var(--pos-border)"}`,
                    color: payOpen || credit > 0.009 ? "var(--pos-accent)" : "var(--pos-text)",
                  }}
                >
                  Receive payment
                </button>
                <button type="button" onClick={() => setEditing(true)} className="h-11 rounded-lg text-sm font-semibold inline-flex items-center justify-center gap-1.5" style={{ background: "var(--pos-input)", border: "1px solid var(--pos-border)", color: "var(--pos-text)" }}>
                  <Pencil className="h-4 w-4" />Edit
                </button>
              </div>

              {/* Numbers */}
              <div className="grid grid-cols-4 gap-2">
                {[
                  { k: "Orders", v: String(p.insight?.totalOrders ?? p.insight?.sales.length ?? 0) },
                  { k: "Total spent", v: `LKR ${formatNumber(p.insight?.totalSpent ?? 0)}` },
                  { k: "Average bill", v: `LKR ${formatNumber(averageBill(p.insight?.totalSpent, p.insight?.totalOrders))}` },
                  { k: "Last visit", v: lastVisitText(profile?.lastPurchaseAt ?? selected?.lastPurchaseAt ?? p.insight?.sales[0]?.invoiceDate, now) },
                ].map((x) => (
                  <div key={x.k} className="rounded-lg px-3 py-2" style={{ background: "var(--pos-card)", border: "1px solid var(--pos-border)" }}>
                    <p className="text-[11px] font-semibold uppercase tracking-wide" style={muted}>{x.k}</p>
                    <p className="text-sm font-bold tabular-nums truncate" style={text}>{x.v}</p>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-lg px-3 py-2.5" style={{ background: "var(--pos-card)", border: "1px solid var(--pos-border)" }}>
                  <p className="text-[11px] font-semibold uppercase tracking-wide" style={muted}>Wallet</p>
                  <p className="text-base font-bold tabular-nums" style={{ color: wallet > 0 ? "var(--pos-success)" : "var(--pos-text)" }}>LKR {formatNumber(wallet)}</p>
                </div>
                <div className="rounded-lg px-3 py-2.5" style={{ background: credit > 0.009 ? "var(--pos-warn-bg)" : "var(--pos-card)", border: `1px solid ${credit > 0.009 ? "var(--pos-warn-border)" : "var(--pos-border)"}` }}>
                  <div className="flex items-baseline justify-between">
                    <p className="text-[11px] font-semibold uppercase tracking-wide" style={muted}>Owes</p>
                    <p className="text-[11px] tabular-nums" style={muted}>limit {formatNumber(limit)}</p>
                  </div>
                  <p className="text-base font-bold tabular-nums" style={{ color: credit > 0.009 ? "var(--pos-warn-soft)" : "var(--pos-text)" }}>LKR {formatNumber(credit)}</p>
                  {limit > 0 && (
                    <div className="mt-1.5 h-1.5 rounded-full overflow-hidden" style={{ background: "var(--pos-input)" }} aria-label={`Credit used ${usedPct}%`}>
                      <div className="h-full rounded-full" style={{ width: `${usedPct}%`, background: usedPct >= 90 ? "#ef4444" : usedPct >= 70 ? "var(--pos-warn)" : "var(--pos-success)" }} />
                    </div>
                  )}
                </div>
              </div>

              {/* Receive payment */}
              {(payOpen || credit > 0.009) && (
                <div className="rounded-xl border p-3 space-y-2" style={{ background: "var(--pos-card)", borderColor: "var(--pos-border)" }}>
                  <p className="text-xs font-bold uppercase tracking-wide" style={muted}>{credit > 0.009 ? `Settle outstanding · owes LKR ${formatNumber(credit)}` : "Receive payment (saved to the wallet)"}</p>
                  <div className="flex gap-2">
                    <input type="number" min={0.01} step="0.01" value={p.credit.amount} onChange={(e) => p.credit.setAmount(e.target.value)} placeholder={credit > 0.009 ? `Up to ${formatNumber(credit)} · extra goes to the wallet` : "Amount"} className={INPUT} style={INPUT_STYLE} />
                    <select value={p.credit.method} onChange={(e) => p.credit.setMethod(e.target.value)} className="h-11 rounded-lg px-2 text-sm outline-none" style={INPUT_STYLE}>
                      <option value="CASH">Cash</option><option value="CARD">Card</option><option value="UPI">UPI</option><option value="BANK_TRANSFER">Bank</option><option value="CHEQUE">Cheque</option>
                    </select>
                  </div>
                  {Number(p.credit.amount) > credit + 0.01 && Number(p.credit.amount) > 0 && (
                    <p className="text-xs font-semibold" style={{ color: "var(--pos-success)" }}>+ LKR {formatNumber(Number(p.credit.amount) - credit)} will be saved to the wallet</p>
                  )}
                  {p.credit.method === "CARD" && (
                    <input value={p.credit.cardLast4} onChange={(e) => p.credit.setCardLast4(e.target.value.replace(/\D/g, "").slice(0, 4))} inputMode="numeric" maxLength={4} placeholder="Card last 4 digits" aria-label="Card last 4 digits" className={`${INPUT} font-mono tracking-widest`} style={INPUT_STYLE} />
                  )}
                  {p.credit.method === "CHEQUE" && (
                    <div className="grid grid-cols-2 gap-2">
                      <input value={p.credit.chequeNumber} onChange={(e) => p.credit.setChequeNumber(e.target.value)} placeholder="Cheque no." className={INPUT} style={INPUT_STYLE} />
                      <input type="date" value={p.credit.chequeDue} min="2000-01-01" max="2099-12-31" onChange={(e) => p.credit.setChequeDue(e.target.value)} title="Cheque date" className={INPUT} style={INPUT_STYLE} />
                    </div>
                  )}
                  <button type="button" disabled={p.credit.busy || !(Number(p.credit.amount) > 0)} onClick={p.credit.submit} className="w-full h-11 rounded-lg text-sm font-bold text-white disabled:opacity-40" style={{ background: "var(--pos-success)" }}>
                    {p.credit.busy ? "Receiving..." : `Receive${Number(p.credit.amount) > 0 ? ` LKR ${formatNumber(Number(p.credit.amount))}` : " payment"}`}
                  </button>
                </div>
              )}

              {/* Tabs */}
              <div>
                <div role="tablist" className="flex gap-1 border-b" style={{ borderColor: "var(--pos-border)" }}>
                  {([{ id: "bills" as const, label: "Bills" }, { id: "activity" as const, label: "Account activity" }, { id: "products" as const, label: "Top products" }]).map((t) => (
                    <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className="h-9 px-3 text-xs font-semibold -mb-px border-b-2"
                      style={{ borderColor: tab === t.id ? "var(--pos-accent)" : "transparent", color: tab === t.id ? "var(--pos-accent)" : "var(--pos-muted)" }}>
                      {t.label}
                    </button>
                  ))}
                  <button type="button" onClick={p.onRefresh} className="ml-auto h-9 px-2 text-[11px] font-semibold underline" style={{ color: "var(--pos-accent)" }}>Refresh</button>
                </div>

                {tab === "bills" && (
                  <div className="space-y-1.5 pt-3">
                    {(p.insight?.sales.length ?? 0) === 0 && <p className="text-xs py-4 text-center" style={muted}>No bills yet</p>}
                    {p.insight?.sales.map((s) => {
                      const pending = s.paymentStatus === "PENDING";
                      const due = s.balanceDue ?? (pending ? s.total - (s.amountPaid ?? 0) : 0);
                      return (
                        <button key={s.id} type="button" onClick={() => p.onOpenBill(s.id)} title="Reprint this bill"
                          className="w-full flex items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-white/5"
                          style={{ background: pending ? "var(--pos-warn-bg)" : "var(--pos-card)", border: `1px solid ${pending ? "var(--pos-warn-border)" : "var(--pos-border)"}` }}>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-mono font-bold truncate" style={{ color: "var(--pos-accent)" }}>{s.invoiceNumber}</p>
                            <p className="text-[11px]" style={muted}>{new Date(s.invoiceDate).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })} · {s._count?.items ?? 0} items{s.status !== "COMPLETED" ? ` · ${s.status.toLowerCase()}` : ""}</p>
                            <div className="flex flex-wrap gap-1 mt-1">
                              {(s.payments?.length ? s.payments : [{ method: pending ? "CUSTOMER_CREDIT" : "CASH", amount: s.amountPaid ?? s.total }]).map((pm, i) => (
                                <span key={i} className="text-[11px] font-semibold px-1.5 py-0.5 rounded" style={{ color: PAYMENT_COLOR[pm.method] ?? "#f97316", background: `${PAYMENT_COLOR[pm.method] ?? "#f97316"}22` }}>{payLabel(pm.method)}</span>
                              ))}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-sm font-bold tabular-nums" style={text}>LKR {formatNumber(s.total)}</p>
                            {pending && due > 0.009 && <p className="text-[11px] font-semibold" style={{ color: "var(--pos-warn-soft)" }}>Due {formatNumber(due)}</p>}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {tab === "activity" && (
                  <div className="space-y-1.5 pt-3">
                    {p.historyOmitted && <p className="text-[11px]" style={{ color: "var(--pos-warn-soft)" }}>Wallet and credit entries are not shown for a single branch (they have no branch). Balances above cover all branches.</p>}
                    {p.historyError ? (
                      <p className="text-xs py-4 text-center" style={{ color: "var(--pos-warn-soft)" }}>Could not load. <button type="button" className="underline font-semibold" onClick={p.onRefresh}>Retry</button></p>
                    ) : p.history.length === 0 ? (
                      <p className="text-xs py-4 text-center" style={muted}>No account activity yet</p>
                    ) : p.history.map((e) => {
                      const amount = ["CREDIT_SETTLEMENT", "WALLET_PAYMENT"].includes(e.category) ? -Math.abs(e.amount) : Math.abs(e.amount);
                      const after = [e.walletBalanceAfter != null ? `Wallet ${formatNumber(e.walletBalanceAfter)}` : null, e.creditBalanceAfter != null ? `Owes ${formatNumber(e.creditBalanceAfter)}` : null].filter(Boolean).join(" · ");
                      return (
                        <div key={e.id} className="flex items-start justify-between gap-3 rounded-lg px-3 py-2" style={{ background: "var(--pos-card)", border: "1px solid var(--pos-border)" }}>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold" style={text}>{e.category.toLowerCase().replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}</p>
                            <p className="text-[11px] truncate" style={muted}>{new Date(e.createdAt).toLocaleString("en-LK", { dateStyle: "medium", timeStyle: "short" })}{e.reference ? ` · ${e.reference}` : ""}</p>
                            {e.description && <p className="text-[11px] truncate" style={muted}>{e.description}</p>}
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-xs font-bold tabular-nums" style={{ color: amount < 0 ? "var(--pos-success)" : "var(--pos-text)" }}>{amount > 0 ? "+" : ""}LKR {formatNumber(amount)}</p>
                            {after && <p className="text-[11px] tabular-nums" style={muted}>{after}</p>}
                          </div>
                        </div>
                      );
                    })}
                    {!p.historyFull ? (
                      <button type="button" onClick={() => p.onLoadHistory(false)} disabled={p.historyLoading} className="w-full h-9 text-xs font-semibold underline disabled:opacity-50" style={{ color: "var(--pos-accent)" }}>View full history</button>
                    ) : p.historyHasMore ? (
                      <button type="button" onClick={() => p.onLoadHistory(true)} disabled={p.historyLoading} className="w-full h-9 text-xs font-semibold underline disabled:opacity-50" style={{ color: "var(--pos-accent)" }}>{p.historyLoading ? "Loading..." : "Load more"}</button>
                    ) : null}
                  </div>
                )}

                {tab === "products" && (
                  <div className="space-y-1.5 pt-3">
                    {(p.insight?.topProducts.length ?? 0) === 0 && <p className="text-xs py-4 text-center" style={muted}>No purchase history yet</p>}
                    {p.insight?.topProducts.map((x, i) => (
                      <div key={`${x.variantId}-${i}`} className="flex items-center gap-3 rounded-lg px-3 py-2" style={{ background: "var(--pos-card)", border: "1px solid var(--pos-border)" }}>
                        <span className="h-6 w-6 rounded-md flex items-center justify-center text-[11px] font-bold shrink-0" style={{ background: "rgba(16,185,129,0.15)", color: "var(--pos-success)" }}>{i + 1}</span>
                        <p className="flex-1 min-w-0 text-xs font-semibold truncate" style={text}>{x.productName}</p>
                        <p className="text-[11px] tabular-nums shrink-0" style={muted}>{x.qty} sold · LKR {formatNumber(x.spent)}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {editing && p.previewId && (
        <EditCustomer
          id={p.previewId}
          initial={{
            firstName: profile?.firstName ?? selected?.name.split(" ")[0] ?? "",
            lastName: profile?.lastName ?? selected?.name.split(" ").slice(1).join(" ") ?? "",
            phone: selected?.phone ?? "",
            email: profile?.email ?? selected?.email ?? "",
            dob: profile?.dateOfBirth ? profile.dateOfBirth.slice(0, 10) : "",
            address: profile?.address ?? "",
            notes: profile?.notes ?? "",
          }}
          onClose={() => setEditing(false)}
          onSaved={() => { setEditing(false); p.onSaved(); }}
        />
      )}
    </div>
  );
}

function EditCustomer({
  id, initial, onClose, onSaved,
}: {
  id: string;
  initial: { firstName: string; lastName: string; phone: string; email: string; dob: string; address: string; notes: string };
  onClose: () => void;
  onSaved: () => void;
}) {
  const [f, setF] = React.useState(initial);
  const [busy, setBusy] = React.useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF((s) => ({ ...s, [k]: e.target.value }));
  const L = "block text-[11px] font-semibold uppercase tracking-wider mb-1.5";

  const save = async () => {
    if (!f.firstName.trim() || !f.phone.trim()) { toast.error("First name and phone are required"); return; }
    setBusy(true);
    try {
      await api.put(`/customers/${id}`, {
        firstName: f.firstName.trim(),
        lastName: f.lastName.trim() || undefined,
        phone: f.phone.trim(),
        email: f.email.trim() || undefined,
        dateOfBirth: f.dob || undefined,
        address: f.address.trim() || undefined,
        notes: f.notes.trim() || undefined,
      });
      toast.success("Customer updated");
      onSaved();
    } catch (e: unknown) {
      toast.error((e as Error).message ?? "Could not update the customer");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[125] flex items-center justify-center p-4 backdrop-blur-[2px]" style={{ background: "var(--pos-overlay)" }} onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <form
        role="dialog" aria-modal="true" aria-label="Edit customer" data-pos-own-keys="true"
        onSubmit={(e) => { e.preventDefault(); void save(); }}
        onKeyDown={(e) => { if (e.key === "Escape" && !busy) { e.preventDefault(); e.stopPropagation(); onClose(); } }}
        className="w-full max-w-[520px] max-h-[92vh] overflow-y-auto rounded-2xl border shadow-2xl"
        style={{ background: "var(--pos-panel)", borderColor: "var(--pos-border)" }}
      >
        <div className="flex items-center justify-between px-5 h-14 border-b" style={{ borderColor: "var(--pos-border)" }}>
          <h2 className="text-base font-bold" style={text}>Edit customer</h2>
          <button type="button" onClick={onClose} className="h-8 w-8 rounded-md flex items-center justify-center hover:bg-white/10" style={muted} aria-label="Close"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-5 grid grid-cols-2 gap-3">
          <div><label className={L} style={muted}>First name *</label><input value={f.firstName} onChange={set("firstName")} autoFocus className={INPUT} style={INPUT_STYLE} /></div>
          <div><label className={L} style={muted}>Last name</label><input value={f.lastName} onChange={set("lastName")} className={INPUT} style={INPUT_STYLE} /></div>
          <div><label className={L} style={muted}>Phone *</label><input value={f.phone} onChange={set("phone")} inputMode="tel" className={`${INPUT} font-mono`} style={INPUT_STYLE} /></div>
          <div><label className={L} style={muted}>Email</label><input type="email" value={f.email} onChange={set("email")} className={INPUT} style={INPUT_STYLE} /></div>
          <div><label className={L} style={muted}>Birthday</label><input type="date" value={f.dob} max={new Date().toISOString().slice(0, 10)} onChange={set("dob")} className={INPUT} style={INPUT_STYLE} /></div>
          <div><label className={L} style={muted}>Address</label><input value={f.address} onChange={set("address")} maxLength={200} className={INPUT} style={INPUT_STYLE} /></div>
          <div className="col-span-2"><label className={L} style={muted}>Notes</label><textarea value={f.notes} onChange={set("notes")} rows={2} maxLength={300} placeholder="e.g. prefers a printed bill" className="w-full rounded-lg px-3 py-2 text-sm outline-none focus:border-[var(--pos-accent)]" style={INPUT_STYLE} /></div>
        </div>
        <div className="flex justify-end gap-2 px-5 h-16 items-center border-t" style={{ borderColor: "var(--pos-border)" }}>
          <button type="button" onClick={onClose} disabled={busy} className="h-11 px-5 rounded-lg text-sm font-semibold hover:bg-white/5" style={{ border: "1px solid var(--pos-border)", color: "var(--pos-text-soft)" }}>Cancel</button>
          <button type="submit" disabled={busy} className="h-11 px-6 rounded-lg text-sm font-bold text-white disabled:opacity-50 inline-flex items-center gap-2" style={{ background: "var(--pos-accent)" }}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}Save changes
          </button>
        </div>
      </form>
    </div>
  );
}
