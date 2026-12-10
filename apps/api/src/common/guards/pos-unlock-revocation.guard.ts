import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { isPosUnlockTokenRevoked } from '@/shared/security/pos-unlock-revocation.store';

export const POS_CASHIER_SIGNED_OUT = 'POS_CASHIER_SIGNED_OUT';

/** The lock route itself must accept a revoked token, so a stale terminal can still record its sign-out. */
export function skipsRevocationCheck(url: string | undefined): boolean {
  return /\/pos\/pin\/lock(\?|$)/.test((url ?? '').split('#')[0]);
}

/**
 * Refuses a PIN unlock token after that cashier locked the register (see pos-unlock-revocation.store).
 * 403 with a code, not 401: a 401 would sign the whole terminal out of the web app.
 */
@Injectable()
export class PosUnlockRevocationGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;
    const req = context.switchToHttp().getRequest();
    const raw = req?.headers?.['x-pos-cashier-token'];
    const token = Array.isArray(raw) ? raw[0] : raw;
    if (!token || skipsRevocationCheck(req.originalUrl ?? req.url)) return true;
    if (await isPosUnlockTokenRevoked(token)) {
      throw new ForbiddenException({
        statusCode: 403,
        error: POS_CASHIER_SIGNED_OUT,
        message: 'This cashier has signed out. Unlock the register with your PIN.',
      });
    }
    return true;
  }
}
