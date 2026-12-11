import { RoleType } from '@prisma/client';

/** Roles that may view all cashiers' POS sales / held bills in the shop. */
const ALL_SALES_ROLES: string[] = [
  RoleType.SUPER_ADMIN,
  RoleType.TENANT_ADMIN,
  RoleType.BRANCH_MANAGER,
  RoleType.ACCOUNTANT,
  RoleType.INVENTORY_MANAGER,
];

/** Cashiers (and similar) only see their own POS bills. */
export function canViewAllPosSales(roles: string[] = []): boolean {
  return roles.some((r) => ALL_SALES_ROLES.includes(r));
}

/**
 * Whose roles decide the POS sales scope: the person at the till. With a PIN-unlocked cashier that is the
 * unlocked user, not the terminal login — an admin unlocking a cashier's till sees the whole shop's bills,
 * a cashier unlocking a manager's till sees only their own.
 */
export function posScopeRoles(
  terminalUserId: string,
  terminalRoles: string[] | undefined,
  actingUserId: string,
  actingRoles: string[] | undefined,
): string[] {
  return actingUserId === terminalUserId ? terminalRoles ?? [] : actingRoles ?? [];
}

/**
 * Cashiers whose bills a cashier sees at a counter: everyone who had a cash wallet on that counter during the
 * shop day (cashiers swapping on one till with F12), plus the cashier at the till. Without a counter: only their own.
 */
export function counterSalesCashierIds(actingCashierId: string, counterWalletCashierIds: (string | null | undefined)[]): string[] {
  const ids = new Set<string>([actingCashierId]);
  for (const id of counterWalletCashierIds) if (id) ids.add(id);
  return [...ids];
}
