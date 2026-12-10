/**
 * Server-side sign-out for POS PIN unlock tokens. The token itself is stateless (HMAC, 12h), so locking the
 * register only cleared it in the browser: a copied token kept working until it expired. On lock the token
 * is recorded here until its own expiry, and PosUnlockRevocationGuard refuses it afterwards.
 *
 * Only a SHA-256 of the token is stored, never the token. Shared through Redis when REDIS_HOST is set,
 * with an in-memory fallback (single instance / tests / brief Redis errors).
 */
import { createHash } from 'crypto';
import Redis from 'ioredis';

const PREFIX = 'pos-unlock-revoked:';
const MAX_TTL_MS = 13 * 60 * 60 * 1000;
const memory = new Map<string, number>();
let client: Redis | null = null;

function redis(): Redis | null {
  if (client) return client;
  const host = process.env.REDIS_HOST;
  if (!host) return null;
  client = new Redis({
    host,
    port: parseInt(process.env.REDIS_PORT || '6379', 10),
    password: process.env.REDIS_PASSWORD || undefined,
    db: parseInt(process.env.REDIS_DB || '0', 10),
    keyPrefix: process.env.REDIS_KEY_PREFIX || 'fashion_erp:',
    maxRetriesPerRequest: 1,
    lazyConnect: true,
  });
  client.on('error', () => {
    /* memory fallback */
  });
  return client;
}

export function posUnlockTokenKey(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** Expiry (ms) written in the token, without checking the signature: only used to size the revocation. */
export function posUnlockTokenExpiry(token: string): number | null {
  const body = token.split('.')[0];
  if (!body) return null;
  try {
    const exp = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'))?.exp;
    return typeof exp === 'number' && Number.isFinite(exp) ? exp : null;
  } catch {
    return null;
  }
}

/** How long the revocation must live: until the token expires, capped; 0 = nothing to revoke. */
export function revocationTtlMs(exp: number | null, now = Date.now()): number {
  if (exp === null) return 0;
  return Math.max(0, Math.min(exp - now, MAX_TTL_MS));
}

function pruneMemory(now = Date.now()) {
  for (const [k, until] of memory) if (until <= now) memory.delete(k);
}

export async function revokePosUnlockToken(token: string | null | undefined): Promise<void> {
  if (!token) return;
  const ttl = revocationTtlMs(posUnlockTokenExpiry(token));
  if (ttl <= 0) return;
  const key = posUnlockTokenKey(token);
  pruneMemory();
  memory.set(key, Date.now() + ttl);
  const r = redis();
  if (!r) return;
  try {
    await r.set(`${PREFIX}${key}`, '1', 'PX', ttl);
  } catch {
    /* kept in memory on this instance */
  }
}

export async function isPosUnlockTokenRevoked(token: string | null | undefined): Promise<boolean> {
  if (!token) return false;
  const key = posUnlockTokenKey(token);
  const until = memory.get(key);
  if (until && until > Date.now()) return true;
  const r = redis();
  if (!r) return false;
  try {
    return (await r.exists(`${PREFIX}${key}`)) === 1;
  } catch {
    return false;
  }
}

/** Test helper. */
export function clearPosUnlockRevocationsForTest() {
  memory.clear();
}
