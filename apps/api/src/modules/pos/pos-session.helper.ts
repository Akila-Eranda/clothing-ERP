/**
 * POS operator session (cashier switch) — pure rules, no Nest DI.
 *
 * Standard till behaviour: each sale belongs to the person signed in at the till; switching hands the till
 * over only after the current bill is finished or parked under its owner; an idle till locks itself; every
 * sign-in and sign-out is recorded.
 */

export const AUTO_LOCK_DEFAULT_MINUTES = 10;
export const AUTO_LOCK_MAX_MINUTES = 120;

/** Shop setting pos.autoLockMinutes: minutes of inactivity before the till locks (0 = never). */
export function resolveAutoLockMinutes(tenantSettings: unknown): number {
  const raw = (tenantSettings as { pos?: { autoLockMinutes?: unknown } } | null)?.pos?.autoLockMinutes;
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() ? Number(raw) : NaN;
  if (!Number.isFinite(n) || n < 0) return AUTO_LOCK_DEFAULT_MINUTES;
  return Math.min(AUTO_LOCK_MAX_MINUTES, Math.floor(n));
}

export const POS_SIGN_OUT_REASONS = ['switch', 'idle', 'close'] as const;
export type PosSignOutReason = (typeof POS_SIGN_OUT_REASONS)[number];

export function normalizeSignOutReason(reason: unknown): PosSignOutReason {
  return (POS_SIGN_OUT_REASONS as readonly string[]).includes(reason as string) ? (reason as PosSignOutReason) : 'switch';
}

/** Audit row for a till sign-in / sign-out (who was at which terminal, when). */
export function posSessionAudit(input: {
  tenantId: string;
  cashierId: string;
  action: 'POS_SIGN_IN' | 'POS_SIGN_OUT';
  branchId?: string | null;
  terminalUserId?: string | null;
  counterId?: string | null;
  reason?: PosSignOutReason;
}) {
  return {
    tenantId: input.tenantId,
    userId: input.cashierId,
    action: input.action,
    resource: 'pos_session',
    resourceId: input.cashierId,
    newData: {
      branchId: input.branchId ?? null,
      terminalUserId: input.terminalUserId ?? null,
      counterId: input.counterId ?? null,
      ...(input.reason ? { reason: input.reason } : {}),
    },
  };
}

export const NO_SALE_REASON_MIN = 3;
export const NO_SALE_REASON_MAX = 200;

/** A no-sale (drawer opened without a sale) must say why: trimmed, single-spaced, 3–200 characters. */
export function normalizeNoSaleReason(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const reason = raw.replace(/\s+/g, ' ').trim();
  if (reason.length < NO_SALE_REASON_MIN || reason.length > NO_SALE_REASON_MAX) return null;
  return reason;
}
