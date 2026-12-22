import { computeFuelStats, type FuelFill, type OdometerWarning } from "@/lib/fuel/stats";
import { formatMoney, humanDate } from "@/lib/format";
import { cardCls, eyebrowCls } from "@/components/ui";

function warningText(w: OdometerWarning): string {
  const when = humanDate(w.date, { withYear: true });
  return w.kind === "backwards"
    ? `${when}: odometer went backwards (${w.fromKm.toLocaleString("en-AU")} → ${w.toKm.toLocaleString("en-AU")} km). Check the reading.`
    : `${when}: ${(w.toKm - w.fromKm).toLocaleString("en-AU")} km since the last recorded odometer reading. A fill may be missing, or a fill in between may have no reading.`;
}

/** Fuel stats for the vehicle page: totals, cost per km, L/100km and odometer warnings. Not used for tax. */
export function FuelStatsCard({ fills }: { fills: FuelFill[] }) {
  const s = computeFuelStats(fills);
  const none = "–";
  return (
    <section aria-labelledby="fuel-stats-h" className={`${cardCls} p-4 md:p-6`}>
      <h2 id="fuel-stats-h" className={`${eyebrowCls} mb-3`}>Fuel stats</h2>
      {s.fillCount === 0 ? (
        <p className="text-sm text-muted">No fuel expenses yet. Add litres and odometer to fuel expenses to see cost per km.</p>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-3 text-[15px]">
            <div><dt className="text-sm text-muted">Fuel spent</dt><dd className="font-mono">{formatMoney(s.totalCostCents)}</dd></div>
            <div><dt className="text-sm text-muted">Litres</dt><dd className="font-mono">{s.totalLitresMl > 0 ? (s.totalLitresMl / 1000).toFixed(1) : none}</dd></div>
            <div><dt className="text-sm text-muted">Cost per km</dt><dd className="font-mono">{s.costPerKmCents === null ? none : `${s.costPerKmCents.toFixed(1)}¢`}</dd></div>
            <div><dt className="text-sm text-muted">L/100 km</dt><dd className="font-mono">{s.litresPer100Km === null ? none : s.litresPer100Km.toFixed(1)}</dd></div>
          </dl>
          {s.spanKm !== null && s.spanCostCents !== null ? (
            <p className="mt-3 text-sm text-muted">
              Cost per km and L/100 km use {s.spanKm.toLocaleString("en-AU")} km and the {formatMoney(s.spanCostCents)} of fuel bought after your first odometer reading, up to your last.
            </p>
          ) : s.readingCount < 2 ? (
            <p className="mt-3 text-sm text-muted">Record the odometer on at least two fuel expenses to see cost per km.</p>
          ) : (
            <p className="mt-3 text-sm text-muted">Your last odometer reading is not above your first, so cost per km cannot be worked out. Check the readings.</p>
          )}
          {s.warnings.length > 0 ? (
            <ul className="mt-3 flex flex-col gap-1 text-sm text-danger">
              {s.warnings.map((w) => <li key={`${w.kind}-${w.date}-${w.toKm}`}>{warningText(w)}</li>)}
            </ul>
          ) : null}
        </>
      )}
    </section>
  );
}
