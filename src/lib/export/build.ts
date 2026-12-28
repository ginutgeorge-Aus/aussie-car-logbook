import { categoryLabel } from "@/lib/expenses/categories";
import { basQuarter, financialYear } from "@/lib/tax";
import { logbookFyLabels, tripKm } from "@/lib/logbook/compute";
import type { LogbookPeriodRow } from "@/lib/logbook/types";
import type { FyReport } from "@/lib/reports/build";
import { centsToDollars, toCsv } from "./csv";

type ExpenseLike = {
  id: number;
  date: string;
  category: string;
  amountInclCents: number;
  gstCents: number;
  vendor: string | null;
  abn: string | null;
  taxInvoice: boolean;
  receiptKey: string | null;
  notes: string | null;
  litresMl: number | null;
  odometerKm: number | null;
};

type TripLike = {
  id: number;
  date: string;
  endDate: string | null;
  odoStart: number;
  odoEnd: number;
  purpose: string | null;
  isBusiness: boolean;
};

/** Path of a receipt inside the ZIP (and in the expenses CSV): `receipts/<FY>/<file>`. */
export function receiptZipPath(e: Pick<ExpenseLike, "date" | "receiptKey">): string | null {
  if (!e.receiptKey) return null;
  const file = e.receiptKey.split("/").pop();
  return file ? `receipts/${financialYear(e.date).label}/${file}` : null;
}

const byDateThenId = <T extends { date: string; id: number }>(a: T, b: T) => a.date.localeCompare(b.date) || a.id - b.id;

export function expensesCsv(expenses: ExpenseLike[]): string {
  const header = [
    "id", "date", "financial_year", "bas_quarter", "category", "vendor", "abn", "tax_invoice",
    "amount_incl_gst", "gst", "amount_excl_gst", "litres", "odometer_km", "notes", "receipt_file",
  ];
  const rows = [...expenses].sort(byDateThenId).map((e) => [
    e.id,
    e.date,
    financialYear(e.date).label,
    basQuarter(e.date).label,
    categoryLabel(e.category),
    e.vendor,
    e.abn,
    e.taxInvoice,
    centsToDollars(e.amountInclCents),
    centsToDollars(e.gstCents),
    centsToDollars(e.amountInclCents - e.gstCents),
    e.litresMl == null ? null : (e.litresMl / 1000).toFixed(3),
    e.odometerKm,
    e.notes,
    receiptZipPath(e),
  ]);
  return toCsv(header, rows);
}

export function tripsCsv(trips: TripLike[]): string {
  const header = ["id", "date", "end_date", "odometer_start_km", "odometer_end_km", "distance_km", "business", "purpose"];
  const rows = [...trips].sort(byDateThenId).map((t) => [
    t.id, t.date, t.endDate, t.odoStart, t.odoEnd, tripKm(t), t.isBusiness, t.purpose,
  ]);
  return toCsv(header, rows);
}

/** One row per BAS quarter across the given FY reports (oldest first). */
export function basCsv(reports: FyReport[]): string {
  const header = [
    "financial_year", "quarter", "period", "business_use_percent", "gst_credit", "gst_held_back_no_tax_invoice", "expenses_needing_tax_invoice",
  ];
  const rows = [...reports]
    .sort((a, b) => a.fyLabel.localeCompare(b.fyLabel))
    .flatMap((r) =>
      r.bas.quarters.map((q) => [
        r.fyLabel,
        `Q${q.quarter}`,
        q.label,
        (r.businessPctBps / 100).toFixed(2),
        centsToDollars(q.gstCreditCents),
        centsToDollars(q.heldBackGstCents),
        q.needsTaxInvoice.length,
      ]),
    );
  return toCsv(header, rows);
}

/**
 * Every FY the all-years BAS export must cover: the same sources the Reports
 * page lists (expenses, trips, logbook years, current FY) plus the car's
 * purchase FY, whose GST credit lands there even with no expense rows.
 */
export function exportFyLabels(input: {
  expenses: Array<{ date: string }>;
  trips: Array<{ date: string }>;
  logbookPeriods: LogbookPeriodRow[];
  vehicle: { purchaseDate: string | null } | null;
  today: string;
}): string[] {
  const { expenses, trips, logbookPeriods, vehicle, today } = input;
  const currentFy = financialYear(today).label;
  return Array.from(
    new Set([
      currentFy,
      ...expenses.map((e) => financialYear(e.date).label),
      ...trips.map((t) => financialYear(t.date).label),
      ...logbookFyLabels(logbookPeriods, currentFy),
      ...(vehicle?.purchaseDate ? [financialYear(vehicle.purchaseDate).label] : []),
    ]),
  ).sort((a, b) => a.localeCompare(b));
}
