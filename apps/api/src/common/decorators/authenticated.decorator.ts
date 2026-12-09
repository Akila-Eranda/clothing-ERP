import { SetMetadata } from '@nestjs/common';

export const AUTHENTICATED_KEY = 'authenticatedOnly';

/**
 * Explicitly marks an endpoint that any logged-in user of the tenant may call (own profile, own notifications,
 * lookups every role needs). Authorization is deny-by-default: an endpoint with no permission, role, @Public or
 * @Authenticated metadata is rejected by PermissionsGuard, so a forgotten decorator can never expose a route.
 */
export const Authenticated = () => SetMetadata(AUTHENTICATED_KEY, true);
