/**
 * POS manual discount policy (pure, no Nest DI). See docs/pos/DISCOUNT_FLOW_PLAN.md.
 *
 * Shop setting `settings.pos.discountPolicy`:
 *   enabled            false → no limit (the owner's current decision; default)
 *   cashierMaxPercent  10    → highest manual discount a cashier may give, as % of the gross bill
 *   managerMaxPercent  100   → same for a Branch Manager; Tenant / Super Admin have no limit
 *   reasonRequired     false → when true, every manual discount needs a reason
 *
 * Manual discount = line discounts + bill discount. Coupons, promotions, customer tier and loyalty are
 * rule-based and never count against the limit.
 */

export type DiscountPolicy = {
  enabled: boolean;
  cashierMaxPercent: number;
  managerMaxPercent: number;
  reasonRequired: boolean;
};

export const DEFAULT_DISCOUNT_POLICY: DiscountPolicy = {
  enabled: false,
  cashierMaxPercent: 10,
  managerMaxPercent: 100,
  reasonRequired: false,
};

export const DISCOUNT_REASON_MAX = 200;

const UNLIMITED_ROLES = new Set(['SUPER_ADMIN', 'TENANT_ADMIN']);

function percent(value: unknown, fallback: number): number {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN;
  return Number.isFinite(n) && n >= 0 && n <= 100 ? n : fallback;
}

/** Reads the shop's policy; anything missing or invalid takes the default (never throws). */
export function resolveDiscountPolicy(tenantSettings: unknown): DiscountPolicy {
  const pos = (tenantSettings as { pos?: { discountPolicy?: Record<string, unknown> } } | null)?.pos;
  const raw = pos?.discountPolicy;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ...DEFAULT_DISCOUNT_POLICY };
  return {
    enabled: raw.enabled === true,
    cashierMaxPercent: percent(raw.cashierMaxPercent, DEFAULT_DISCOUNT_POLICY.cashierMaxPercent),
    managerMaxPercent: percent(raw.managerMaxPercent, DEFAULT_DISCOUNT_POLICY.managerMaxPercent),
    reasonRequired: raw.reasonRequired === true,
  };
}

/** Highest manual discount % for these roles (the best role counts). */
export function maxManualDiscountPercent(roles: readonly string[], policy: DiscountPolicy): number {
  if (roles.some((r) => UNLIMITED_ROLES.has(r))) return 100;
  if (roles.includes('BRANCH_MANAGER')) return Math.max(policy.managerMaxPercent, policy.cashierMaxPercent);
  return policy.cashierMaxPercent;
}

export type ManualDiscountInput = {
  /** Merchandise value before any discount: Σ unit price × qty. */
  grossAmount: number;
  lineDiscountTotal: number;
  billDiscount: number;
  roles: readonly string[];
  reason?: string | null;
};

/** Error message when the manual discount breaks the policy, else null. */
export function manualDiscountRejection(input: ManualDiscountInput, policy: DiscountPolicy): string | null {
  const manual = Math.max(0, input.lineDiscountTotal) + Math.max(0, input.billDiscount);
  if (!(manual > 0.005)) return null;
  if (!policy.enabled) return null;
  if (policy.reasonRequired && !(input.reason ?? '').trim()) {
    return 'Enter a reason for the discount.';
  }
  const max = maxManualDiscountPercent(input.roles, policy);
  if (max >= 100) return null;
  const gross = Math.max(0, input.grossAmount);
  const pct = gross > 0 ? (manual / gross) * 100 : 100;
  if (pct > max + 0.005) {
    return `Discount ${pct.toFixed(1)}% is above your limit of ${max}%. Ask a manager to unlock the POS with their PIN and apply it.`;
  }
  return null;
}
