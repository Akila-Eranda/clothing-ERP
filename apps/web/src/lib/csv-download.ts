import { toCsv } from "./product-csv";

/** Downloads a CSV (UTF-8 with a BOM so Excel reads it correctly; formula-looking text is neutralised by toCsv). */
export function downloadCsv(filename: string, headers: string[], rows: (string | number | null | undefined)[][]): void {
  const text = toCsv([headers, ...rows.map((r) => r.map((c) => (c === null || c === undefined ? "" : String(c))))]);
  const blob = new Blob(["﻿", text], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
