import { getVehicle } from "@/lib/data/vehicle";
import { listTrips } from "@/lib/data/trip";
import { listExpenses } from "@/lib/data/expense";
import { getSettings } from "@/lib/data/settings";
import { listLogbookPeriods } from "@/lib/data/logbookPeriod";
import { listVehicleFyOdometers } from "@/lib/data/vehicleFyOdometer";
import { getReceipt } from "@/lib/data/receipts";
import { financialYear, fyLabelOr } from "@/lib/tax";
import { todayIso } from "@/lib/today";
import { logbookFyLabels } from "@/lib/logbook/compute";
import { buildFyReport } from "@/lib/reports/build";
import { basCsv, expensesCsv, receiptZipPath, tripsCsv } from "@/lib/export/build";
import { zipStream, type ZipEntry } from "@/lib/export/zip";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

function csv(body: string, filename: string) {
  return new Response(body, {
    headers: { ...NO_STORE, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${filename}"` },
  });
}

/**
 * Downloads for the tax agent: /export/{expenses,trips,bas}.csv and
 * /export/receipts.zip. Optional `?fy=2025-26` limits to one financial year;
 * without it everything is exported (the ATO wants records kept 5 years).
 */
export async function GET(req: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const raw = new URL(req.url).searchParams.get("fy");
  const fy = raw === null ? null : fyLabelOr(raw, "");
  if (raw !== null && !fy) return new Response("Invalid fy", { status: 400 });
  const suffix = fy ? `-fy${fy}` : "-all-years";
  const inScope = (date: string) => fy === null || financialYear(date).label === fy;

  if (file === "expenses.csv") {
    const rows = (await listExpenses()).filter((e) => inScope(e.date));
    return csv(expensesCsv(rows), `expenses${suffix}.csv`);
  }
  if (file === "trips.csv") {
    const rows = (await listTrips()).filter((t) => inScope(t.date));
    return csv(tripsCsv(rows), `trips${suffix}.csv`);
  }
  if (file === "bas.csv") {
    const vehicle = await getVehicle();
    const [trips, expenses, settings, logbookPeriods, fyOdometers] = await Promise.all([
      listTrips(), listExpenses(), getSettings(), listLogbookPeriods(), listVehicleFyOdometers(),
    ]);
    const today = todayIso();
    const labels = fy
      ? [fy]
      : Array.from(
          new Set([
            ...expenses.map((e) => financialYear(e.date).label),
            ...trips.map((t) => financialYear(t.date).label),
            ...logbookFyLabels(logbookPeriods, financialYear(today).label),
            // The car-purchase GST credit lands in the purchase FY even with no expenses.
            ...(vehicle?.purchaseDate ? [financialYear(vehicle.purchaseDate).label] : []),
          ]),
        );
    const reports = labels.map((fyLabel) =>
      buildFyReport({ trips, expenses, vehicle, settings, logbookPeriods, fyOdometers, fyLabel, today }),
    );
    return csv(basCsv(reports), `bas${suffix}.csv`);
  }
  if (file === "receipts.zip") {
    const expenses = (await listExpenses()).filter((e) => inScope(e.date) && e.receiptKey);
    async function* entries(): AsyncGenerator<ZipEntry> {
      const missing: string[] = [];
      const used = new Set<string>();
      for (const e of expenses) {
        const path = receiptZipPath(e);
        if (!path || used.has(path)) continue;
        used.add(path);
        const obj = await getReceipt(e.receiptKey!);
        if (!obj) {
          missing.push(`${path} (expense #${e.id}, ${e.date})`);
          continue;
        }
        yield { name: path, data: obj.body };
      }
      if (missing.length > 0) {
        yield {
          name: "MISSING-RECEIPTS.txt",
          data: new TextEncoder().encode(`These receipts are recorded but were not found in storage:\r\n${missing.join("\r\n")}\r\n`),
        };
      }
    }
    return new Response(zipStream(entries()), {
      headers: { ...NO_STORE, "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="receipts${suffix}.zip"` },
    });
  }
  return new Response("Not found", { status: 404 });
}
