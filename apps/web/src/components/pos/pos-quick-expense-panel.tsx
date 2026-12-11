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
  const isExpense = mode === "expense";
  const fromDrawer = method === "CASH";
  const submit = () => void (isExpense ? submitExpense() : submitSupplierPayment());
  const label = "text-xs font-semibold";
  const labelStyle = { color: "var(--pos-muted)" } as const;
  const segBtn = (on: boolean) => ({
    background: on ? "var(--pos-text)" : "transparent",
    color: on ? "var(--pos-panel)" : "var(--pos-text-soft)",
    border: `1px solid ${on ? "var(--pos-text)" : "var(--pos-border)"}`,
  });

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
        className="w-full max-w-[920px] max-h-[90vh] flex flex-col rounded-xl border overflow-hidden outline-none"
        style={{ background: "var(--pos-panel)", borderColor: "var(--pos-border)" }}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-4 shrink-0">
          <div className="flex items-start gap-3 min-w-0">
            <div className="h-10 w-10 rounded-lg flex items-center justify-center shrink-0" style={{ background: "var(--pos-warn-bg)" }}>
              {isExpense ? <TrendingDown className="h-5 w-5" style={{ color: "var(--pos-warn)" }} /> : <Truck className="h-5 w-5" style={{ color: "var(--pos-accent)" }} />}
            </div>
            <div className="min-w-0">
              <h2 id="pos-qe-title" className="text-lg font-bold leading-tight" style={{ color: "var(--pos-text)" }}>
                {isExpense ? "Quick expense" : "Supplier payment"}
              </h2>
              <p className="text-sm" style={{ color: "var(--pos-muted)" }}>
                {isExpense
                  ? "Pay a shop expense from the counter: petty cash, transport, bags."
                  : "Pay a supplier from the counter, applied to their oldest open bills first."}
                {" "}<span className="font-medium">{profile.label}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onBack}
            disabled={busy}
            className="h-9 w-9 rounded-lg flex items-center justify-center shrink-0 hover:bg-white/10 disabled:opacity-40"
            aria-label="Close (Esc)"
            title="Close (Esc)"
          >
            <X className="h-5 w-5" style={{ color: "var(--pos-muted)" }} />
          </button>
        </div>

        {/* Mode */}
        <div className="px-6 pb-4 shrink-0">
          <div role="tablist" aria-label="What are you paying?" className="grid grid-cols-2 gap-1 p-1 rounded-lg" style={{ background: "var(--pos-input)" }}>
            {([
              { id: "expense" as const, label: "Shop expense", icon: TrendingDown },
              { id: "supplier" as const, label: "Supplier payment", icon: Truck },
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
                  className="h-10 rounded-md flex items-center justify-center gap-2 text-sm font-semibold transition-colors"
                  style={{
                    background: on ? "var(--pos-panel)" : "transparent",
                    color: on ? "var(--pos-text)" : "var(--pos-muted)",
                    boxShadow: on ? "0 1px 2px rgba(0,0,0,0.12)" : "none",
                  }}
                >
                  <tab.icon className="h-4 w-4" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 grid md:grid-cols-[minmax(0,1fr)_280px] border-t" style={{ borderColor: "var(--pos-border)" }}>
          <div className="overflow-y-auto px-6 py-5 space-y-5">
            {mode === "supplier" && (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className={label} style={labelStyle}>Supplier</label>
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
                    className="h-10 w-10 rounded-lg flex items-center justify-center shrink-0 hover:bg-white/10 disabled:opacity-50"
                    style={{ border: "1px solid var(--pos-border)", color: "var(--pos-muted)" }}
                    aria-label="Reload suppliers"
                  >
                    <RefreshCw className={`h-4 w-4 ${supplierLoading ? "animate-spin" : ""}`} />
                  </button>
                </div>
                {selectedSupplier && (
                  <div className="grid grid-cols-2 gap-2">
                    <div className="px-3 py-2.5 rounded-lg border" style={{ borderColor: "var(--pos-border)", background: "var(--pos-input)" }}>
                      <p className="text-[11px] font-semibold uppercase tracking-wide" style={labelStyle}>Outstanding</p>
                      <p className="text-base font-bold tabular-nums" style={{ color: (selectedSupplier.balance ?? 0) > 0 ? "var(--pos-warn-soft)" : "var(--pos-success)" }}>
                        LKR {formatNumber(selectedSupplier.balance ?? 0)}
                      </p>
                    </div>
                    <div className="px-3 py-2.5 rounded-lg border flex items-center justify-between gap-2" style={{ borderColor: "var(--pos-border)", background: "var(--pos-input)" }}>
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wide" style={labelStyle}>Supplier wallet</p>
                        <p className="text-base font-bold tabular-nums" style={{ color: "var(--pos-success)" }}>LKR {formatNumber(supplierWallet)}</p>
                      </div>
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
                          className="px-2.5 h-8 rounded-md text-xs font-semibold text-white disabled:opacity-50"
                          style={{ background: "var(--pos-success)" }}
                        >
                          Apply
                        </button>
                      )}
                    </div>
                  </div>
                )}
                {selectedSupplier && (supplierOutstanding <= 0.009 || amt > supplierOutstanding + 0.01) && (
                  <label className="flex items-center gap-2 text-sm" style={{ color: "var(--pos-text-soft)" }}>
                    <input type="checkbox" checked={keepSupplierAdvance} onChange={(e) => setKeepSupplierAdvance(e.target.checked)} />
                    Keep the amount above the outstanding in the supplier wallet
                  </label>
                )}
              </div>
            )}

            {/* Amount */}
            <div className="space-y-2">
              <label htmlFor="pos-qe-amount" className={label} style={labelStyle}>Amount</label>
              <div className="flex items-center gap-2 h-14 px-4 rounded-lg border-2 focus-within:border-[var(--pos-accent)]" style={{ borderColor: "var(--pos-border)", background: "var(--pos-input)" }}>
                <span className="text-base font-semibold" style={labelStyle}>LKR</span>
                <input
                  id="pos-qe-amount"
                  type="number"
                  inputMode="decimal"
                  min={0.01}
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  className="flex-1 min-w-0 bg-transparent outline-none text-3xl font-bold tabular-nums"
                  style={{ color: "var(--pos-text)" }}
                  autoFocus
                />
              </div>
            </div>

            {isExpense && (
              <>
                <div className="space-y-2">
                  <label htmlFor="pos-qe-desc" className={label} style={labelStyle}>What is it for?</label>
                  <input
                    id="pos-qe-desc"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="e.g. Three-wheeler hire, packing bags"
                    className={INPUT_CLS}
                    style={INPUT_STYLE}
                  />
                </div>
                <fieldset className="space-y-2">
                  <legend className={`${label} mb-2`} style={labelStyle}>Category</legend>
                  <div className="flex flex-wrap gap-2">
                    {EXPENSE_CATEGORIES.map((c) => (
                      <button
                        key={c}
                        type="button"
                        aria-pressed={categoryId === c}
                        onClick={() => setCategoryId(c)}
                        className="h-9 px-3.5 rounded-full text-sm font-medium transition-colors"
                        style={segBtn(categoryId === c)}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                </fieldset>
              </>
            )}

            <fieldset className="space-y-2">
              <legend className={`${label} mb-2`} style={labelStyle}>Paid by</legend>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                {PAY_METHODS.map((m) => (
                  <button
                    key={m.value}
                    type="button"
                    aria-pressed={method === m.value}
                    onClick={() => setMethod(m.value)}
                    className="h-10 rounded-lg text-sm font-semibold transition-colors"
                    style={segBtn(method === m.value)}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </fieldset>

            <div className="grid sm:grid-cols-2 gap-4">
              {isExpense && (
                <div className="space-y-2">
                  <label htmlFor="pos-qe-date" className={label} style={labelStyle}>Date</label>
                  <input id="pos-qe-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className={INPUT_CLS} style={INPUT_STYLE} />
                </div>
              )}
              <div className="space-y-2">
                <label htmlFor="pos-qe-ref" className={label} style={labelStyle}>{method === "CHEQUE" ? "Cheque number" : "Reference (optional)"}</label>
                <input
                  id="pos-qe-ref"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder={method === "CHEQUE" ? "Cheque number" : "Receipt or bill number"}
                  className={INPUT_CLS}
                  style={INPUT_STYLE}
                />
              </div>
              {method === "CHEQUE" && (
                <div className="space-y-2">
                  <label htmlFor="pos-qe-chqdate" className={label} style={labelStyle}>Cheque date</label>
                  <input id="pos-qe-chqdate" type="date" value={chequeDue} min="2000-01-01" max="2099-12-31" onChange={(e) => setChequeDue(e.target.value)} className={INPUT_CLS} style={INPUT_STYLE} />
                </div>
              )}
              {!isExpense && (
                <div className="space-y-2 sm:col-span-2">
                  <label htmlFor="pos-qe-notes" className={label} style={labelStyle}>Note (optional)</label>
                  <input id="pos-qe-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Note for this payment" className={INPUT_CLS} style={INPUT_STYLE} />
                </div>
              )}
              {(method === "CHEQUE" || (!isExpense && method === "BANK_TRANSFER")) && (
                <div className="space-y-2 sm:col-span-2">
                  <label htmlFor="pos-qe-bank" className={label} style={labelStyle}>Our bank account</label>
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

          {/* Recent */}
          <aside className="hidden md:flex flex-col min-h-0 border-l" style={{ borderColor: "var(--pos-border)", background: "var(--pos-elevated)" }}>
            <p className="px-5 pt-5 pb-3 text-xs font-semibold uppercase tracking-wide shrink-0" style={labelStyle}>
              {isExpense ? "Recent expenses" : "Recent supplier payments"}
            </p>
            <ul className="flex-1 overflow-y-auto px-5 pb-5 space-y-1">
              {(isExpense ? recent.length : recentPayments.length) === 0 && (
                <li className="text-sm" style={{ color: "var(--pos-muted-2)" }}>Nothing yet</li>
              )}
              {isExpense
                ? recent.map((e) => (
                    <li key={e.id} className="py-2 border-b" style={{ borderColor: "var(--pos-border)" }}>
                      <div className="flex justify-between gap-2 text-sm">
                        <span className="font-medium truncate" style={{ color: "var(--pos-text)" }}>{e.description}</span>
                        <span className="font-semibold tabular-nums shrink-0" style={{ color: "var(--pos-text)" }}>{formatNumber(e.amount)}</span>
                      </div>
                      <p className="text-xs" style={labelStyle}>
                        {e.categoryId || "—"} · {e.paymentMethod} · {new Date(e.date).toLocaleDateString("en-LK", { day: "2-digit", month: "short" })}
                      </p>
                    </li>
                  ))
                : recentPayments.map((p) => (
                    <li key={p.id} className="py-2 border-b" style={{ borderColor: "var(--pos-border)" }}>
                      <div className="flex justify-between gap-2 text-sm">
                        <span className="font-medium truncate" style={{ color: "var(--pos-text)" }}>{p.supplier?.name ?? "Supplier"}</span>
                        <span className="font-semibold tabular-nums shrink-0" style={{ color: "var(--pos-text)" }}>{formatNumber(p.amount)}</span>
                      </div>
                      <p className="text-xs" style={labelStyle}>
                        {p.method}{p.reference ? ` · ${p.reference}` : ""} · {new Date(p.paidAt).toLocaleDateString("en-LK", { day: "2-digit", month: "short" })}
                      </p>
                    </li>
                  ))}
            </ul>
          </aside>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-t shrink-0" style={{ borderColor: "var(--pos-border)" }}>
          <p className="text-sm tabular-nums min-w-0 truncate" style={labelStyle}>
            {amt > 0
              ? <>LKR <span className="font-bold" style={{ color: "var(--pos-text)" }}>{formatNumber(amt)}</span>{fromDrawer ? " out of the cash drawer" : ` by ${method.replace(/_/g, " ").toLowerCase()}`}</>
              : "A manager approves payments above your limit."}
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onBack}
              disabled={busy}
              className="h-11 px-4 rounded-lg text-sm font-semibold disabled:opacity-40"
              style={{ border: "1px solid var(--pos-border)", color: "var(--pos-text-soft)" }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="h-11 px-5 rounded-lg flex items-center gap-2 text-sm font-bold text-white disabled:opacity-50"
              style={{ background: isExpense ? "var(--pos-warn)" : "var(--pos-accent)" }}
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : isExpense ? <TrendingDown className="h-4 w-4" /> : <Banknote className="h-4 w-4" />}
              {isExpense ? "Record expense" : "Pay supplier"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
