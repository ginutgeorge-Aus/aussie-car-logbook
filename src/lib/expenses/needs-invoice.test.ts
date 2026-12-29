import { describe, expect, it } from "vitest";
import { needsTaxInvoice, parseInvoiceIds } from "./needs-invoice";

const base = { amountInclCents: 10000, gstCents: 909, taxInvoice: false };

describe("needsTaxInvoice", () => {
  it("flags over-threshold GST expense with no tax invoice", () => {
    expect(needsTaxInvoice(base)).toBe(true);
  });
  it("does not flag exactly $82.50", () => {
    expect(needsTaxInvoice({ ...base, amountInclCents: 8250 })).toBe(false);
  });
  it("flags $82.51", () => {
    expect(needsTaxInvoice({ ...base, amountInclCents: 8251 })).toBe(true);
  });
  it("does not flag when a tax invoice is held", () => {
    expect(needsTaxInvoice({ ...base, taxInvoice: true })).toBe(false);
  });
  it("does not flag GST-free expenses", () => {
    expect(needsTaxInvoice({ ...base, gstCents: 0 })).toBe(false);
  });
});

describe("parseInvoiceIds", () => {
  it("keeps unique positive integers", () => {
    expect(parseInvoiceIds(["3", "3", "4", "x", "-1", "1.5"])).toEqual([3, 4]);
  });
  it("rejects an empty or over-sized selection", () => {
    expect(parseInvoiceIds([])).toBeNull();
    expect(parseInvoiceIds(Array.from({ length: 91 }, (_, i) => i + 1))).toBeNull();
  });
});
