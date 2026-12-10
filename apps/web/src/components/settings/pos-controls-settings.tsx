"use client";

import * as React from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ERP_TOGGLE_ROW_CLASS } from "@/lib/design-tokens";
import { notifyPosTenantSettingsUpdated } from "@/lib/use-pos-tenant-settings";

type DiscountPolicy = { enabled: boolean; cashierMaxPercent: number; managerMaxPercent: number; reasonRequired: boolean };
type ControlsResponse = { autoLockMinutes?: number; blindCashCount?: boolean; discountPolicy?: DiscountPolicy };

const DEFAULT_POLICY: DiscountPolicy = { enabled: false, cashierMaxPercent: 10, managerMaxPercent: 100, reasonRequired: false };

/**
 * Till controls (Settings → POS): idle auto-lock, blind cash count and manual discount limits.
 * Saved through PUT /tenants/pos-settings; the POS reloads them on save.
 */
export function PosControlsSettings() {
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [autoLock, setAutoLock] = React.useState("10");
  const [blind, setBlind] = React.useState(true);
  const [policy, setPolicy] = React.useState<DiscountPolicy>(DEFAULT_POLICY);

  const apply = (d: ControlsResponse | undefined) => {
    if (!d) return;
    if (typeof d.autoLockMinutes === "number") setAutoLock(String(d.autoLockMinutes));
    if (typeof d.blindCashCount === "boolean") setBlind(d.blindCashCount);
    if (d.discountPolicy) setPolicy({ ...DEFAULT_POLICY, ...d.discountPolicy });
  };

  React.useEffect(() => {
    api.get<ControlsResponse>("/tenants/pos-settings")
      .then((r) => apply(r.data))
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, []);

  const save = async () => {
    const minutes = Number(autoLock);
    if (!Number.isInteger(minutes) || minutes < 0 || minutes > 120) {
      toast.error("Auto-lock must be a whole number of minutes from 0 to 120");
      return;
    }
    for (const [label, v] of [["Cashier limit", policy.cashierMaxPercent], ["Manager limit", policy.managerMaxPercent]] as const) {
      if (!Number.isFinite(v) || v < 0 || v > 100) {
        toast.error(`${label} must be between 0 and 100%`);
        return;
      }
    }
    setSaving(true);
    try {
      const r = await api.put<ControlsResponse>("/tenants/pos-settings", {
        autoLockMinutes: minutes,
        blindCashCount: blind,
        discountPolicy: policy,
      });
      apply(r.data);
      try { localStorage.removeItem("pos_tenant_settings_cache"); } catch { /* noop */ }
      notifyPosTenantSettingsUpdated();
      toast.success("Till controls saved");
    } catch (e: unknown) {
      toast.error((e as Error).message || "Failed to save — admin permission required");
    } finally {
      setSaving(false);
    }
  };

  const disabled = loading || saving;
  const pct = (v: string) => (v.trim() === "" ? NaN : Number(v));

  return (
    <div className="space-y-3 rounded-xl border border-border/60 p-4">
      <div>
        <p className="text-sm font-medium">Till controls</p>
        <p className="text-xs text-muted-foreground">Cashier switching, cash counting and discount limits at the POS.</p>
      </div>

      <div className="space-y-1 max-w-xs">
        <Label htmlFor="auto-lock-minutes" className="text-xs">Lock the till after inactivity (minutes, 0 = never)</Label>
        <Input id="auto-lock-minutes" type="number" min={0} max={120} value={autoLock} disabled={disabled} onChange={(e) => setAutoLock(e.target.value)} />
        <p className="text-[11px] text-muted-foreground">Only for tills where cashiers sign in with a PIN, and only when the cart is empty.</p>
      </div>

      <div className={ERP_TOGGLE_ROW_CLASS}>
        <div className="min-w-0">
          <p className="text-sm font-medium">Blind cash count</p>
          <p className="text-xs text-muted-foreground mt-0.5">
            Cashiers count the drawer without seeing the expected amount. Managers and admins still see every figure; differences go to a manager.
          </p>
        </div>
        <Switch checked={blind} disabled={disabled} onCheckedChange={setBlind} />
      </div>

      <div className={ERP_TOGGLE_ROW_CLASS}>
        <div className="min-w-0">
          <p className="text-sm font-medium">Limit manual discounts</p>
          <p className="text-xs text-muted-foreground mt-0.5">
            Line and bill discounts above the limit are refused; a manager can sign in with their PIN to give more. Coupons, promotions,
            customer tiers and loyalty are not counted. Admins have no limit.
          </p>
        </div>
        <Switch checked={policy.enabled} disabled={disabled} onCheckedChange={(v) => setPolicy((p) => ({ ...p, enabled: v }))} />
      </div>

      {policy.enabled && (
        <div className="grid grid-cols-2 gap-3 max-w-md">
          <div className="space-y-1">
            <Label htmlFor="disc-cashier" className="text-xs">Cashier limit (% of bill)</Label>
            <Input id="disc-cashier" type="number" min={0} max={100} value={String(policy.cashierMaxPercent)} disabled={disabled}
              onChange={(e) => setPolicy((p) => ({ ...p, cashierMaxPercent: pct(e.target.value) }))} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="disc-manager" className="text-xs">Branch manager limit (%)</Label>
            <Input id="disc-manager" type="number" min={0} max={100} value={String(policy.managerMaxPercent)} disabled={disabled}
              onChange={(e) => setPolicy((p) => ({ ...p, managerMaxPercent: pct(e.target.value) }))} />
          </div>
          <div className={`col-span-2 ${ERP_TOGGLE_ROW_CLASS}`}>
            <p className="text-sm">Require a reason for every manual discount</p>
            <Switch checked={policy.reasonRequired} disabled={disabled} onCheckedChange={(v) => setPolicy((p) => ({ ...p, reasonRequired: v }))} />
          </div>
        </div>
      )}

      <Button size="sm" disabled={disabled} onClick={() => void save()}>Save</Button>
    </div>
  );
}
