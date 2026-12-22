import { describe, expect, it } from "vitest";
import { basCsv, expensesCsv, receiptEntryName, tripsCsv } from "./build";
import type { ExpenseRow } from "@/lib/data/expense";
import type { TripRow } from "@/lib/logbook/types";
import type { FyReport } from "@/lib/reports/build";

const exp = (o: Partial<ExpenseRow>): ExpenseRow => ({
  id: 1, vehicleId: 1, date: "2025-08-01", category: "fuel", amountInclCents: 11000, gstCents: 1000,
  vendor: "Shell, Rd", abn: "51824753556", taxInvoice: true, receiptKey: "receipts/1/x.jpg", notes: null,
  litresMl: 50000, odometerKm: 1000, ocrRaw: null, ...o,
});

describe("expensesCsv", () => {
  it("lists only the FY's expenses with dollars and a receipt filename", () => {
    const csv = expensesCsv([exp({}), exp({ id: 2, date: "2024-06-30" })], "2025-26");
    const lines = csv.replace("﻿", "").trim().split("\r\n");
    expect(lines[0]).toBe("Date,Category,Vendor,Seller ABN,Amount incl GST,GST,Amount excl GST,Tax invoice,Litres,Odometer km,Notes,Receipt file");
    expect(lines).toHaveLength(2);
    expect(lines[1]).toBe('2025-08-01,Fuel,"Shell, Rd",51824753556,110.00,10.00,100.00,Yes,50.000,1000,,receipts/1/x.jpg'.replace("receipts/1/x.jpg", receiptEntryName(exp({}))));
  });
});

describe("receiptEntryName", () => {
  it("is empty without a receipt and prefixed by expense id otherwise", () => {
    expect(receiptEntryName(exp({ receiptKey: null }))).toBe("");
    expect(receiptEntryName(exp({ id: 7, receiptKey: "receipts/1/2025-08-01_fuel_110-00_abc.jpg" }))).toBe("receipts/7_2025-08-01_fuel_110-00_abc.jpg");
  });
});

describe("tripsCsv", () => {
  it("lists FY trips with km and business flag", () => {
    const t: TripRow = { id: 1, vehicleId: 1, periodId: null, date: "2025-08-02", endDate: null, odoStart: 100, odoEnd: 130, purpose: "Client =visit", isBusiness: true };
    const out = tripsCsv([t, { ...t, id: 2, date: "2024-01-01" }], "2025-26").replace("﻿", "").trim().split("\r\n");
    expect(out[0]).toBe("Start date,End date,Odometer start,Odometer end,Km,Business,Purpose");
    expect(out).toHaveLength(2);
    expect(out[1]).toBe("2025-08-02,2025-08-02,100,130,30,Yes,Client =visit");
  });
});

describe("basCsv", () => {
  it("emits one row per quarter plus a total", () => {
    const report = {
      bas: {
        quarters: [{ quarter: 1, label: "Q1 Jul–Sep", gstCreditCents: 1234, heldBackGstCents: 500, needsTaxInvoice: [] }],
        totalGstCreditCents: 1234, totalHeldBackGstCents: 500, purchaseGstCreditCents: 100,
      },
      notices: ["Odometer missing"],
    } as unknown as FyReport;
    const out = basCsv(report).replace("﻿", "").trim().split("\r\n");
    expect(out).toEqual([
      "Quarter,GST credit,GST held back (no tax invoice)",
      "Q1 Jul–Sep,12.34,5.00",
      "FY total,12.34,5.00",
      "of which car purchase GST credit,1.00,",
      "Note: Odometer missing,,",
    ]);
  });
});
