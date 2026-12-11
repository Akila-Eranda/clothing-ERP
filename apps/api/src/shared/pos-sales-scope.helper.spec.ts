import { canViewAllPosSales, posScopeRoles } from './pos-sales-scope.helper';

describe('posScopeRoles (who is at the till decides)', () => {
  it('uses the terminal login when no other cashier is unlocked', () => {
    expect(posScopeRoles('u1', ['CASHIER'], 'u1', ['TENANT_ADMIN'])).toEqual(['CASHIER']);
  });
  it('uses the PIN-unlocked user when one is at the till', () => {
    expect(canViewAllPosSales(posScopeRoles('cashier', ['CASHIER'], 'admin', ['TENANT_ADMIN']))).toBe(true);
    expect(canViewAllPosSales(posScopeRoles('manager', ['BRANCH_MANAGER'], 'cashier', ['CASHIER']))).toBe(false);
  });
  it('treats missing roles as none', () => {
    expect(posScopeRoles('a', undefined, 'a', undefined)).toEqual([]);
    expect(posScopeRoles('a', ['TENANT_ADMIN'], 'b', undefined)).toEqual([]);
  });
});
