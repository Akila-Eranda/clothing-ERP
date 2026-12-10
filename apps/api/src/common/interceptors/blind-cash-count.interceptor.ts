import { CallHandler, ExecutionContext, ForbiddenException, Injectable, NestInterceptor } from '@nestjs/common';
import { from, Observable, of } from 'rxjs';
import { mergeMap } from 'rxjs/operators';
import { PrismaService } from '@/prisma/prisma.service';
import { IAuthUser } from '@/common/decorators/current-user.decorator';
import { resolveActingCashierId } from '@/modules/pos/pos-pin.helper';
import { blindResponse, isBlindCountExempt, isOpenShiftDayEndReport, isPlainObject, resolveBlindCashCount, routeDrawerKeys } from '@/shared/security/blind-cash-count.helper';

/**
 * Blind cash count: hides drawer figures (expected cash, variances) from cashiers in cash / shift
 * responses. See blind-cash-count.helper. The person at the till is the PIN-unlocked cashier when there
 * is one (x-pos-cashier-token), else the logged-in user; their role types decide.
 */
@Injectable()
export class BlindCashCountInterceptor implements NestInterceptor {
  constructor(private readonly prisma: PrismaService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<{ user?: IAuthUser; headers: Record<string, string | undefined>; url?: string }>();
    const user = req.user;
    return next.handle().pipe(
      mergeMap((body) => {
        if (!user?.tenantId || !user.id) return of(body);
        return from(
          this.shouldBlind(user, req.headers['x-pos-cashier-token']).then((blind) => {
            if (!blind) return body;
            // Files (PDF / CSV day-end reports) cannot be redacted: they stay with managers during a blind count.
            if (body !== null && typeof body === 'object' && !Array.isArray(body) && !isPlainObject(body)) {
              throw new ForbiddenException('This report is hidden during a blind cash count. Ask a manager.');
            }
            if (isOpenShiftDayEndReport(req.url, body)) {
              throw new ForbiddenException('The day-end report is available after you close your shift and submit your count.');
            }
            return blindResponse(body, routeDrawerKeys(req.url));
          }),
        );
      }),
    );
  }

  private async shouldBlind(user: IAuthUser, unlockToken?: string): Promise<boolean> {
    const actorId = resolveActingCashierId(user.tenantId, user.id, unlockToken, user.branchId ?? undefined);
    if (actorId === user.id && isBlindCountExempt(user.roles ?? [])) return false;
    const tenant = await this.prisma.tenant.findUnique({ where: { id: user.tenantId }, select: { settings: true } });
    if (!resolveBlindCashCount(tenant?.settings)) return false;
    if (actorId === user.id) return true;
    const rows = await this.prisma.userRole.findMany({
      where: { userId: actorId, user: { tenantId: user.tenantId } },
      select: { role: { select: { type: true } } },
    });
    return !isBlindCountExempt(rows.map((r) => r.role.type));
  }
}
