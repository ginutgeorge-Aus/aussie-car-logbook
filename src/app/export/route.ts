import { getVehicle } from "@/lib/data/vehicle";
import { listTrips } from "@/lib/data/trip";
import { listExpenses } from "@/lib/data/expense";
import { getSettings } from "@/lib/data/settings";
import { listLogbookPeriods } from "@/lib/data/logbookPeriod";
import { listVehicleFyOdometers } from "@/lib/data/vehicleFyOdometer";
import { getReceipt } from "@/lib/data/receipts";
import { financialYear, fyLabelOr } from "@/lib/tax";
import { todayIso } from "@/lib/today";
import { buildFyReport } from "@/lib/reports/build";
import { basCsv, expensesCsv, receiptEntryName, tripsCsv } from "@/lib/export/build";
import { buildZip, type ZipEntry } from "@/lib/export/zip";

export const dynamic = "force-dynamic";

/** Receipt bytes allowed in one ZIP (built in memory inside a Worker). */
const MAX_ZIP_RECEIPT_BYTES = 40 * 1024 * 1024;

const CSV_TYPES =["expenses", "trips", "bas"] as const;

/**
 * Downloads one FY's records for a tax agent / backup:
 * `?type=expenses|trips|bas` → CSV, `?type=receipts` → ZIP of receipt images
 * plus the three CSVs. `?fy=2025-26` picks the year (default: current FY).
 * Behind Cloudflare Access like every other route.
 *
 * @param req the request.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const type = url.searchParams.get("type") ?? "";
  if (type !== "receipts" && !(CSV_TYPES as readonly string[]).includes(type)) {
    return new Response("Unknown export type", { status: 400 });
  }
  const today = todayIso();
  const fyLabel = fyLabelOr(url.searchParams.get("fy"), financialYear(today).label);

  const [vehicle, trips, expenses, settings, logbookPeriods, fyOdometers] = await Promise.all([
    getVehicle(),
    listTrips(),
    listExpenses(),
    getSettings(),
    listLogbookPeriods(),
    listVehicleFyOdometers(),
  ]);
  const report = () => buildFyReport({ trips, expenses, vehicle, settings, logbookPeriods, fyOdometers, fyLabel, today });
  const headers = (contentType: string, ext: string) => ({
    "Content-Type": contentType,
    "Content-Disposition": `attachment; filename="logbook-${type}-${fyLabel}.${ext}"`,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  });

  if (type === "receipts") {
    const enc = new TextEncoder();
    const entries: ZipEntry[] = [
      { name: "expenses.csv", data: enc.encode(expensesCsv(expenses, fyLabel)) },
      { name: "trips.csv", data: enc.encode(tripsCsv(trips, fyLabel)) },
      { name: "bas.csv", data: enc.encode(basCsv(report())) },
    ];
    const missing: string[] = [];
    const skipped: string[] = [];
    let totalBytes = 0;
    for (const e of expenses.filter((x) => x.receiptKey && financialYear(x.date).label === fyLabel)) {
      // Workers have ~128 MB of memory and the ZIP is built in memory: stop adding past the cap.
      if (totalBytes >= MAX_ZIP_RECEIPT_BYTES) {
        skipped.push(receiptEntryName(e));
        continue;
      }
      const obj = await getReceipt(e.receiptKey as string);
      if (!obj) {
        missing.push(receiptEntryName(e));
        continue;
      }
      const data = new Uint8Array(await obj.arrayBuffer());
      totalBytes += data.length;
      entries.push({ name: receiptEntryName(e), data });
    }
    if (missing.length > 0) {
      entries.push({ name: "missing-receipts.txt", data: enc.encode(`Receipt files not found in storage:\n${missing.join("\n")}\n`) });
    }
    if (skipped.length > 0) {
      entries.push({
        name: "receipts-not-included.txt",
        data: enc.encode(`Left out because the ZIP reached its size limit; download them from the Expenses page:\n${skipped.join("\n")}\n`),
      });
    }
    return new Response(buildZip(entries), { headers: headers("application/zip", "zip") });
  }

  const body = type === "expenses" ? expensesCsv(expenses, fyLabel) : type === "trips" ? tripsCsv(trips, fyLabel) : basCsv(report());
  return new Response(body, { headers: headers("text/csv; charset=utf-8", "csv") });
}
