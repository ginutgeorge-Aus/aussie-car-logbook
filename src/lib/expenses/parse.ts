import { dollarsToCents } from "@/lib/logbook/parse";
import { gstFromInclusive, isValidAbn, normaliseAbn } from "@/lib/tax";
import { isExpenseCategory } from "@/lib/expenses/categories";
import type { ExpenseCategory } from "@/lib/tax/types";
import type { ParseResult } from "@/lib/logbook/types";

/** Slack over 1/11 for invoices that round GST per line (ATO taxable-sale rounding rule). */
const GST_LINE_ROUNDING_CENTS = 5;

export type ExpenseInput = {
  date: string;
  category: ExpenseCategory;
  amountInclCents: number;
  gstCents: number;
  vendor: string | null;
  abn: string | null;
  taxInvoice: boolean;
  notes: string | null;
  litresMl: number | null;
  odometerKm: number | null;
};

/** Optional litres: blank → null; a positive decimal → millilitres (integer, no float error). */
function parseLitres(raw: string): { litresMl: number | null; error?: string } {
  if (raw === "") return { litresMl: null };
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw)) return { litresMl: null, error: "Enter litres as a number, e.g. 42.5." };
  const [whole, frac = ""] = raw.split(".");
  const ml = Number(whole || "0") * 1000 + Number((frac + "000").slice(0, 3)) + ((frac[3] ?? "0") >= "5" ? 1 : 0);
  if (!Number.isSafeInteger(ml) || ml <= 0) return { litresMl: null, error: "Litres must be greater than 0." };
  return { litresMl: ml };
}

/** Optional odometer: blank → null; otherwise a whole number of km. */
function parseOdometer(raw: string): { odometerKm: number | null; error?: string } {
  if (raw === "") return { odometerKm: null };
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(Number(raw))) return { odometerKm: null, error: "Enter the odometer as whole km." };
  return { odometerKm: Number(raw) };
}

function str(fd: FormData, key: string): string {
  return (fd.get(key) ?? "").toString().trim();
}

/**
 * GST for an expense: 0 when GST-free; 1/11 of the amount when left blank; a typed
 * GST must not exceed 1/11 of the amount (skipped when the amount itself is invalid).
 */
function parseGst(
  gstRaw: string,
  gstFree: boolean,
  amountInclCents: number,
  amountInvalid: boolean,
): { gstCents: number; error?: string } {
  if (gstFree) return { gstCents: 0 };
  if (gstRaw === "") return { gstCents: gstFromInclusive(amountInclCents) };
  let gstCents: number;
  try {
    gstCents = dollarsToCents(gstRaw);
  } catch {
    return { gstCents: 0, error: "Enter a valid GST amount." };
  }
  // GST is at most 1/11 of a GST-inclusive amount (rounded to the cent, as gstFromInclusive does),
  // plus a few cents: the ATO rounding rule lets invoices round GST per line, which can sum higher.
  // Never more than the amount itself, so the GST-exclusive amount can't go negative.
  const maxGst = Math.min(gstFromInclusive(amountInclCents) + GST_LINE_ROUNDING_CENTS, amountInclCents);
  if (!amountInvalid && gstCents > maxGst) return { gstCents, error: "GST can't be more than 1/11 of the amount." };
  return { gstCents };
}

/** Optional seller ABN: blank → null; otherwise normalised and checksum-validated. */
function parseAbn(raw: string): { abn: string | null; error?: string } {
  const abn = normaliseAbn(raw);
  if (!abn) return { abn: null };
  return isValidAbn(abn) ? { abn } : { abn, error: "Enter a valid 11-digit ABN." };
}

/**
 * Parses the expense form: date, a user-enterable category, a positive amount
 * and GST (defaults to 1/11 of the amount; 0 when GST-free; a typed GST must not
 * exceed 1/11 of the amount), an optional seller ABN (checksum-validated) and
 * a tax-invoice flag.
 */
export function parseExpenseForm(fd: FormData): ParseResult<ExpenseInput> {
  const errors: Record<string, string> = {};

  const date = str(fd, "date");
  if (!date) errors.date = "Date is required.";

  const category = str(fd, "category");
  if (!isExpenseCategory(category)) errors.category = "Choose a category.";

  let amountInclCents = 0;
  const amountRaw = str(fd, "amountIncl");
  try {
    amountInclCents = dollarsToCents(amountRaw);
    if (amountInclCents <= 0) errors.amountIncl = "Amount must be greater than 0.";
  } catch {
    errors.amountIncl = "Enter a valid dollar amount.";
  }

  const gst = parseGst(str(fd, "gst"), str(fd, "gstFree") === "on", amountInclCents, !!errors.amountIncl);
  const gstCents = gst.gstCents;
  if (gst.error) errors.gst = gst.error;

  const vendor = str(fd, "vendor") || null;
  const { abn, error: abnError } = parseAbn(str(fd, "abn"));
  if (abnError) errors.abn = abnError;
  const taxInvoice = str(fd, "taxInvoice") === "on";
  const notes = str(fd, "notes") || null;
  // Fuel-only fields: ignored for any other category so stale hidden values can't leak in.
  const isFuel = category === "fuel";
  const litres = isFuel ? parseLitres(str(fd, "litres")) : { litresMl: null };
  if ("error" in litres && litres.error) errors.litres = litres.error;
  const odo = isFuel ? parseOdometer(str(fd, "odometerKm")) : { odometerKm: null };
  if ("error" in odo && odo.error) errors.odometerKm = odo.error;

  if (Object.keys(errors).length > 0) return { ok: false, fieldErrors: errors };
  return {
    ok: true,
    value: { date, category: category as ExpenseCategory, amountInclCents, gstCents, vendor, abn, taxInvoice, notes, litresMl: litres.litresMl, odometerKm: odo.odometerKm },
  };
}
