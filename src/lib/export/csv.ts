/** A CSV cell: text, a number (written as-is) or empty. */
export type CsvCell = string | number | null | undefined;

/**
 * Encodes one cell per RFC 4180. Text starting with `= + - @` gets a leading
 * apostrophe so a spreadsheet can't run it as a formula (CSV injection); real
 * numbers are never altered.
 *
 * @param cell the value to encode.
 */
function encodeCell(cell: CsvCell): string {
  if (cell == null) return "";
  if (typeof cell === "number") return String(cell);
  const isPlainNumber = /^-?\d+(\.\d+)?$/.test(cell);
  const safe = !isPlainNumber && /^[=+\-@\t\r]/.test(cell) ? `'${cell}` : cell;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/**
 * Builds a CSV document (CRLF rows, UTF-8 BOM so Excel reads non-ASCII text).
 *
 * @param header column titles.
 * @param rows data rows, same width as the header.
 */
export function toCsv(header: string[], rows: CsvCell[][]): string {
  const lines = [header, ...rows].map((r) => r.map(encodeCell).join(","));
  return `﻿${lines.join("\r\n")}\r\n`;
}
