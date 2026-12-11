/** Why stock was adjusted. The reason is kept at the start of the ledger note: "[Expired] two cartons". */

export const ADJUSTMENT_REASONS: Record<string, readonly string[]> = {
  DAMAGE: ["Damaged", "Expired", "Spoiled or melted", "Theft or lost", "Staff use or sample", "Other"],
  ADJUSTMENT: ["Counting error", "Found stock", "Theft or lost", "Data entry correction", "Opening stock", "Other"],
};

/** Movement types that must say why (they change stock without a document behind them). */
export function reasonRequired(movementType: string): boolean {
  return movementType === "DAMAGE" || movementType === "ADJUSTMENT";
}

export function reasonsFor(movementType: string): readonly string[] {
  return ADJUSTMENT_REASONS[movementType] ?? [];
}

/** "[Reason] free text", or just the text, or just "[Reason]". */
export function withReason(reason: string | null | undefined, notes: string | null | undefined): string | undefined {
  const r = reason?.trim();
  const n = notes?.trim();
  if (r && n) return `[${r}] ${n}`.slice(0, 250);
  if (r) return `[${r}]`;
  return n || undefined;
}

/** The reason at the start of a ledger note, if there is one. */
export function reasonOf(note: string | null | undefined): string | null {
  const m = /^\[([^\]]{1,40})\]/.exec(note ?? "");
  return m ? m[1] : null;
}
