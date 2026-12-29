import type { TripRow } from "./types";

/**
 * Sort key: newest date first, then highest odometer end, then highest id.
 * @param a first trip
 * @param b second trip
 * @returns negative when `a` is more recent than `b`
 */
function newestFirst(a: TripRow, b: TripRow): number {
  return b.date.localeCompare(a.date) || b.odoEnd - a.odoEnd || b.id - a.id;
}

/**
 * The most recently logged trip (by date, then odometer end, then id).
 * @param trips all trips, any order
 * @returns the latest trip, or null when there are none
 */
export function lastTrip(trips: readonly TripRow[]): TripRow | null {
  return trips.length === 0 ? null : [...trips].sort(newestFirst)[0];
}

/**
 * Odometer carry-over: the next trip starts at the highest odometer end logged so far
 * (robust to multi-day, same-day and back-filled trips).
 * @param trips all trips, any order
 * @returns the highest odometer end in km, or undefined when there are no trips
 */
export function nextOdoStart(trips: readonly TripRow[]): number | undefined {
  return trips.length === 0 ? undefined : trips.reduce((max, t) => Math.max(max, t.odoEnd), 0);
}

/**
 * Distinct trip reasons, most recent first, for the reason autocomplete.
 * Case-insensitive dedupe; the most recent spelling wins.
 * @param trips all trips, any order
 * @param limit maximum number of reasons to return
 * @returns trimmed non-empty purposes
 */
export function recentPurposes(trips: readonly TripRow[], limit = 20): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const trip of [...trips].sort(newestFirst)) {
    const p = trip.purpose?.trim();
    if (!p || seen.has(p.toLowerCase())) continue;
    seen.add(p.toLowerCase());
    out.push(p);
    if (out.length >= limit) break;
  }
  return out;
}

/**
 * Applies a changed odometer carry-over to the add form. A start the user typed is
 * left alone; an end filled by "Repeat last trip" moves with the start.
 * @param fields current odometer input values
 * @param prev the old carry-over
 * @param next the new carry-over
 * @param autoEnd the end value "Repeat last trip" filled in, if any
 * @returns the values the inputs should now hold
 */
export function carryOverOdo(
  fields: Readonly<{ start: string; end: string }>,
  prev: number | undefined,
  next: number | undefined,
  autoEnd: string | undefined,
): { start: string; end: string } {
  if (fields.start !== "" && fields.start !== String(prev)) return { ...fields };
  const start = next === undefined ? "" : String(next);
  if (autoEnd === undefined || fields.end !== autoEnd || prev === undefined) return { start, end: fields.end };
  return { start, end: next === undefined ? "" : String(next + Number(autoEnd) - prev) };
}
