import type { ExpenseRow } from "@/lib/data/expense";
import { categoryLabel } from "@/lib/expenses/categories";
import { centsToDollars } from "@/lib/logbook/parse";
import { filterTripsByFy, tripKm } from "@/lib/logbook/compute";
import type { TripRow } from "@/lib/logbook/types";
import type { FyReport } from "@/lib/reports/build";
import { financialYear } from "@/lib/tax";
import { toCsv, type CsvCell } from "./csv";

/**
 * File name of an expense's receipt inside the ZIP (and in the expenses CSV).
 * Prefixed with the expense id so names stay unique and map back to the CSV row.
 *
 * @param e the expense.
 * @returns `receipts/<id>_<original name>`, or "" when it has no receipt.
 */
export function receiptEntryName(e: Pick<ExpenseRow, "id" | "receiptKey">): string {
  if (!e.receiptKey) return "";
  const base = e.receiptKey.split("/").pop() ?? e.receiptKey;
  return `receipts/${e.id}_${base}`;
}

/**
 * CSV of one FY's expenses, money as dollars (GST-inclusive, GST, GST-exclusive).
 *
 * @param expenses all expenses.
 * @param fyLabel income year to export, e.g. "2025-26".
 */
export function expensesCsv(expenses: ExpenseRow[], fyLabel: string): string {
  const rows = expenses
    .filter((e) => financialYear(e.date).label === fyLabel)
    .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)
    .map((e) => [
      e.date,
      categoryLabel(e.category),
      e.vendor,
      e.abn,
      centsToDollars(e.amountInclCents),
      centsToDollars(e.gstCents),
      centsToDollars(e.amountInclCents - e.gstCents),
      e.taxInvoice ? "Yes" : "No",
      e.litresMl == null ? null : (e.litresMl / 1000).toFixed(3),
      e.odometerKm,
      e.notes,
      receiptEntryName(e),
    ]);
  return toCsv(
    ["Date", "Category", "Vendor", "Seller ABN", "Amount incl GST", "GST", "Amount excl GST", "Tax invoice", "Litres", "Odometer km", "Notes", "Receipt file"],
    rows,
  );
}

/**
 * CSV of one FY's trips.
 *
 * @param trips all trips.
 * @param fyLabel income year to export.
 */
export function tripsCsv(trips: TripRow[], fyLabel: string): string {
  const rows = filterTripsByFy(trips, fyLabel)
    .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)
    .map((t) => [t.date, t.endDate ?? t.date, t.odoStart, t.odoEnd, tripKm(t), t.isBusiness ? "Yes" : "No", t.purpose]);
  return toCsv(["Start date", "End date", "Odometer start", "Odometer end", "Km", "Business", "Purpose"], rows);
}

/**
 * CSV of the BAS GST credit per quarter plus the FY total.
 *
 * @param report the FY report from `buildFyReport`.
 */
export function basCsv(report: FyReport): string {
  const { quarters, totalGstCreditCents, totalHeldBackGstCents, purchaseGstCreditCents } = report.bas;
  const rows: CsvCell[][] = [
    ...quarters.map((q) => [q.label, centsToDollars(q.gstCreditCents), centsToDollars(q.heldBackGstCents)]),
    ["FY total", centsToDollars(totalGstCreditCents), centsToDollars(totalHeldBackGstCents)],
    ["of which car purchase GST credit", centsToDollars(purchaseGstCreditCents), ""],
    // Same warnings as the report page, so the figures never look final when they aren't.
    ...report.notices.map((n) => [`Note: ${n}`, "", ""]),
  ];
  return toCsv(["Quarter", "GST credit", "GST held back (no tax invoice)"], rows);
}
