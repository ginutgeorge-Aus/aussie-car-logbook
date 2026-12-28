import { describe, expect, test } from "vitest";
import { centsToDollars, csvCell, toCsv } from "@/lib/export/csv";
import { basCsv, exportFyLabels, expensesCsv, receiptZipPath, tripsCsv } from "@/lib/export/build";
import { crc32, zipStream, type ZipEntry } from "@/lib/export/zip";
import type { FyReport } from "@/lib/reports/build";

describe("csv", () => {
  test("centsToDollars", () => {
    expect(centsToDollars(0)).toBe("0.00");
    expect(centsToDollars(5)).toBe("0.05");
    expect(centsToDollars(123456)).toBe("1234.56");
    expect(centsToDollars(-250)).toBe("-2.50");
  });
  test("quotes commas, quotes and newlines", () => {
    expect(csvCell('a,"b"\nc')).toBe('"a,""b""\nc"');
    expect(csvCell("plain")).toBe("plain");
    expect(csvCell(null)).toBe("");
    expect(csvCell(true)).toBe("Yes");
  });
  test("neutralises spreadsheet formulas in text but not numbers", () => {
    expect(csvCell("=HYPERLINK(\"x\")")).toBe('"\'=HYPERLINK(""x"")"');
    expect(csvCell("+1")).toBe("'+1");
    expect(csvCell("@a")).toBe("'@a");
    expect(csvCell(-5)).toBe("-5");
  });
  test("BOM + CRLF", () => {
    expect(toCsv(["a", "b"], [[1, "x"]])).toBe("﻿a,b\r\n1,x\r\n");
  });
});

const exp = (o: Partial<Parameters<typeof expensesCsv>[0][number]> = {}) => ({
  id: 1, date: "2025-08-10", category: "fuel", amountInclCents: 11000, gstCents: 1000, vendor: "Shell, Hobart",
  abn: "51824753556", taxInvoice: true, receiptKey: "receipts/1/2025-08-10_fuel_110-00_abc.jpg", notes: null,
  litresMl: 50500, odometerKm: 12000, ...o,
});

describe("builders", () => {
  test("expenses csv row", () => {
    const lines = expensesCsv([exp()]).split("\r\n");
    expect(lines[0]).toContain("amount_excl_gst");
    expect(lines[1]).toBe(
      '1,2025-08-10,2025-26,Q1 2025-26,Fuel,"Shell, Hobart",51824753556,Yes,110.00,10.00,100.00,50.500,12000,,receipts/2025-26/2025-08-10_fuel_110-00_abc.jpg',
    );
  });
  test("expenses sorted by date; no receipt → empty path", () => {
    const out = expensesCsv([exp({ id: 2, date: "2025-09-01", receiptKey: null }), exp({ id: 1 })]).split("\r\n");
    expect(out[1].startsWith("1,")).toBe(true);
    expect(out[2].endsWith(",")).toBe(true);
    expect(receiptZipPath({ date: "2025-09-01", receiptKey: null })).toBeNull();
  });
  test("trips csv", () => {
    const out = tripsCsv([{ id: 3, date: "2025-08-01", endDate: null, odoStart: 100, odoEnd: 160, purpose: "Client", isBusiness: true }]).split("\r\n");
    expect(out[1]).toBe("3,2025-08-01,,100,160,60,Yes,Client");
  });
  test("bas csv one row per quarter", () => {
    const q = (n: 1 | 2 | 3 | 4) => ({ quarter: n, label: `Q${n} 2025-26`, gstCreditCents: n * 100, heldBackGstCents: 0, needsTaxInvoice: [] });
    const report = { fyLabel: "2025-26", businessPctBps: 7525, bas: { quarters: [q(1), q(2), q(3), q(4)] } } as unknown as FyReport;
    const out = basCsv([report]).split("\r\n");
    expect(out).toHaveLength(6); // header + 4 + trailing ""
    expect(out[1]).toBe("2025-26,Q1,Q1 2025-26,75.25,1.00,0.00,0");
  });
});

describe("zip", () => {
  test("crc32 known value", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
    const a = new TextEncoder().encode("1234"), b = new TextEncoder().encode("56789");
    expect(crc32(b, crc32(a))).toBe(0xcbf43926);
  });
  test("structure: entries, central directory, offsets, descriptor", async () => {
    async function* gen(): AsyncGenerator<ZipEntry> {
      yield { name: "a.txt", data: new TextEncoder().encode("hello") };
      yield {
        name: "dir/é.bin",
        data: new ReadableStream({ start(c) { c.enqueue(new Uint8Array([1, 2, 3])); c.enqueue(new Uint8Array([4])); c.close(); } }),
      };
    }
    const buf = new Uint8Array(await new Response(zipStream(gen(), new Date("2026-01-02T03:04:06Z"))).arrayBuffer());
    const v = new DataView(buf.buffer);
    const eocd = buf.length - 22;
    expect(v.getUint32(eocd, true)).toBe(0x06054b50);
    expect(v.getUint16(eocd + 10, true)).toBe(2);
    const cdStart = v.getUint32(eocd + 16, true);
    expect(v.getUint32(cdStart, true)).toBe(0x02014b50);
    expect(v.getUint32(cdStart + 16, true)).toBe(crc32(new TextEncoder().encode("hello")));
    expect(v.getUint32(cdStart + 20, true)).toBe(5);
    expect(v.getUint32(cdStart + 42, true)).toBe(0);
    // second entry: local header at the offset the central dir claims
    const cd2 = cdStart + 46 + "a.txt".length;
    expect(v.getUint32(cd2 + 20, true)).toBe(4);
    const off2 = v.getUint32(cd2 + 42, true);
    expect(v.getUint32(off2, true)).toBe(0x04034b50);
    // first entry: header(30+5) + 5 data + 16 descriptor
    expect(off2).toBe(35 + 5 + 16);
    expect(v.getUint32(35 + 5, true)).toBe(0x08074b50);
  });
  test("empty archive is a valid EOCD only", async () => {
    async function* none(): AsyncGenerator<ZipEntry> {}
    const buf = new Uint8Array(await new Response(zipStream(none())).arrayBuffer());
    expect(buf.length).toBe(22);
  });
  test("cancelling the download cancels the active receipt reader", async () => {
    let cancelled = false;
    const body = new ReadableStream<Uint8Array>({
      pull(c) {
        c.enqueue(new Uint8Array(4));
      },
      cancel() {
        cancelled = true;
      },
    });
    async function* gen(): AsyncGenerator<ZipEntry> {
      yield { name: "a.bin", data: body };
    }
    const reader = zipStream(gen()).getReader();
    await reader.read();
    await reader.read();
    await reader.cancel();
    expect(cancelled).toBe(true);
  });
});

describe("exportFyLabels", () => {
  const base = { expenses: [], trips: [], logbookPeriods: [], vehicle: null, today: "2026-12-23" };
  test("always includes the current FY", () => {
    expect(exportFyLabels(base)).toEqual(["2026-27"]);
  });
  test("a year with only the car purchase is included", () => {
    expect(exportFyLabels({ ...base, vehicle: { purchaseDate: "2023-09-01" } })).toEqual(["2023-24", "2026-27"]);
  });
  test("a trips-only year is included; duplicates collapse; sorted", () => {
    const out = exportFyLabels({
      ...base,
      expenses: [{ date: "2025-08-10" }, { date: "2025-09-10" }],
      trips: [{ date: "2024-01-05" }],
    });
    expect(out).toEqual(["2023-24", "2025-26", "2026-27"]);
  });
});
