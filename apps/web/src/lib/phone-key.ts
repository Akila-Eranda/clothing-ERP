/** Same rule as the API (shared/phone.helper): 0771234567, 077 123 4567 and +94771234567 are one number. */
export function phoneKey(phone: string | null | undefined): string {
  let d = String(phone ?? "").replace(/\D/g, "");
  if (d.startsWith("0094")) d = d.slice(4);
  else if (d.startsWith("94") && d.length >= 11) d = d.slice(2);
  else if (d.startsWith("0")) d = d.slice(1);
  return d;
}

/** Two phone numbers are the same line (at least 9 national digits on both sides). */
export function samePhone(a: string | null | undefined, b: string | null | undefined): boolean {
  const ka = phoneKey(a);
  return ka.length >= 9 && ka === phoneKey(b);
}
