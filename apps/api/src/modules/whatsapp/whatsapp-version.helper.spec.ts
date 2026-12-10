import { parseWaVersionSetting, PINNED_WA_WEB_VERSION } from './whatsapp-version.helper';

describe('parseWaVersionSetting', () => {
  it('pins the last working WA Web version when unset (live versions since 2026-12-08 fail every send)', () => {
    expect(parseWaVersionSetting(undefined)).toEqual({ mode: 'pinned', version: [2, 3000, 1056491763] });
    expect(parseWaVersionSetting('  ')).toEqual({ mode: 'pinned', version: [...PINNED_WA_WEB_VERSION] });
  });

  it('"latest" restores the live version lookup', () => {
    expect(parseWaVersionSetting('latest')).toEqual({ mode: 'latest' });
    expect(parseWaVersionSetting(' LATEST ')).toEqual({ mode: 'latest' });
  });

  it('accepts an explicit version with dots or commas', () => {
    expect(parseWaVersionSetting('2.3000.1055000000')).toEqual({ mode: 'pinned', version: [2, 3000, 1055000000] });
    expect(parseWaVersionSetting('2,3000,1055000000')).toEqual({ mode: 'pinned', version: [2, 3000, 1055000000] });
  });

  it('falls back to the pinned default on an invalid value instead of failing to connect', () => {
    for (const bad of ['2.3000', 'abc', '2.3000.x', '1.2.3.4']) {
      expect(parseWaVersionSetting(bad)).toEqual({ mode: 'pinned', version: [...PINNED_WA_WEB_VERSION] });
    }
  });

  it('never hands out the shared default array', () => {
    const a = parseWaVersionSetting(undefined);
    if (a.mode === 'pinned') a.version.push(9);
    expect(PINNED_WA_WEB_VERSION).toEqual([2, 3000, 1056491763]);
  });
});
