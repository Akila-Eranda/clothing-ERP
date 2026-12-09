import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PermissionsGuard } from './permissions.guard';
import { PERMISSIONS_KEY, ANY_PERMISSIONS_KEY } from '@/common/decorators/permissions.decorator';
import { AUTHENTICATED_KEY } from '@/common/decorators/authenticated.decorator';
import { IS_PUBLIC_KEY } from '@/common/decorators/public.decorator';
import { ROLES_KEY } from '@/common/decorators/roles.decorator';

function ctx(meta: Record<string, unknown>, user?: { roles: string[]; permissions: string[] }) {
  const handler = () => undefined;
  const cls = class {};
  const reflector = {
    getAllAndOverride: (key: string) => meta[key],
  } as unknown as Reflector;
  const context = {
    getHandler: () => handler,
    getClass: () => cls,
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as never;
  return { guard: new PermissionsGuard(reflector), context };
}
const cashier = { roles: ['CASHIER'], permissions: ['sales:read'] };

describe('PermissionsGuard (deny by default)', () => {
  it('rejects a route with no authorization metadata at all', () => {
    const { guard, context } = ctx({}, cashier);
    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });
  it('allows @Public routes', () => {
    const { guard, context } = ctx({ [IS_PUBLIC_KEY]: true });
    expect(guard.canActivate(context)).toBe(true);
  });
  it('allows @Authenticated routes for a logged-in user and rejects anonymous ones', () => {
    expect(ctx({ [AUTHENTICATED_KEY]: true }, cashier).guard.canActivate(ctx({ [AUTHENTICATED_KEY]: true }, cashier).context)).toBe(true);
    const anon = ctx({ [AUTHENTICATED_KEY]: true });
    expect(() => anon.guard.canActivate(anon.context)).toThrow(ForbiddenException);
  });
  it('leaves @Roles-only routes to RolesGuard', () => {
    const { guard, context } = ctx({ [ROLES_KEY]: ['TENANT_ADMIN'] }, cashier);
    expect(guard.canActivate(context)).toBe(true);
  });
  it('still enforces required permissions', () => {
    const ok = ctx({ [PERMISSIONS_KEY]: ['sales:read'] }, cashier);
    expect(ok.guard.canActivate(ok.context)).toBe(true);
    const no = ctx({ [PERMISSIONS_KEY]: ['sales:delete'] }, cashier);
    expect(() => no.guard.canActivate(no.context)).toThrow(ForbiddenException);
  });
  it('still enforces any-of permissions', () => {
    const ok = ctx({ [ANY_PERMISSIONS_KEY]: ['x:y', 'sales:read'] }, cashier);
    expect(ok.guard.canActivate(ok.context)).toBe(true);
    const no = ctx({ [ANY_PERMISSIONS_KEY]: ['x:y'] }, cashier);
    expect(() => no.guard.canActivate(no.context)).toThrow(ForbiddenException);
  });
  it('SUPER_ADMIN bypasses permission checks but not the missing-policy rule', () => {
    const sa = { roles: ['SUPER_ADMIN'], permissions: [] };
    const ok = ctx({ [PERMISSIONS_KEY]: ['anything:x'] }, sa);
    expect(ok.guard.canActivate(ok.context)).toBe(true);
    const none = ctx({}, sa);
    expect(() => none.guard.canActivate(none.context)).toThrow(ForbiddenException);
  });
});
