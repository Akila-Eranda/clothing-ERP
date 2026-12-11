"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { Banknote, Loader2, PlayCircle, X, AlertTriangle, CheckCircle2, Monitor, Building2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { withManagerApproval, ManagerApprovalCancelled } from "@/lib/cash-approval";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatNumber } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";
import { useBranchStore } from "@/stores/branch-store";
import { useBranchContext } from "@/components/branch/branch-provider";
import { bypassesWorkflowApproval, isWorkflowApproverRole } from "@/lib/workflow-access";
import { readPosCounterId, writePosCounterId, clearPosCounterId } from "@/lib/pos-counter";
import { openingFloatProblem } from "@/lib/opening-float";

interface PosShiftGateProps {
  onShiftReady: () => void;
  onClose?: () => void;
  /** PIN-unlocked cashier; falls back to the logged-in user. */
  cashierName?: string | null;
}

type CounterRow = { id: string; name: string; code: string; sortOrder?: number };

type HandoverPreview = {
  required: boolean;
  /** null during a blind cash count: the incoming cashier counts without seeing the balance. */
  expectedCash: number | null;
  pendingApproval: boolean;
  approvalThreshold?: number;
  wallets: { registerId: string; cashierName: string; status: string; amount: number | null }[];
  blindCount?: boolean;
};

type CounterCash = {
  counterId: string;
  /** null during a blind cash count (drawer balances hidden from cashiers). */
  total: number | null;
  wallets: { registerId: string; cashierId: string; cashierName: string; status: string; amount: number | null }[];
};

export function PosShiftGate({ onShiftReady, onClose, cashierName: cashierNameProp }: PosShiftGateProps) {
  const { user } = useAuthStore();
  const { branches, ready: branchReady } = useBranchContext();
  const { activeBranchId, activeBranchName, setBranch } = useBranchStore();
  const [checking, setChecking] = React.useState(true);
  const [pendingApproval, setPendingApproval] = React.useState(false);
  const [pendingRegisterId, setPendingRegisterId] = React.useState<string | null>(null);
  const [approving, setApproving] = React.useState(false);
  const [openingCash, setOpeningCash] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [suggested, setSuggested] = React.useState<number | null>(null);
  const [counters, setCounters] = React.useState<CounterRow[]>([]);
  const [counterId, setCounterId] = React.useState("");
  const [existingOpen, setExistingOpen] = React.useState(false);
  const [activeRegisterId, setActiveRegisterId] = React.useState<string | null>(null);
  const [switching, setSwitching] = React.useState(false);
  const [counterCash, setCounterCash] = React.useState<Record<string, CounterCash>>({});
  const [handover, setHandover] = React.useState<HandoverPreview | null>(null);
  const [countIt, setCountIt] = React.useState(false);
  const [countedCash, setCountedCash] = React.useState("");
  const [handoverReason, setHandoverReason] = React.useState("");
  const [maxFloat, setMaxFloat] = React.useState<number | null>(null);
  /** Cashier switch: take over (close) the other cashier's shift instead of sharing the drawer. */
  const [takeOver, setTakeOver] = React.useState(false);
  // Another cashier is still open on this counter (F12 switch): share the drawer by default.
  const canShare = !!handover?.required && handover.wallets.some((w) => w.status === "OPEN");
  const sharing = canShare && !takeOver;
  const onShiftReadyRef = React.useRef(onShiftReady);
  onShiftReadyRef.current = onShiftReady;
  const canApprove =
    bypassesWorkflowApproval(user?.role) || isWorkflowApproverRole(user?.role);

  /** The cashier's wallet is per counter — look it up for the selected counter. */
  const checkWallet = React.useCallback(async (forCounterId: string) => {
    setPendingApproval(false);
    setPendingRegisterId(null);
    setExistingOpen(false);
    setActiveRegisterId(null);
    setHandover(null);
    setTakeOver(false);
    setCountIt(false);
    setCountedCash("");
    setHandoverReason("");
    const q = forCounterId ? `?counterId=${encodeURIComponent(forCounterId)}` : "";
    const [activeRes, suggestRes, handoverRes] = await Promise.all([
      api.get<{ id?: string; status?: string; variance?: number; counterId?: string } | null>(`/cash/active${q}`),
      api.get<{ suggestedOpening: number | null; maxOpeningFloat?: number }>(`/cash/opening-suggestion${q}`).catch(() => ({ data: null })),
      forCounterId
        ? api.get<HandoverPreview>(`/cash/handover-preview${q}`).catch(() => ({ data: null }))
        : Promise.resolve({ data: null }),
    ]);
    // Another cashier's cash is still in this counter's drawer: the shift starts from that balance.
    if (handoverRes.data?.required) setHandover(handoverRes.data);
    const suggestion = suggestRes.data?.suggestedOpening ?? null;
    setMaxFloat(suggestRes.data?.maxOpeningFloat ?? null);
    setSuggested(suggestion);
    setOpeningCash(suggestion != null ? String(suggestion) : "");
    if (activeRes.data?.status === "OPEN") {
      setExistingOpen(true);
      setActiveRegisterId(activeRes.data.id ?? null);
    } else if (activeRes.data?.status === "PENDING_APPROVAL") {
      setPendingApproval(true);
      setPendingRegisterId(activeRes.data.id ?? null);
    }
  }, []);

  const loadForBranch = React.useCallback(async (branchId: string | null) => {
    setChecking(true);
    setPendingApproval(false);
    setPendingRegisterId(null);
    setExistingOpen(false);
    setActiveRegisterId(null);
    setSuggested(null);
    try {
      if (!branchId) {
        setCounters([]);
        setCounterId("");
        setCounterCash({});
        return;
      }
      const [countersRes, cashRes] = await Promise.all([
        api.get<CounterRow[]>("/cash/counters").catch(() => ({ data: [] as CounterRow[] })),
        api.get<CounterCash[]>("/cash/counters/cash").catch(() => ({ data: [] as CounterCash[] })),
      ]);
      const list = Array.isArray(countersRes.data) ? countersRes.data : [];
      setCounters(list);
      const cashRows = Array.isArray(cashRes.data) ? cashRes.data : [];
      setCounterCash(Object.fromEntries(cashRows.map((c) => [c.counterId, c])));

      let selected = readPosCounterId();
      if (!selected || !list.some((c) => c.id === selected)) {
        selected = list.length === 1 ? list[0].id : "";
      }
      setCounterId(selected);
      if (selected) writePosCounterId(selected);
      else clearPosCounterId();

      await checkWallet(selected);
    } catch {
      /* show open form */
    } finally {
      setChecking(false);
    }
  }, [checkWallet]);

  React.useEffect(() => {
    if (!branchReady) {
      setChecking(true);
      return;
    }
    void loadForBranch(activeBranchId);
  }, [branchReady, activeBranchId, loadForBranch]);

  const handleBranchChange = (branchId: string) => {
    const b = branches.find((x) => x.id === branchId);
    if (!b || b.id === activeBranchId) return;
    setBranch(b.id, b.name);
    setCounterId("");
    setExistingOpen(false);
    setOpeningCash("");
    // loadForBranch runs via activeBranchId effect after setBranch clears counter
  };

  const handleCounterChange = (next: string) => {
    setCounterId(next);
    if (next) writePosCounterId(next);
    else clearPosCounterId();
    setSwitching(true);
    void checkWallet(next)
      .catch(() => { /* show open form */ })
      .finally(() => setSwitching(false));
  };

  const handleContinueExisting = () => {
    if (counterId) writePosCounterId(counterId);
    onShiftReady();
  };

  const handleStart = async () => {
    if (!activeBranchId) {
      toast.error("Select a branch");
      return;
    }
    if (existingOpen) {
      handleContinueExisting();
      return;
    }
    if (sharing) {
      // Cashier switch: sell from the same drawer; the other cashier's shift stays open (no handover, no close).
      setSubmitting(true);
      try {
        if (counterId) writePosCounterId(counterId);
        await api.post("/cash/open", { openingCash: 0, counterId, joinCounter: true });
        toast.success(`Signed in on ${selectedCounter?.name ?? "this counter"}`);
        onShiftReady();
      } catch (e: unknown) {
        toast.error((e as Error).message || "Could not start on this counter");
      } finally {
        setSubmitting(false);
      }
      return;
    }
    if (handover?.required) {
      if (handover.pendingApproval) {
        toast.error("The previous shift on this counter is waiting for variance approval");
        return;
      }
      // Blind count: the incoming cashier must count; the server compares and asks for a reason / manager.
      const handoverBlind = handover.expectedCash === null;
      const mustCount = countIt || handoverBlind;
      const counted = mustCount ? parseFloat(countedCash) : undefined;
      if (mustCount && (counted === undefined || !Number.isFinite(counted) || counted < 0)) {
        toast.error(handoverBlind ? "Count the drawer and enter the amount" : "Enter the cash you counted, or untick \"I counted the drawer\"");
        return;
      }
      const hasDifference = !handoverBlind && countIt && Math.abs((counted ?? 0) - (handover.expectedCash ?? 0)) > 0.004;
      if (hasDifference && !handoverReason.trim()) {
        toast.error("Enter a reason for the cash handover difference");
        return;
      }
      setSubmitting(true);
      try {
        if (counterId) writePosCounterId(counterId);
        // A counted difference above the limit needs a manager's own PIN (never the terminal login).
        const res = await withManagerApproval("Approve cash handover difference", (headers) =>
          api.post<{ handover?: { countedCash: number; variance: number | null } }>("/cash/open", {
            // Ignored by the API on a handover (it uses the drawer balance or the count).
            openingCash: handover.expectedCash ?? counted ?? 0,
            counterId,
            ...(mustCount ? { countedCash: counted } : {}),
            ...(handoverReason.trim() ? { reason: handoverReason.trim() } : {}),
          }, headers ? { headers } : undefined));
        const h = res.data?.handover;
        const diff = h && typeof h.variance === "number" && Math.abs(h.variance) > 0.004 ? ` (difference LKR ${formatNumber(h.variance)})` : "";
        toast.success(`Counter taken over with LKR ${formatNumber(h?.countedCash ?? handover.expectedCash ?? counted ?? 0)}${diff}`);
        onShiftReady();
      } catch (e: unknown) {
        toast.error(e instanceof ManagerApprovalCancelled ? "Handover not approved — nothing was changed" : (e as Error).message || "Handover failed");
      } finally {
        setSubmitting(false);
      }
      return;
    }
    // Same rules as the API: number, not negative, max 2 decimals, not above the shop / branch maximum.
    const problem = openingFloatProblem(openingCash, maxFloat);
    if (problem) {
      toast.error(problem);
      return;
    }
    const amount = Number(openingCash.trim());
    setSubmitting(true);
    try {
      if (counterId) writePosCounterId(counterId);
      await api.post("/cash/open", { openingCash: amount, counterId: counterId || undefined });
      toast.success("Shift started");
      onShiftReady();
    } catch (e: unknown) {
      toast.error((e as Error).message || "Failed to start shift");
    } finally {
      setSubmitting(false);
    }
  };

  const handleApprovePending = async () => {
    if (!pendingRegisterId) {
      toast.error("Pending shift not found — open Cash Management to approve");
      return;
    }
    setApproving(true);
    try {
      await api.put(`/cash/${pendingRegisterId}/approve`);
      toast.success("Variance approved — you can start a new shift");
      setPendingApproval(false);
      setPendingRegisterId(null);
      setExistingOpen(false);
    } catch (e: unknown) {
      toast.error((e as Error).message || "Approval failed");
    } finally {
      setApproving(false);
    }
  };

  const cashierName = cashierNameProp || user?.name || "Cashier";
  const today = new Date().toLocaleDateString("en-LK", { day: "2-digit", month: "2-digit", year: "numeric" });
  const FLOAT_PRESETS = [5000, 10000, 15000, 20000];
  const selectedCounter = counters.find((c) => c.id === counterId);
  const selectedCash = counterId ? counterCash[counterId] : undefined;
  const branchLabel = activeBranchName ?? branches.find((b) => b.id === activeBranchId)?.name ?? "Branch";

  if (!branchReady || checking) {
    return (
      <div role="dialog" aria-modal="true" aria-label="Start cash shift" className="fixed inset-0 z-[200] flex items-center justify-center" style={{ background: "var(--pos-overlay)" }}>
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-10 w-10 animate-spin" style={{ color: "#ffffff" }} data-pos-on-accent="" />
          <p className="text-sm text-white/70">Loading branch & counters…</p>
        </div>
      </div>
    );
  }

  if (pendingApproval) {
    return (
      <div role="dialog" aria-modal="true" aria-label="Start cash shift" className="fixed inset-0 z-[200] flex items-center justify-center p-4" style={{ background: "var(--pos-overlay)" }}>
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden"
          style={{ background: "var(--pos-panel)", borderColor: "var(--pos-border)" }}
        >
          <div className="p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="h-12 w-12 rounded-xl flex items-center justify-center" style={{ background: "var(--pos-warn-bg)" }}>
                <AlertTriangle className="h-6 w-6" style={{ color: "var(--pos-warn-soft)" }} />
              </div>
              <div>
                <h2 className="text-white font-bold text-lg">Variance pending approval</h2>
                <p className="text-xs" style={{ color: "var(--pos-muted)" }}>Manager must approve before a new shift</p>
              </div>
            </div>
            {canApprove ? (
              <Button
                onClick={() => void handleApprovePending()}
                disabled={approving}
                className="w-full h-11 gap-2 font-bold"
                style={{ background: "var(--pos-success-grad)" }}
              >
                {approving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                Approve variance
              </Button>
            ) : (
              <p className="text-sm" style={{ color: "var(--pos-warn-soft)" }}>Ask a manager to approve in Cash Management.</p>
            )}
            {onClose && (
              <Button type="button" variant="outline" className="w-full" onClick={onClose}>
                Close
              </Button>
            )}
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Start cash shift" className="fixed inset-0 z-[200] flex items-center justify-center p-4" style={{ background: "var(--pos-overlay)" }}>
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden"
        style={{ background: "var(--pos-panel)", borderColor: "var(--pos-border)" }}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b" style={{ borderColor: "var(--pos-border)" }}>
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl flex items-center justify-center" style={{ background: "rgba(16,185,129,0.15)" }}>
              <Banknote className="h-5 w-5" style={{ color: "var(--pos-success-soft)" }} />
            </div>
            <div>
              <h2 className="text-white font-bold text-lg">
                {existingOpen ? "Continue cash wallet" : "Start cash wallet"}
              </h2>
              <p className="text-xs" style={{ color: "var(--pos-muted)" }}>
                Cash goes to your wallet on the counter you sell from
              </p>
            </div>
          </div>
          {onClose && (
            <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/10" aria-label="Close">
              <X className="h-4 w-4" style={{ color: "var(--pos-muted)" }} />
            </button>
          )}
        </div>
        <div className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <p className="text-white/50 text-xs">Cashier</p>
              <p className="text-white font-semibold truncate">{cashierName}</p>
            </div>
            <div>
              <p className="text-white/50 text-xs">Date</p>
              <p className="text-white font-semibold">{today}</p>
            </div>
          </div>

          <div className="space-y-2">
            <Label className="text-white/70 flex items-center gap-1.5">
              <Building2 className="h-3.5 w-3.5" /> Branch
            </Label>
            {branches.length <= 1 ? (
              <div
                className="w-full h-11 px-3 rounded-xl text-sm text-white flex items-center"
                style={{ background: "var(--pos-input)", border: "1px solid var(--pos-border)" }}
              >
                {branchLabel}
              </div>
            ) : (
              <select
                value={activeBranchId ?? ""}
                onChange={(e) => handleBranchChange(e.target.value)}
                className="w-full h-11 px-3 rounded-xl text-sm text-white outline-none"
                style={{ background: "var(--pos-input)", border: "1px solid var(--pos-border)" }}
              >
                <option value="">Select branch…</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="space-y-2">
            <Label className="text-white/70 flex items-center gap-1.5">
              <Monitor className="h-3.5 w-3.5" /> Counter <span className="font-normal text-white/40">(optional)</span>
            </Label>
            <select
              value={counterId}
              disabled={!activeBranchId || counters.length === 0}
              onChange={(e) => handleCounterChange(e.target.value)}
              className="w-full h-11 px-3 rounded-xl text-sm text-white outline-none disabled:opacity-50"
              style={{ background: "var(--pos-input)", border: "1px solid var(--pos-border)" }}
            >
              <option value="">
                {!activeBranchId
                  ? "Select branch first…"
                  : counters.length === 0
                    ? "No counters for this branch"
                    : "No counter"}
              </option>
              {counters.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.code}){counterCash[c.id]?.total != null ? ` · LKR ${formatNumber(counterCash[c.id]!.total!)}` : ""}
                </option>
              ))}
            </select>
            {selectedCounter && (
              <div
                className="rounded-xl px-3 py-2.5 space-y-1.5"
                style={{ background: "var(--pos-card)", border: "1px solid var(--pos-border)" }}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs" style={{ color: "var(--pos-muted)" }}>
                    Cash in {selectedCounter.name}
                  </p>
                  <p className="text-base font-bold tabular-nums text-white">
                    {selectedCash && selectedCash.total === null ? "Hidden (blind count)" : `LKR ${formatNumber(selectedCash?.total ?? 0)}`}
                  </p>
                </div>
                {selectedCash && selectedCash.wallets.length > 0 ? (
                  <div className="space-y-1 border-t pt-1.5" style={{ borderColor: "var(--pos-border)" }}>
                    {selectedCash.wallets.map((w) => (
                      <div key={w.registerId} className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="truncate text-white/80">
                          {w.cashierName}
                          {w.registerId === activeRegisterId ? " (you)" : ""}
                          {w.status !== "OPEN" ? " · closed, not cleared" : ""}
                        </span>
                        {w.amount !== null && <span className="tabular-nums text-white/80">LKR {formatNumber(w.amount)}</span>}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px]" style={{ color: "var(--pos-muted)" }}>No cash held at this counter</p>
                )}
                <p className="text-[11px]" style={{ color: "var(--pos-muted)" }}>
                  Sales on this terminal will use {selectedCounter.name}
                  {branchLabel ? ` · ${branchLabel}` : ""}
                </p>
              </div>
            )}
            {counters.length === 0 && activeBranchId && (
              <p className="text-[11px]" style={{ color: "var(--pos-muted)" }}>
                Add counters in Cash → Counters for this branch.
              </p>
            )}
          </div>

          {existingOpen ? (
            <div
              className="rounded-xl px-3 py-2.5 text-xs space-y-1"
              style={{ background: "rgba(16,185,129,0.12)", border: "1px solid rgba(16,185,129,0.35)" }}
            >
              <p className="font-semibold text-emerald-300">
                Your cash wallet{selectedCounter ? ` on ${selectedCounter.name}` : ""} is open
              </p>
              <p style={{ color: "var(--pos-muted)" }}>Continue selling — cash stays in this wallet until an admin clears it at day end.</p>
            </div>
          ) : sharing && handover ? (
            <div
              className="rounded-xl px-3 py-3 space-y-2"
              style={{ background: "rgba(16,185,129,0.10)", border: "1px solid rgba(16,185,129,0.35)" }}
            >
              <p className="text-sm font-semibold text-white">Continue on {selectedCounter?.name ?? "this counter"}</p>
              <p className="text-xs" style={{ color: "var(--pos-muted)" }}>
                {handover.wallets.filter((w) => w.status === "OPEN").map((w) => w.cashierName).join(", ")} also on this drawer.
                Your bills are recorded under your name. No shift is closed; the drawer is counted at the counter close / day end.
              </p>
              <button
                type="button"
                onClick={() => setTakeOver(true)}
                className="text-[11px] underline"
                style={{ color: "var(--pos-muted)" }}
              >
                Take over the drawer instead (closes the other cashier&apos;s shift)
              </button>
            </div>
          ) : handover?.required ? (
            <div
              className="rounded-xl px-3 py-3 space-y-2"
              style={{ background: "rgba(59,130,246,0.10)", border: "1px solid rgba(59,130,246,0.35)" }}
            >
              <p className="text-sm font-semibold text-white">
                Take over {selectedCounter?.name ?? "this counter"}
              </p>
              <div className="space-y-1">
                {handover.wallets.map((w) => (
                  <div key={w.registerId} className="flex items-center justify-between gap-2 text-[11px] text-white/80">
                    <span className="truncate">{w.cashierName}{w.status !== "OPEN" ? " · closed, not cleared" : ""}</span>
                    {w.amount !== null && <span className="tabular-nums">LKR {formatNumber(w.amount)}</span>}
                  </div>
                ))}
              </div>
              {handover.expectedCash === null ? (
                <p className="text-xs border-t pt-2 text-white/80" style={{ borderColor: "var(--pos-border)" }}>
                  Blind count: count the drawer and enter the amount. The system compares it with the balance after you submit.
                </p>
              ) : (
              <div className="flex items-center justify-between border-t pt-2" style={{ borderColor: "var(--pos-border)" }}>
                <span className="text-xs" style={{ color: "var(--pos-muted)" }}>Drawer balance you take over</span>
                <span className="text-lg font-bold tabular-nums text-white">LKR {formatNumber(handover.expectedCash)}</span>
              </div>
              )}
              <p className="text-[11px]" style={{ color: "var(--pos-muted)" }}>
                The balance carries over to your shift and is not reset to zero. The previous shift is closed and handed to main cash.
              </p>
              {handover.pendingApproval ? (
                <p className="text-xs" style={{ color: "var(--pos-warn-soft)" }}>
                  The previous shift on this counter is waiting for variance approval. A manager must approve it in Cash Management first.
                </p>
              ) : (
                <>
                  {handover.expectedCash !== null && (
                  <label className="flex items-center gap-2 text-xs text-white/80">
                    <input
                      type="checkbox"
                      checked={countIt}
                      onChange={(e) => { setCountIt(e.target.checked); if (!e.target.checked) setCountedCash(""); }}
                    />
                    I counted the drawer
                  </label>
                  )}
                  {(countIt || handover.expectedCash === null) && (
                    <div className="space-y-1">
                      <Label htmlFor="handover-counted" className="text-white/70 text-xs">Counted cash (LKR)</Label>
                      <Input
                        id="handover-counted"
                        type="text"
                        inputMode="decimal"
                        autoFocus
                        value={countedCash}
                        onChange={(e) => setCountedCash(e.target.value.replace(/[^\d.]/g, ""))}
                        placeholder={handover.expectedCash === null ? "Counted amount" : formatNumber(handover.expectedCash)}
                        className="h-11 text-lg font-bold bg-[var(--pos-input)] border-[var(--pos-border)]"
                      />
                      {handover.expectedCash !== null && countedCash !== "" && Number.isFinite(parseFloat(countedCash)) && (
                        <p
                          className="text-[11px]"
                          style={{
                            color: Math.abs(parseFloat(countedCash) - handover.expectedCash) > 0.004
                              ? "var(--pos-warn-soft)"
                              : "var(--pos-success-soft)",
                          }}
                        >
                          Difference: LKR {formatNumber(parseFloat(countedCash) - handover.expectedCash)}
                          {Math.abs(parseFloat(countedCash) - handover.expectedCash) > (handover.approvalThreshold ?? 500)
                            ? " (a manager must authorise this)"
                            : ""}
                        </p>
                      )}
                      {(handover.expectedCash === null || Math.abs((parseFloat(countedCash) || 0) - handover.expectedCash) > 0.004) && (
                        <div className="space-y-1">
                          <Label htmlFor="handover-reason" className="text-white/70 text-xs">
                            {handover.expectedCash === null ? "Note (needed if your count differs)" : "Reason for difference"}
                          </Label>
                          <Input
                            id="handover-reason"
                            value={handoverReason}
                            onChange={(e) => setHandoverReason(e.target.value)}
                            placeholder="Explain the cash difference"
                            maxLength={200}
                            className="h-10 bg-[var(--pos-input)] border-[var(--pos-border)]"
                          />
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          ) : (
            <>
              {suggested != null && (
                <p className="text-[11px]" style={{ color: "var(--pos-success-soft)" }}>
                  Auto-filled from your last close{selectedCounter ? ` · ${selectedCounter.name}` : ""}: LKR {formatNumber(suggested)}
                </p>
              )}
              <div className="space-y-2">
                <Label className="text-white/70">Opening amount (LKR)</Label>
                <Input
                  type="text"
                  inputMode="decimal"
                  autoFocus
                  placeholder="10,000.00"
                  value={openingCash}
                  onChange={(e) => {
                    const v = e.target.value.replace(/[^\d.]/g, "");
                    const parts = v.split(".");
                    const cleaned = parts.length > 2 ? `${parts[0]}.${parts.slice(1).join("")}` : v;
                    setOpeningCash(cleaned);
                  }}
                  onFocus={(e) => e.target.select()}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handleStart();
                    }
                    if (e.key === "Escape" && onClose) {
                      e.preventDefault();
                      onClose();
                    }
                  }}
                  className="h-12 text-lg font-bold bg-[var(--pos-input)] border-[var(--pos-border)]"
                />
                <div className="flex flex-wrap gap-2">
                  {FLOAT_PRESETS.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setOpeningCash(String(p))}
                      className="px-2.5 py-1 text-[11px] rounded-lg border font-medium transition-all"
                      style={{
                        background: openingCash === String(p) ? "var(--pos-success)" : "var(--pos-card)",
                        borderColor: openingCash === String(p) ? "var(--pos-success)" : "var(--pos-border)",
                        color: openingCash === String(p) ? "#fff" : "var(--pos-muted)",
                      }}
                    >
                      {formatNumber(p)}
                    </button>
                  ))}
                </div>
              </div>
              <p className="text-xs text-white/40">Count your drawer float before starting sales. Cash sales auto-track in drawer.</p>
              {maxFloat != null && (
                <p className="text-[11px] text-white/40" data-testid="max-opening-float">Maximum opening float: LKR {formatNumber(maxFloat)}</p>
              )}
            </>
          )}

          <Button
            onClick={() => void handleStart()}
            disabled={submitting || switching || !activeBranchId}
            data-pos-accent=""
            className="pos-cta w-full h-11 gap-2 font-bold"
            style={{ background: "var(--pos-success-grad)", color: "#ffffff" }}
          >
            {submitting || switching ? <Loader2 className="h-4 w-4 animate-spin" /> : <PlayCircle className="h-4 w-4" />}
            {existingOpen || sharing ? "Continue" : handover?.required ? "Take over counter" : "Start"}
          </Button>
        </div>
      </motion.div>
    </div>
  );
}
