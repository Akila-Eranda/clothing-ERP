import {
  clearPosUnlockRevocationsForTest, isPosUnlockTokenRevoked, posUnlockTokenExpiry, revocationTtlMs, revokePosUnlockToken,
} from './pos-unlock-revocation.store';
import { skipsRevocationCheck } from '@/common/guards/pos-unlock-revocation.guard';

const tok = (exp: number) => `${Buffer.from(JSON.stringify({ typ: 'pos_unlock', exp })).toString('base64url')}.sig`;

describe('pos unlock revocation', () => {
  const env = process.env.REDIS_HOST;
  beforeAll(() => { delete process.env.REDIS_HOST; });
  afterAll(() => { if (env !== undefined) process.env.REDIS_HOST = env; });
  beforeEach(() => clearPosUnlockRevocationsForTest());

  it('reads the expiry from the token body', () => {
    expect(posUnlockTokenExpiry(tok(123))).toBe(123);
    expect(posUnlockTokenExpiry('garbage')).toBeNull();
    expect(posUnlockTokenExpiry('')).toBeNull();
  });

  it('sizes the revocation to the remaining life, capped', () => {
    expect(revocationTtlMs(null, 0)).toBe(0);
    expect(revocationTtlMs(500, 1000)).toBe(0);
    expect(revocationTtlMs(6000, 1000)).toBe(5000);
    expect(revocationTtlMs(10 ** 12, 0)).toBe(13 * 60 * 60 * 1000);
  });

  it('refuses a token after it is revoked, and only that token', async () => {
    const a = tok(Date.now() + 60_000);
    const b = tok(Date.now() + 61_000);
    expect(await isPosUnlockTokenRevoked(a)).toBe(false);
    await revokePosUnlockToken(a);
    expect(await isPosUnlockTokenRevoked(a)).toBe(true);
    expect(await isPosUnlockTokenRevoked(b)).toBe(false);
  });

  it('ignores expired or empty tokens', async () => {
    const old = tok(Date.now() - 1);
    await revokePosUnlockToken(old);
    expect(await isPosUnlockTokenRevoked(old)).toBe(false);
    await revokePosUnlockToken(undefined);
    expect(await isPosUnlockTokenRevoked(undefined)).toBe(false);
  });

  it('lets the lock route through so a stale terminal can sign out', () => {
    expect(skipsRevocationCheck('/api/v1/pos/pin/lock')).toBe(true);
    expect(skipsRevocationCheck('/api/v1/pos/pin/lock?x=1')).toBe(true);
    expect(skipsRevocationCheck('/api/v1/pos/sales')).toBe(false);
    expect(skipsRevocationCheck(undefined)).toBe(false);
  });
});
