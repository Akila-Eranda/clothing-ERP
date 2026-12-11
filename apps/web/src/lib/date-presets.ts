/** Date-range presets for reports (local calendar days, inclusive). */

export type DatePreset = "today" | "yesterday" | "last7" | "month" | "lastMonth";

const pad = (n: number) => String(n).padStart(2, "0");
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function rangeFor(preset: DatePreset, now: Date = new Date()): { from: string; to: string } {
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const add = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  switch (preset) {
    case "today":
      return { from: ymd(day), to: ymd(day) };
    case "yesterday":
      return { from: ymd(add(day, -1)), to: ymd(add(day, -1)) };
    case "last7":
      return { from: ymd(add(day, -6)), to: ymd(day) };
    case "month":
      return { from: ymd(new Date(day.getFullYear(), day.getMonth(), 1)), to: ymd(day) };
    case "lastMonth": {
      const first = new Date(day.getFullYear(), day.getMonth() - 1, 1);
      const last = new Date(day.getFullYear(), day.getMonth(), 0);
      return { from: ymd(first), to: ymd(last) };
    }
  }
}
