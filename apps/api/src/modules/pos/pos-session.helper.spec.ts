import { normalizeNoSaleReason, normalizeSignOutReason, posSessionAudit, resolveAutoLockMinutes } from './pos-session.helper';

describe('resolveAutoLockMinutes', () => {
  it('defaults to 10 minutes, 0 switches it off, capped at 120', () => {
    expect(resolveAutoLockMinutes(undefined)).toBe(10);
    expect(resolveAutoLockMinutes({ pos: {} })).toBe(10);
    expect(resolveAutoLockMinutes({ pos: { autoLockMinutes: 0 } })).toBe(0);
    expect(resolveAutoLockMinutes({ pos: { autoLockMinutes: 5 } })).toBe(5);
    expect(resolveAutoLockMinutes({ pos: { autoLockMinutes: '15' } })).toBe(15);
    expect(resolveAutoLockMinutes({ pos: { autoLockMinutes: 999 } })).toBe(120);
    expect(resolveAutoLockMinutes({ pos: { autoLockMinutes: -3 } })).toBe(10);
    expect(resolveAutoLockMinutes({ pos: { autoLockMinutes: 'abc' } })).toBe(10);
  });
});

describe('normalizeSignOutReason', () => {
  it('accepts the known reasons only', () => {
    expect(normalizeSignOutReason('idle')).toBe('idle');
    expect(normalizeSignOutReason('close')).toBe('close');
    expect(normalizeSignOutReason('anything')).toBe('switch');
    expect(normalizeSignOutReason(undefined)).toBe('switch');
  });
});

describe('posSessionAudit', () => {
  it('records who signed in or out at which terminal', () => {
    expect(posSessionAudit({ tenantId: 't', cashierId: 'c', action: 'POS_SIGN_OUT', branchId: 'b', terminalUserId: 'u', reason: 'idle' })).toEqual({
      tenantId: 't',
      userId: 'c',
      action: 'POS_SIGN_OUT',
      resource: 'pos_session',
      resourceId: 'c',
      newData: { branchId: 'b', terminalUserId: 'u', counterId: null, reason: 'idle' },
    });
  });
});

describe('normalizeNoSaleReason', () => {
  it('accepts a real reason, tidied', () => {
    expect(normalizeNoSaleReason('  change   for customer ')).toBe('change for customer');
  });
  it('refuses empty, too short, too long or non-text reasons', () => {
    expect(normalizeNoSaleReason('')).toBeNull();
    expect(normalizeNoSaleReason(' a ')).toBeNull();
    expect(normalizeNoSaleReason('x'.repeat(201))).toBeNull();
    expect(normalizeNoSaleReason(42)).toBeNull();
    expect(normalizeNoSaleReason(undefined)).toBeNull();
  });
});
