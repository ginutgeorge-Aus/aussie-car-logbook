/** One fuel expense, reduced to what the stats need. */
export type FuelFill = {
  id: number; // expense id; autoincrement, so it orders same-day fills by when they were entered
  date: string; // ISO YYYY-MM-DD
  amountInclCents: number;
  litresMl: number | null; // millilitres; null = not recorded
  odometerKm: number | null; // odometer at the fill; null = not recorded
};

export type OdometerWarning =
  | { kind: "backwards"; date: string; fromKm: number; toKm: number }
  | { kind: "long-gap"; date: string; fromKm: number; toKm: number };

export type FuelStats = {
  fillCount: number;
  totalCostCents: number;
  totalLitresMl: number; // fills with litres recorded only
  /** How many fills have an odometer reading. */
  readingCount: number;
  /** Distance between the first and last odometer readings; null with fewer than 2 readings. */
  spanKm: number | null;
  /** Cost of the fills the ratios use (after the first reading, up to the last); null when spanKm is. */
  spanCostCents: number | null;
  /** Cost per km (cents, 1 dp) over that span; null when it can't be worked out. */
  costPerKmCents: number | null;
  /** Litres per 100 km (1 dp) over that span; null unless every fill in the span has litres. */
  litresPer100Km: number | null;
  warnings: OdometerWarning[];
};

/** More than this between two fills suggests a fill that was never logged (heuristic, not a tax rule). */
export const LONG_GAP_KM = 1000;

/**
 * Date order, then entry order (id). Never the odometer: sorting same-day fills
 * by reading would hide a reading typed backwards, and a missing reading must
 * not jump the queue.
 */
function sortFills(fills: FuelFill[]): FuelFill[] {
  return [...fills].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
}

/** Odometer problems between consecutive readings (fills without a reading are skipped). */
export function odometerWarnings(fills: FuelFill[]): OdometerWarning[] {
  const warnings: OdometerWarning[] = [];
  let prev: number | null = null;
  for (const f of sortFills(fills)) {
    if (f.odometerKm === null) continue;
    if (prev !== null) {
      if (f.odometerKm < prev) warnings.push({ kind: "backwards", date: f.date, fromKm: prev, toKm: f.odometerKm });
      else if (f.odometerKm - prev > LONG_GAP_KM) warnings.push({ kind: "long-gap", date: f.date, fromKm: prev, toKm: f.odometerKm });
    }
    prev = f.odometerKm;
  }
  return warnings;
}

/**
 * Fuel stats over a set of fuel expenses. Fuel bought up to the first odometer
 * reading was burnt before it, so cost and litres count only the fills after
 * the first reading, up to and including the last one.
 */
export function computeFuelStats(fills: FuelFill[]): FuelStats {
  const sorted = sortFills(fills);
  const totalCostCents = sorted.reduce((s, f) => s + f.amountInclCents, 0);
  const totalLitresMl = sorted.reduce((s, f) => s + (f.litresMl ?? 0), 0);
  const warnings = odometerWarnings(sorted);

  const withOdo = sorted.flatMap((f, i) => (f.odometerKm === null ? [] : [i]));
  const base = { fillCount: sorted.length, totalCostCents, totalLitresMl, warnings, readingCount: withOdo.length };
  const noRatios = { ...base, spanKm: null, spanCostCents: null, costPerKmCents: null, litresPer100Km: null };
  if (withOdo.length < 2) return noRatios;

  const first = withOdo[0];
  const last = withOdo[withOdo.length - 1];
  const spanKm = (sorted[last].odometerKm as number) - (sorted[first].odometerKm as number);
  // Bad data (odometer went backwards overall, or no distance): no ratio.
  if (spanKm <= 0) return noRatios;

  const window = sorted.slice(first + 1, last + 1);
  const costCents = window.reduce((s, f) => s + f.amountInclCents, 0);
  const allLitres = window.every((f) => f.litresMl !== null);
  const litresMl = window.reduce((s, f) => s + (f.litresMl ?? 0), 0);
  return {
    ...base,
    spanKm,
    spanCostCents: costCents,
    costPerKmCents: Math.round((costCents / spanKm) * 10) / 10,
    litresPer100Km: allLitres && litresMl > 0 ? Math.round((litresMl / 1000 / spanKm) * 1000) / 10 : null,
  };
}
