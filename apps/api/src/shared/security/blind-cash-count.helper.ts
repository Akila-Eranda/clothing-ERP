/**
 * Blind cash count (pure, no Nest DI).
 *
 * Standard retail control: the cashier counts the drawer without seeing what the system expects, so the
 * count cannot be made to match. The server still computes the variance on close and sends anything above
 * the approval threshold to a manager (unchanged). Managers, admins and accountants see every figure.
 *
 * Shop setting `settings.pos.blindCashCount` (default ON). When on, drawer figures in cash / shift
 * responses are replaced by null for everyone else, and the response is marked `blindCount: true`.
 * Sales totals stay visible: the cashier rang them up.
 */

/** Drawer figures hidden from the cashier: expected amounts, the parts that add up to them, and variances. */
export const BLIND_DRAWER_KEYS: ReadonlySet<string> = new Set([
  'expected',
  'expectedCash',
  'expectedTotal',
  'expectedClosingCash',
  'expectedInDrawer',
  'cashInDrawer',
  'cashSales',
  'cashSalesNet',
  'cashExpenses',
  'cashRefunds',
  'variance',
  'totalVariance',
  'lastVariance',
  'countedVariance',
  'difference',
  'amountToClear',
]);

const EXEMPT_ROLES = new Set(['SUPER_ADMIN', 'TENANT_ADMIN', 'BRANCH_MANAGER', 'ACCOUNTANT']);

export function resolveBlindCashCount(tenantSettings: unknown): boolean {
  const pos = (tenantSettings as { pos?: { blindCashCount?: unknown } } | null)?.pos;
  return pos?.blindCashCount !== false;
}

export function isBlindCountExempt(roles: readonly string[]): boolean {
  return roles.some((r) => EXEMPT_ROLES.has(String(r).toUpperCase()));
}

const MAX_DEPTH = 12;

/** Plain JSON object (not a Date, Buffer, file stream or class instance). */
export function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/** Copy of `value` with every drawer figure set to null (arrays and nested objects included). */
export function redactDrawerFigures<T>(value: T, depth = 0, extraKeys: readonly string[] = []): T {
  if (depth > MAX_DEPTH || value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((v) => redactDrawerFigures(v, depth + 1, extraKeys)) as unknown as T;
  if (!isPlainObject(value)) return value;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    const hidden = BLIND_DRAWER_KEYS.has(k) || extraKeys.includes(k);
    out[k] = hidden && (typeof v === 'number' || v === null) ? null : redactDrawerFigures(v, depth + 1, extraKeys);
  }
  return out as T;
}

/**
 * Route-specific fields that are drawer figures there but ordinary amounts elsewhere:
 * handover-preview lists each previous wallet's drawer balance as `amount`; counters/cash adds the counter `total`.
 */
export function routeDrawerKeys(url: string | undefined): string[] {
  const path = (url ?? '').split('?')[0];
  if (path.endsWith('/handover-preview')) return ['amount'];
  // Cash per counter (shift gate): the counter total and each wallet's drawer balance.
  if (path.endsWith('/counters/cash')) return ['total', 'amount'];
  return [];
}

/** Redacts and marks a response body for a blind count. Non-object bodies are returned unchanged. */
export function blindResponse<T>(body: T, extraKeys: readonly string[] = []): T {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    return Array.isArray(body) ? redactDrawerFigures(body, 0, extraKeys) : body;
  }
  return { ...(redactDrawerFigures(body, 0, extraKeys) as object), blindCount: true } as T;
}

/**
 * A day-end report that still covers an OPEN shift lists collections and cash movements, from which a
 * cashier could add up the expected drawer. During a blind count it is only given after the shift is closed.
 */
export function isOpenShiftDayEndReport(url: string | undefined, body: unknown): boolean {
  const path = (url ?? '').split('?')[0];
  if (!path.includes('day-end-report')) return false;
  if (!isPlainObject(body)) return false;
  const shifts = (body as { shifts?: unknown }).shifts;
  return Array.isArray(shifts) && shifts.some((sh) => isPlainObject(sh) && sh.status === 'OPEN');
}
