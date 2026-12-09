import 'reflect-metadata';
import * as fs from 'fs';
import * as path from 'path';
import { PATH_METADATA, METHOD_METADATA } from '@nestjs/common/constants';
import { PERMISSIONS_KEY, ANY_PERMISSIONS_KEY } from '@/common/decorators/permissions.decorator';
import { ROLES_KEY } from '@/common/decorators/roles.decorator';
import { IS_PUBLIC_KEY } from '@/common/decorators/public.decorator';
import { AUTHENTICATED_KEY } from '@/common/decorators/authenticated.decorator';

/**
 * Deny-by-default guarantee: EVERY HTTP route must declare how it is authorized (permission, role, @Public or
 * @Authenticated). PermissionsGuard rejects routes that do not, so this test lists them before they can break in
 * production. It scans every *.controller.ts / *.module.ts under src.
 */
const ACCESS_KEYS = [PERMISSIONS_KEY, ANY_PERMISSIONS_KEY, ROLES_KEY, IS_PUBLIC_KEY, AUTHENTICATED_KEY];

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === 'node_modules' ? [] : files(p);
    return /\.(controller|module)\.ts$/.test(e.name) ? [p] : [];
  });
}

const declared = (target: object, key: string, cls: Function): boolean => {
  const own = Reflect.getMetadata(key, target);
  const onClass = Reflect.getMetadata(key, cls);
  const v = own !== undefined ? own : onClass;
  return Array.isArray(v) ? v.length > 0 : Boolean(v);
};

describe('route authorization coverage (deny-by-default)', () => {
  it('every route declares permission, role, @Public or @Authenticated', () => {
    const missing: string[] = [];
    let routes = 0;
    const seen = new Set<Function>();
    for (const file of files(__dirname)) {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const mod = require(file);
      for (const exp of Object.values(mod)) {
        if (typeof exp !== 'function' || seen.has(exp) || Reflect.getMetadata(PATH_METADATA, exp) === undefined) continue;
        seen.add(exp);
        for (const name of Object.getOwnPropertyNames(exp.prototype)) {
          const handler = exp.prototype[name];
          if (name === 'constructor' || typeof handler !== 'function' || Reflect.getMetadata(METHOD_METADATA, handler) === undefined) continue;
          routes++;
          if (!ACCESS_KEYS.some((k) => declared(handler, k, exp))) missing.push(`${exp.name}.${name}`);
        }
      }
    }
    expect(routes).toBeGreaterThan(500);
    expect(missing).toEqual([]);
  });
});
