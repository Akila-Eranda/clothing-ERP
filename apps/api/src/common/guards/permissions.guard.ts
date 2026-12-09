import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ANY_PERMISSIONS_KEY, PERMISSIONS_KEY } from '@/common/decorators/permissions.decorator';
import { AUTHENTICATED_KEY } from '@/common/decorators/authenticated.decorator';
import { IS_PUBLIC_KEY } from '@/common/decorators/public.decorator';
import { ROLES_KEY } from '@/common/decorators/roles.decorator';
import { IAuthUser } from '@/common/decorators/current-user.decorator';
import { Request } from 'express';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredPermissions = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const anyPermissions = this.reflector.getAllAndOverride<string[]>(ANY_PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if ((!requiredPermissions || requiredPermissions.length === 0) &&
        (!anyPermissions || anyPermissions.length === 0)) {
      // Deny by default. A route with no permission metadata used to be open to every logged-in user, so a forgotten
      // decorator silently exposed it. It must now say how it is protected: @Public(), @Authenticated(), @Roles(...)
      // (enforced by RolesGuard) or a permission. route-authorization-coverage.spec.ts lists any route that does not.
      const declared = (key: string) => this.reflector.getAllAndOverride<unknown>(key, [context.getHandler(), context.getClass()]);
      const roles = declared(ROLES_KEY);
      if (declared(IS_PUBLIC_KEY) || (Array.isArray(roles) && roles.length > 0)) return true;
      if (declared(AUTHENTICATED_KEY)) {
        const { user } = context.switchToHttp().getRequest<Request & { user?: IAuthUser }>();
        if (!user) throw new ForbiddenException('Authentication required');
        return true;
      }
      throw new ForbiddenException('This endpoint has no authorization policy configured');
    }

    const { user } = context.switchToHttp().getRequest<Request & { user: IAuthUser }>();

    if (!user) throw new ForbiddenException('Authentication required');

    // Only platform super admins bypass permission checks.
    // Tenant admins receive all tenant permissions via role assignment.
    if (user.roles.includes('SUPER_ADMIN')) return true;

    if (anyPermissions?.length) {
      const hasAny = anyPermissions.some((p) => user.permissions.includes(p));
      if (!hasAny) {
        throw new ForbiddenException(
          `Insufficient permissions. Required one of: [${anyPermissions.join(', ')}]`,
        );
      }
      return true;
    }

    const hasAllPermissions = requiredPermissions!.every((p) =>
      user.permissions.includes(p),
    );

    if (!hasAllPermissions) {
      throw new ForbiddenException(
        `Insufficient permissions. Required: [${requiredPermissions!.join(', ')}]`,
      );
    }

    return true;
  }
}
