/**
 * Sri Lankan style phone numbers are typed many ways for the same line: 0771234567, 077 123 4567,
 * +94771234567, 94771234567. The "key" is the part that does not change (the national number without the
 * leading 0 / country code), so duplicate checks and searches treat them as one number.
 */

/** Digits only; a leading country code 94 (with or without +/00) or a trunk 0 is dropped. */
export function phoneKey(phone: string | null | undefined): string {
  let d = String(phone ?? '').replace(/\D/g, '');
  if (d.startsWith('0094')) d = d.slice(4);
  else if (d.startsWith('94') && d.length >= 11) d = d.slice(2);
  else if (d.startsWith('0')) d = d.slice(1);
  return d;
}

/** Every common way the same number may be stored (exact-match lookups can use an `in` on these). */
export function phoneVariants(phone: string | null | undefined): string[] {
  const raw = String(phone ?? '').trim();
  const key = phoneKey(raw);
  if (key.length < 7) return raw ? [raw] : [];
  return [...new Set([raw, key, `0${key}`, `94${key}`, `+94${key}`])];
}

/**
 * Search term for the phone column: a phone-looking query (digits, spaces, +, -, brackets) is compared by its
 * key so "0771234567" also finds "+94771234567"; anything else is not a phone search.
 */
export function phoneSearchTerm(query: string | null | undefined): string | null {
  const q = String(query ?? '').trim();
  if (!/^[\d\s+\-()]{3,}$/.test(q)) return null;
  // A partly typed international number (+94 77 123) is still a phone search for the national part.
  const key = phoneKey(q.replace(/^(\+|00)\s*94/, '0'));
  return key.length >= 3 ? key : null;
}
