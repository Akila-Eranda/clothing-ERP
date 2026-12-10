/**
 * WhatsApp Web client version used by Baileys (pure, no Nest DI).
 *
 * Since 2026-12-08 the live WA Web version (2.3000.1057620564 and later) makes WhatsApp reject the prekey
 * fetch (`<iq xmlns="encrypt" type="get">`) with `bad-request`, so every 1:1 send fails with Baileys 6.7.x.
 * The previous version, 2.3000.1056491763, still sends. It is pinned by default; the setting
 * WHATSAPP_WA_VERSION overrides it:
 *   - empty / unset  → the pinned default below
 *   - "latest"       → the live WA Web version (the old behaviour)
 *   - "2.3000.123"   → that exact version
 */
export const PINNED_WA_WEB_VERSION: readonly number[] = [2, 3000, 1056491763];

export type WaVersionSetting = { mode: 'pinned'; version: number[] } | { mode: 'latest' };

/** Reads WHATSAPP_WA_VERSION. An invalid value falls back to the pinned default (never throws). */
export function parseWaVersionSetting(raw: string | null | undefined): WaVersionSetting {
  const value = (raw ?? '').trim();
  if (!value) return { mode: 'pinned', version: [...PINNED_WA_WEB_VERSION] };
  if (value.toLowerCase() === 'latest') return { mode: 'latest' };
  const parts = value.split(/[.,]/).map((p) => p.trim());
  if (parts.length === 3 && parts.every((p) => /^\d+$/.test(p))) {
    return { mode: 'pinned', version: parts.map(Number) };
  }
  return { mode: 'pinned', version: [...PINNED_WA_WEB_VERSION] };
}
