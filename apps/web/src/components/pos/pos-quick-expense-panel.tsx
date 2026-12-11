"use client";

import * as React from "react";
import { Banknote, Loader2, RefreshCw, TrendingDown, Truck, X } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { withManagerApproval, ManagerApprovalCancelled } from "@/lib/cash-approval";
import { useShopWorkspace } from "@/lib/use-shop-profile";
import { formatNumber } from "@/lib/utils";
import { EXPENSE_CATEGORIES } from "@/lib/expense-categories";
import { PosRegisterSupplier } from "@/components/pos/pos-register-supplier";
import { PosSupplierCombobox } from "@/components/pos/pos-supplier-combobox";
import { parseApiList } from "@/lib/parse-api-list";

const INPUT_CLS =
  "w-full h-11 rounded-lg px-3 text-sm outline-none focus:border-[var(--pos-accent)] transition-colors";
const INPUT_STYLE = {
  background: "var(--pos-input, var(--pos-input))",
  border: "1px solid var(--pos-border, var(--pos-border))",
  color: "var(--pos-text, #fff)",
} as const;

const PAY_METHODS = [
  { value: "CASH", label: "Cash" },
  { value: "CARD", label: "Card" },
  { value: "BANK_TRANSFER", label: "Bank Transfer" },
  { value: "CHEQUE", label: "Cheque" },
  { value: "UPI", label: "UPI" },
];

type Mode = "expense" | "supplier";

type ExpenseRow = {
  id: string;
  description: string;
  amount: number;
  date: string;
  categoryId?: string | null;
  paymentMethod: string;
};

type SupplierRow = {
  id: string;
  name: string;
  phone?: string | null;
  balance?: number;
  advanceBalance?: number;
  code?: string;
};

type PaymentRow = {
  id: string;
  amount: number;
  method: string;
  paidAt: string;
  reference?: string | null;
  supplier?: { id: string; name: string; code?: string } | null;
};

type BankAccountRow = {
  id: string;
  code: string;
  name: string;
  type: string;
  bankName?: string | null;
  currentBalance?: number;
  isActive?: boolean;
};

const BANK_ACCOUNT_TYPES = new Set(["CURRENT", "SAVINGS"]);

export function PosQuickExpensePanel({
  onBack,
  onSaved,
}: {
  onBack: () => void;
  onSaved?: () => void;
}) {
  const { profile } = useShopWorkspace();
  const today = new Date().toISOString().slice(0, 10);
  const [mode, setMode] = React.useState<Mode>("expense");
  const [busy, setBusy] = React.useState(false);

  // Shared payment fields
  const [amount, setAmount] = React.useState("");
  const [method, setMethod] = React.useState("CASH");
  const [reference, setReference] = React.useState("");
  const [chequeDue, setChequeDue] = React.useState("");
  const [bankAccountId, setBankAccountId] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [bankAccounts, setBankAccounts] = React.useState<BankAccountRow[]>([]);

  // Shop expense fields
  const [description, setDescription] = React.useState("");
  const [date, setDate] = React.useState(today);
  const [categoryId, setCategoryId] = React.useState("Other Expenses");
  const [recent, setRecent] = React.useState<ExpenseRow[]>([]);

  // Supplier payment fields
  const [suppliers, setSuppliers] = React.useState<SupplierRow[]>([]);
  const [supplierLoading, setSupplierLoading] = React.useState(false);
  const [supplierTotal, setSupplierTotal] = React.useState<number | null>(null);
  const [supplierId, setSupplierId] = React.useState("");
  const [supplierAdvance, setSupplierAdvance] = React.useState(0);
  const [keepSupplierAdvance, setKeepSupplierAdvance] = React.useState(false);
  const [recentPayments, setRecentPayments] = React.useState<PaymentRow[]>([]);

  const selectedSupplier = React.useMemo(
    () => suppliers.find((s) => s.id === supplierId) ?? null,
    [suppliers, supplierId],
  );
  const supplierOutstanding = selectedSupplier?.balance ?? 0;
  const supplierWallet = supplierAdvance || selectedSupplier?.advanceBalance || 0;

  const selectableBanks = React.useMemo(
    () => bankAccounts.filter((b) => b.isActive !== false && BANK_ACCOUNT_TYPES.has(b.type)),
    [bankAccounts],
  );

  const selectedBank = React.useMemo(
    () => selectableBanks.find((b) => b.id === bankAccountId) ?? null,
    [selectableBanks, bankAccountId],
  );

  const loadRecent = React.useCallback(async () => {
    try {
      const res = await api.get<{ data: ExpenseRow[] }>("/accounting/expenses?limit=10");
      setRecent(parseApiList(res.data));
    } catch {
      /* ignore */
    }
  }, []);

  const loadBankAccounts = React.useCallback(async () => {
    try {
      const res = await api.get<BankAccountRow[] | { data: BankAccountRow[] }>("/accounting/bank-accounts");
      const raw = res.data;
      const list = parseApiList<BankAccountRow>(raw);
      setBankAccounts(list);
      setBankAccountId((prev) => {
        if (prev && list.some((b) => b.id === prev)) return prev;
        const banks = list.filter((b) => b.isActive !== false && BANK_ACCOUNT_TYPES.has(b.type));
        return banks[0]?.id ?? "";
      });
    } catch {
      /* ignore — cash payments still work */
    }
  }, []);

  const loadSuppliers = React.useCallback(async () => {
    setSupplierLoading(true);
    try {
      const [supRes, payRes] = await Promise.all([
        api.get<{ data: SupplierRow[] } | SupplierRow[]>("/suppliers?limit=200"),
        api.get<{ payments: PaymentRow[] }>("/suppliers/ap/payments?limit=10"),
      ]);
      const list = parseApiList<SupplierRow>(supRes.data);
      setSuppliers(
        [...list].sort((a, b) => (b.balance ?? 0) - (a.balance ?? 0) || a.name.localeCompare(b.name)),
      );
      setSupplierTotal(null);
      setRecentPayments(payRes.data?.payments ?? []);
    } catch (e: unknown) {
      toast.error((e as Error).message ?? "Failed to load suppliers");
    } finally {
      setSupplierLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadRecent();
    void loadBankAccounts();
  }, [loadRecent, loadBankAccounts]);

  React.useEffect(() => {
    if (mode === "supplier") void loadSuppliers();
  }, [mode, loadSuppliers]);

  React.useEffect(() => {
    if (!supplierId) {
      setSupplierAdvance(0);
      return;
    }
    let active = true;
    api.get<{ advanceBalance?: number }>(`/suppliers/${supplierId}/ap/advance`)
      .then((res) => { if (active) setSupplierAdvance(res.data?.advanceBalance ?? 0); })
      .catch(() => { if (active) setSupplierAdvance(0); });
    return () => { active = false; };
  }, [supplierId]);

  const resetShared = () => {
    setAmount("");
    setReference("");
    setChequeDue("");
    setNotes("");
    setMethod("CASH");
    setKeepSupplierAdvance(false);
  };

  const submitExpense = async () => {
    const amt = parseFloat(amount);
    if (!(amt > 0)) { toast.error("Enter a valid amount"); return; }
    if (!description.trim()) { toast.error("Description required"); return; }
    if (method === "CHEQUE" && !reference.trim()) {
      toast.error("Enter cheque number");
      return;
    }
    if (method === "CHEQUE" && !bankAccountId) {
      toast.error("Select your bank account");
      return;
    }

    setBusy(true);
    try {
      const body = {
        amount: amt,
        description: description.trim(),
        date,
        categoryId: categoryId || undefined,
        paymentMethod: method,
        reference: reference.trim() || undefined,
        ...(method === "CHEQUE"
          ? {
              chequeNumber: reference.trim(),
              chequeDueDate: chequeDue || undefined,
              chequeBankAccountId: bankAccountId || undefined,
              chequeBankName: selectedBank?.bankName || selectedBank?.name || undefined,
            }
          : {}),
      };
      await withManagerApproval(`Approve expense of LKR ${formatNumber(amt)}`, (headers) =>
        api.post("/accounting/expenses", body, headers ? { headers } : undefined));
      toast.success(`Expense recorded: LKR ${formatNumber(amt)}`);
      onSaved?.();
      setDescription("");
      setDate(today);
      setCategoryId("Other Expenses");
      resetShared();
      void loadRecent();
    } catch (e: unknown) {
      toast.error(e instanceof ManagerApprovalCancelled ? "Expense not approved — nothing was recorded" : (e as Error).message ?? "Failed to record expense");
    } finally {
      setBusy(false);
    }
  };

  const submitSupplierPayment = async () => {
    const amt = parseFloat(amount);
    if (!supplierId) { toast.error("Select a supplier"); return; }
    if (!(amt > 0)) { toast.error("Enter a valid amount"); return; }
    if (method === "CHEQUE" && !reference.trim()) {
      toast.error("Enter cheque number");
      return;
    }
    if (method === "CHEQUE" && !chequeDue.trim()) {
      toast.error("Cheque due date is required");
      return;
    }
    if ((method === "CHEQUE" || method === "BANK_TRANSFER") && !bankAccountId) {
      toast.error("Select your bank account");
      return;
    }
    const bal = supplierOutstanding;
    const excess = Math.max(0, amt - bal);
    if (excess > 0.01 && !keepSupplierAdvance && bal > 0.009) {
      toast.error("Enable supplier wallet to keep the amount above the outstanding balance");
      return;
    }

    setBusy(true);
    try {
      const payBody = {
        amount: amt,
        method,
        reference: reference.trim() || undefined,
        notes: notes.trim() || undefined,
        ...(excess > 0.01 && (keepSupplierAdvance || bal <= 0.009) ? { allowAdvance: true } : {}),
        ...(method === "CHEQUE" || method === "BANK_TRANSFER"
          ? {
              bankAccountId,
              chequeBankAccountId: bankAccountId,
              chequeBankName: selectedBank?.bankName || selectedBank?.name || undefined,
            }
          : {}),
        ...(method === "CHEQUE"
          ? {
              chequeNumber: reference.trim(),
              chequeDueDate: chequeDue.trim(),
            }
          : {}),
      };
      const res = await withManagerApproval(`Approve supplier payment of LKR ${formatNumber(amt)}`, (headers) =>
        api.post<{ appliedTotal?: number }>(`/suppliers/${supplierId}/ap/payment`, payBody, headers ? { headers } : undefined));
      const applied = res.data?.appliedTotal ?? amt;
      toast.success(`Supplier paid: LKR ${formatNumber(applied)} → ${selectedSupplier?.name ?? "supplier"}${excess > 0.01 ? ` · Wallet +LKR ${formatNumber(excess)}` : ""}`);
      onSaved?.();
      resetShared();
      setNotes("");
      void loadSuppliers();
    } catch (e: unknown) {
      toast.error(e instanceof ManagerApprovalCancelled ? "Supplier payment not approved — nothing was paid" : (e as Error).message ?? "Supplier payment failed");
    } finally {
      setBusy(false);
    }
  };

  const amt = parseFloat(amount);
  const amtOk = Number.isFinite(amt) && amt > 0;
  const isExpense = mode === "expense";
  const submit = () => void (isExpense ? submitExpense() : submitSupplierPayment());
  const methodLabel = PAY_METHODS.find((m) => m.value === method)?.label ?? method;
  const balanceAfter = Math.max(0, supplierOutstanding - (amtOk ? amt : 0));
  const toWallet = amtOk && amt > supplierOutstanding + 0.01 ? amt - supplierOutstanding : 0;

  const lblBase = "text-[11px] font-semibold uppercase tracking-wider";
  // Every field: same label row height, same 44px control height, same radius.
  const lbl = `flex items-center h-7 mb-1 ${lblBase}`;
  const muted = { color: "var(--pos-muted)" } as const;
  const text = { color: "var(--pos-text)" } as const;
  const choice = (on: boolean) => ({
    background: on ? "rgba(var(--pos-accent-rgb),0.14)" : "var(--pos-input)",
    color: on ? "var(--pos-accent)" : "var(--pos-text-soft)",
    border: `1px solid ${on ? "var(--pos-accent)" : "var(--pos-border)"}`,
  });
  const SummaryRow = ({ k, v, strong, color }: { k: string; v: React.ReactNode; strong?: boolean; color?: string }) => (
    <div className="flex items-baseline justify-between gap-3 py-1.5">
      <span className="text-xs" style={muted}>{k}</span>
      <span className={`text-sm tabular-nums text-right truncate ${strong ? "font-bold" : "font-medium"}`} style={{ color: color ?? "var(--pos-text)" }}>{v}</span>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center p-4"
      style={{ background: "var(--pos-overlay)" }}
      onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onBack(); }}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="pos-qe-title"
        data-pos-own-keys="true"
        tabIndex={-1}
        onSubmit={(e) => { e.preventDefault(); if (!busy) submit(); }}
        onKeyDown={(e) => { if (e.key === "Escape" && !busy) { e.preventDefault(); e.stopPropagation(); onBack(); } }}
        className="w-full max-w-[960px] max-h-[min(720px,94vh)] flex flex-col rounded-xl border overflow-hidden outline-none shadow-2xl"
        style={{ background: "var(--pos-panel)", borderColor: "var(--pos-border)" }}
      >
        {/* Header: title + mode switch on one line */}
        <div className="flex items-center gap-4 px-5 h-16 border-b shrink-0" style={{ borderColor: "var(--pos-border)" }}>
          <div className="min-w-0 flex-1">
            <h2 id="pos-qe-title" className="text-base font-bold leading-tight" style={text}>
              {isExpense ? "Record expense" : "Pay supplier"}
            </h2>
            <p className="text-xs truncate" style={muted}>
              {isExpense ? "Money paid out for the shop" : "Settles the oldest open bills first"} · {profile.label}
            </p>
          </div>
          <div role="tablist" aria-label="Payment type" className="flex p-0.5 rounded-lg shrink-0" style={{ background: "var(--pos-input)", border: "1px solid var(--pos-border)" }}>
            {([
              { id: "expense" as const, label: "Expense", icon: TrendingDown },
              { id: "supplier" as const, label: "Supplier", icon: Truck },
            ]).map((tab) => {
              const on = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => setMode(tab.id)}
                  disabled={busy}
                  className="h-8 px-3.5 rounded-md flex items-center gap-1.5 text-xs font-semibold transition-colors"
                  style={{ background: on ? "var(--pos-panel)" : "transparent", color: on ? "var(--pos-text)" : "var(--pos-muted)", boxShadow: on ? "0 1px 2px rgba(0,0,0,0.25)" : "none" }}
                >
                  <tab.icon className="h-3.5 w-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={onBack}
            disabled={busy}
            className="h-8 w-8 rounded-md flex items-center justify-center shrink-0 hover:bg-white/10 disabled:opacity-40"
            aria-label="Close (Esc)"
            title="Close (Esc)"
          >
            <X className="h-4 w-4" style={muted} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 grid md:grid-cols-[minmax(0,1fr)_300px]">
          {/* Form */}
          <div className="overflow-y-auto px-5 py-4 space-y-3">
            {!isExpense && (
              <div>
                <div className="flex items-center justify-between h-7 mb-1">
                  <span className={lblBase} style={muted}>Supplier</span>
                  <PosRegisterSupplier
                    disabled={busy}
                    onRegistered={(s) => {
                      setSuppliers((prev) =>
                        prev.some((x) => x.id === s.id)
                          ? prev
                          : [{ ...s, balance: s.balance ?? 0, code: s.code ?? undefined }, ...prev],
                      );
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
                    inputClassName="h-11 rounded-lg"
                    onSelect={(s) => {
                      setSuppliers((prev) => (prev.some((x) => x.id === s.id) ? prev : [...prev, s]));
                      setSupplierId(s.id);
                      if ((s.balance ?? 0) > 0 && !amount) setAmount(String(s.balance));
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => void loadSuppliers()}
                    disabled={supplierLoading || busy}
                    className="h-11 w-11 rounded-lg flex items-center justify-center shrink-0 hover:bg-white/10 disabled:opacity-50"
                    style={{ border: "1px solid var(--pos-border)", color: "var(--pos-muted)" }}
                    aria-label="Reload suppliers"
                    title="Reload suppliers"
                  >
                    <RefreshCw className={`h-4 w-4 ${supplierLoading ? "animate-spin" : ""}`} />
                  </button>
                </div>
              </div>
            )}

            {isExpense && (
              <div>
                <label htmlFor="pos-qe-desc" className={lbl} style={muted}>Description</label>
                <input
                  id="pos-qe-desc"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. Three-wheeler hire, packing bags"
                  className={INPUT_CLS}
                  style={INPUT_STYLE}
                  autoFocus
                />
              </div>
            )}

            {/* Amount */}
            <div>
              <div className="flex items-center justify-between h-7 mb-1">
                <label htmlFor="pos-qe-amount" className={lblBase} style={muted}>Amount</label>
                {!isExpense && supplierOutstanding > 0.009 && (
                  <button
                    type="button"
                    onClick={() => setAmount(String(supplierOutstanding))}
                    className="text-xs font-semibold hover:underline"
                    style={{ color: "var(--pos-accent)" }}
                  >
                    Pay full · {formatNumber(supplierOutstanding)}
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2 h-11 px-3 rounded-lg focus-within:border-[var(--pos-accent)]" style={{ background: "var(--pos-input)", border: "1px solid var(--pos-border)" }}>
                <span className="text-sm font-semibold" style={muted}>LKR</span>
                <input
                  id="pos-qe-amount"
                  type="number"
                  inputMode="decimal"
                  min={0.01}
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  className="flex-1 min-w-0 bg-transparent outline-none text-lg font-bold tabular-nums text-right"
                  style={text}
                  autoFocus={!isExpense}
                />
              </div>
              {!isExpense && selectedSupplier && (supplierOutstanding <= 0.009 || toWallet > 0) && (
                <label className="mt-2 flex items-center gap-2 text-xs" style={{ color: "var(--pos-text-soft)" }}>
                  <input type="checkbox" checked={keepSupplierAdvance} onChange={(e) => setKeepSupplierAdvance(e.target.checked)} />
                  Keep the extra amount in the supplier wallet
                </label>
              )}
            </div>

            {isExpense && (
              <div>
                <span className={lbl} style={muted}>Category</span>
                <div className="grid grid-cols-3 gap-2">
                  {EXPENSE_CATEGORIES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-pressed={categoryId === c}
                      onClick={() => setCategoryId(c)}
                      className="h-11 px-2 rounded-lg text-sm font-semibold truncate transition-colors"
                      style={choice(categoryId === c)}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <span className={lbl} style={muted}>Paid by</span>
              <div className="grid grid-cols-5 gap-2">
                {PAY_METHODS.map((m) => (
                  <button
                    key={m.value}
                    type="button"
                    aria-pressed={method === m.value}
                    onClick={() => setMethod(m.value)}
                    className="h-11 px-1 rounded-lg text-sm font-semibold truncate transition-colors"
                    style={choice(method === m.value)}
                  >
                    {m.value === "BANK_TRANSFER" ? "Bank" : m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-x-3 gap-y-3">
              {isExpense && (
                <div>
                  <label htmlFor="pos-qe-date" className={lbl} style={muted}>Date</label>
                  <input id="pos-qe-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className={INPUT_CLS} style={INPUT_STYLE} />
                </div>
              )}
              <div>
                <label htmlFor="pos-qe-ref" className={lbl} style={muted}>{method === "CHEQUE" ? "Cheque no." : "Reference"}</label>
                <input
                  id="pos-qe-ref"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder={method === "CHEQUE" ? "Cheque number" : "Bill / receipt no. (optional)"}
                  className={INPUT_CLS}
                  style={INPUT_STYLE}
                />
              </div>
              {method === "CHEQUE" && (
                <div>
                  <label htmlFor="pos-qe-chqdate" className={lbl} style={muted}>Cheque date</label>
                  <input id="pos-qe-chqdate" type="date" value={chequeDue} min="2000-01-01" max="2099-12-31" onChange={(e) => setChequeDue(e.target.value)} className={INPUT_CLS} style={INPUT_STYLE} />
                </div>
              )}
              {!isExpense && (
                <div>
                  <label htmlFor="pos-qe-notes" className={lbl} style={muted}>Note</label>
                  <input id="pos-qe-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional" className={INPUT_CLS} style={INPUT_STYLE} />
                </div>
              )}
              {(method === "CHEQUE" || (!isExpense && method === "BANK_TRANSFER")) && (
                <div className="col-span-2">
                  <label htmlFor="pos-qe-bank" className={lbl} style={muted}>Pay from bank account</label>
                  <select id="pos-qe-bank" value={bankAccountId} onChange={(e) => setBankAccountId(e.target.value)} disabled={busy} className={INPUT_CLS} style={INPUT_STYLE}>
                    <option value="">
                      {selectableBanks.length === 0 ? "No bank accounts — add one in Accounting → Banks" : "Select bank account…"}
                    </option>
                    {selectableBanks.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.code} · {b.name}
                        {b.bankName ? ` (${b.bankName})` : ""}
                        {typeof b.currentBalance === "number" ? ` — LKR ${formatNumber(b.currentBalance)}` : ""}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>

          {/* Summary + recent */}
          <aside className="hidden md:flex flex-col min-h-0 border-l" style={{ borderColor: "var(--pos-border)", background: "var(--pos-elevated)" }}>
            <div className="px-5 pt-4 pb-3 border-b shrink-0" style={{ borderColor: "var(--pos-border)" }}>
              <p className={lbl} style={muted}>Summary</p>
              {isExpense ? (
                <>
                  <SummaryRow k="Category" v={categoryId} />
                  <SummaryRow k="Paid by" v={methodLabel} />
                  <SummaryRow k="Date" v={date ? new Date(date).toLocaleDateString("en-LK", { day: "2-digit", month: "short", year: "numeric" }) : "—"} />
                </>
              ) : (
                <>
                  <SummaryRow k="Supplier" v={selectedSupplier?.name ?? "Not selected"} color={selectedSupplier ? undefined : "var(--pos-muted)"} />
                  <SummaryRow k="Outstanding" v={`LKR ${formatNumber(supplierOutstanding)}`} color={supplierOutstanding > 0.009 ? "var(--pos-warn-soft)" : undefined} />
                  <div className="flex items-center justify-between gap-2 py-1.5">
                    <span className="text-xs" style={muted}>Supplier wallet</span>
                    <span className="flex items-center gap-2">
                      {supplierWallet > 0.009 && supplierOutstanding > 0.009 && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={async () => {
                            try {
                              const applyAmount = Math.min(supplierWallet, supplierOutstanding);
                              const result = await api.post<{ applied: number; advanceBalance: number }>(`/suppliers/${supplierId}/ap/advance/apply`, { amount: applyAmount });
                              setSupplierAdvance(result.data.advanceBalance);
                              await loadSuppliers();
                              toast.success(`Supplier wallet applied: LKR ${formatNumber(result.data.applied)}`);
                            } catch (e: unknown) {
                              toast.error((e as Error).message ?? "Could not apply supplier wallet");
                            }
                          }}
                          className="text-[11px] font-semibold hover:underline disabled:opacity-50"
                          style={{ color: "var(--pos-accent)" }}
                        >
                          Apply
                        </button>
                      )}
                      <span className="text-sm font-medium tabular-nums" style={{ color: "var(--pos-success)" }}>LKR {formatNumber(supplierWallet)}</span>
                    </span>
                  </div>
                  <SummaryRow k="Paid by" v={methodLabel} />
                </>
              )}
              <div className="mt-2 pt-2.5 border-t flex items-baseline justify-between" style={{ borderColor: "var(--pos-border)" }}>
                <span className="text-xs font-semibold" style={muted}>{isExpense ? "Total" : "Paying now"}</span>
                <span className="text-xl font-bold tabular-nums" style={text}>LKR {formatNumber(amtOk ? amt : 0)}</span>
              </div>
              {!isExpense && selectedSupplier && (
                <SummaryRow
                  k={toWallet > 0 ? (keepSupplierAdvance ? "To wallet" : "Over outstanding") : "Balance after"}
                  v={`LKR ${formatNumber(toWallet > 0 ? toWallet : balanceAfter)}`}
                  color={toWallet > 0 ? "var(--pos-warn-soft)" : balanceAfter > 0.009 ? "var(--pos-text-soft)" : "var(--pos-success)"}
                />
              )}
            </div>
            <p className="px-5 pt-3 pb-1 text-[11px] font-semibold uppercase tracking-wider shrink-0" style={muted}>
              {isExpense ? "Recent expenses" : "Recent payments"}
            </p>
            <ul className="flex-1 overflow-y-auto px-5 pb-4">
              {(isExpense ? recent.length : recentPayments.length) === 0 && (
                <li className="text-xs py-2" style={{ color: "var(--pos-muted-2)" }}>No entries yet</li>
              )}
              {isExpense
                ? recent.map((e) => (
                    <li key={e.id} className="py-2 border-b last:border-0" style={{ borderColor: "var(--pos-border)" }}>
                      <div className="flex justify-between gap-2 text-xs">
                        <span className="font-medium truncate" style={text}>{e.description}</span>
                        <span className="font-semibold tabular-nums shrink-0" style={text}>{formatNumber(e.amount)}</span>
                      </div>
                      <p className="text-[11px] mt-0.5" style={muted}>
                        {e.categoryId || "—"} · {new Date(e.date).toLocaleDateString("en-LK", { day: "2-digit", month: "short" })}
                      </p>
                    </li>
                  ))
                : recentPayments.map((p) => (
                    <li key={p.id} className="py-2 border-b last:border-0" style={{ borderColor: "var(--pos-border)" }}>
                      <div className="flex justify-between gap-2 text-xs">
                        <span className="font-medium truncate" style={text}>{p.supplier?.name ?? "Supplier"}</span>
                        <span className="font-semibold tabular-nums shrink-0" style={text}>{formatNumber(p.amount)}</span>
                      </div>
                      <p className="text-[11px] mt-0.5" style={muted}>
                        {p.method.replace(/_/g, " ").toLowerCase()}{p.reference ? ` · ${p.reference}` : ""} · {new Date(p.paidAt).toLocaleDateString("en-LK", { day: "2-digit", month: "short" })}
                      </p>
                    </li>
                  ))}
            </ul>
          </aside>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 px-5 h-16 border-t shrink-0" style={{ borderColor: "var(--pos-border)" }}>
          <p className="text-xs min-w-0 truncate" style={muted}>
            {method === "CASH" ? "Paid from the cash drawer" : `Paid by ${methodLabel.toLowerCase()}`} · Enter to save · Esc to close
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onBack}
              disabled={busy}
              className="h-11 px-5 rounded-lg text-sm font-semibold hover:bg-white/5 disabled:opacity-40"
              style={{ border: "1px solid var(--pos-border)", color: "var(--pos-text-soft)" }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || !amtOk || (!isExpense && !supplierId)}
              className="h-11 px-5 min-w-[180px] rounded-lg flex items-center justify-center gap-2 text-sm font-bold text-white disabled:opacity-50"
              style={{ background: "var(--pos-accent)" }}
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Banknote className="h-4 w-4" />}
              {isExpense ? "Save" : "Pay"}{amtOk ? ` LKR ${formatNumber(amt)}` : ""}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
