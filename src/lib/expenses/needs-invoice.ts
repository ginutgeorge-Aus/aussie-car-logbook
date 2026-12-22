import { gstCreditEligible } from "@/lib/tax/gst";

/**
 * Whether an expense is over the ATO tax-invoice threshold ($82.50 incl. GST),
 * carries GST, and has no tax invoice recorded — so its GST credit is held back.
 * Mirrors the BAS report's held-back rule via `gstCreditEligible`.
 */
export function needsTaxInvoice(e: { amountInclCents: number; gstCents: number; taxInvoice: boolean }): boolean {
  return !gstCreditEligible(e);
}
