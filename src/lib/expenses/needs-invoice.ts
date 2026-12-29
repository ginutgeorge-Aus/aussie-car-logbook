import { gstCreditEligible } from "@/lib/tax/gst";

/** Most ids one bulk update may carry (D1 caps bound parameters per query). */
export const MAX_BULK_IDS = 90;

/**
 * Parses the ids posted by the "invoice held" form.
 * @param raw the submitted `id` values
 * @returns unique positive integer ids, or null when there are none or too many
 */
export function parseInvoiceIds(raw: readonly unknown[]): number[] | null {
  const ids = [...new Set(raw.map(Number).filter((n) => Number.isInteger(n) && n > 0))];
  return ids.length === 0 || ids.length > MAX_BULK_IDS ? null : ids;
}

/**
 * Whether an expense is over the ATO tax-invoice threshold ($82.50 incl. GST),
 * carries GST, and has no tax invoice recorded — so its GST credit is held back.
 * Mirrors the BAS report's held-back rule via `gstCreditEligible`.
 */
export function needsTaxInvoice(e: { amountInclCents: number; gstCents: number; taxInvoice: boolean }): boolean {
  return !gstCreditEligible(e);
}
