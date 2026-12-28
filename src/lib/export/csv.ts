// Pure CSV builders for the "export for your tax agent" download (#143).
// Money is integer cents in the DB; the CSV shows plain decimal dollars
// (no $ or thousands separators) so a spreadsheet reads them as numbers.

export type CsvCell = string | number | boolean | null | undefined;

/** Integer cents → "12.34" (negative-safe, no float maths). */
export function centsToDollars(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(Math.round(cents));
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

/**
 * One RFC 4180 field. Free text starting with = + - @ (or tab/CR) is prefixed
 * with an apostrophe so Excel/Sheets can't run it as a formula (CSV injection).
 * Numbers are written as-is, never guarded.
 */
export function csvCell(v: CsvCell): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "number") return String(v);
  if (typeof v === "boolean") return v ? "Yes" : "No";
  const s = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Header + rows as CRLF-separated CSV with a UTF-8 BOM (so Excel reads accents). */
export function toCsv(header: readonly string[], rows: readonly CsvCell[][]): string {
  const lines = [header, ...rows].map((r) => r.map(csvCell).join(","));
  return `﻿${lines.join("\r\n")}\r\n`;
}
