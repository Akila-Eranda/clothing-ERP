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
