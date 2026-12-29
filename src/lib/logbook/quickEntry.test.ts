import { describe, expect, it } from "vitest";
import { carryOverOdo, lastTrip, recentPurposes, nextOdoStart } from "./quickEntry";
import type { TripRow } from "./types";

/** Build a trip row with sensible defaults. */
function t(over: Partial<TripRow>): TripRow {
  return { id: 1, vehicleId: 1, periodId: null, date: "2026-07-01", endDate: null, odoStart: 100, odoEnd: 110, purpose: null, isBusiness: false, ...over };
}

describe("lastTrip", () => {
  it("returns null for no trips", () => {
    expect(lastTrip([])).toBeNull();
  });
  it("picks the latest date, then highest odoEnd, then highest id", () => {
    const a = t({ id: 1, date: "2026-07-02", odoEnd: 120 });
    const b = t({ id: 2, date: "2026-07-03", odoEnd: 130 });
    const c = t({ id: 3, date: "2026-07-03", odoEnd: 140 });
    expect(lastTrip([a, b, c])?.id).toBe(3);
    expect(lastTrip([c, b, a])?.id).toBe(3);
  });
});

describe("nextOdoStart", () => {
  it("is undefined with no trips", () => {
    expect(nextOdoStart([])).toBeUndefined();
  });
  it("carries over the odometer end", () => {
    expect(nextOdoStart([t({ odoEnd: 500 })])).toBe(500);
  });
  it("uses the highest odometer end, not the latest-dated trip's", () => {
    const long = t({ id: 1, date: "2026-07-01", endDate: "2026-07-05", odoStart: 100, odoEnd: 500 });
    const later = t({ id: 2, date: "2026-07-04", odoStart: 300, odoEnd: 310 });
    expect(nextOdoStart([long, later])).toBe(500);
  });
});

describe("recentPurposes", () => {
  it("dedupes case-insensitively, trims, drops blanks, most recent first", () => {
    const trips = [
      t({ id: 1, date: "2026-07-01", purpose: "Client site" }),
      t({ id: 2, date: "2026-07-03", purpose: "  Depot run " }),
      t({ id: 3, date: "2026-07-02", purpose: "client SITE" }),
      t({ id: 4, date: "2026-07-04", purpose: "  " }),
      t({ id: 5, date: "2026-07-05", purpose: null }),
    ];
    expect(recentPurposes(trips)).toEqual(["Depot run", "client SITE"]);
  });
  it("caps the list", () => {
    const trips = Array.from({ length: 30 }, (_, i) => t({ id: i, date: `2026-07-${String(i + 1).padStart(2, "0")}`, purpose: `P${i}` }));
    expect(recentPurposes(trips, 5)).toHaveLength(5);
  });
});

describe("carryOverOdo", () => {
  it("moves an auto-filled end with the start, keeping the distance", () => {
    expect(carryOverOdo({ start: "1000", end: "1025" }, 1000, 1100, "1025")).toEqual({ start: "1100", end: "1125" });
  });
  it("leaves an end the user typed", () => {
    expect(carryOverOdo({ start: "1000", end: "1040" }, 1000, 1100, "1025")).toEqual({ start: "1100", end: "1040" });
  });
  it("leaves both when the user typed their own start", () => {
    expect(carryOverOdo({ start: "1005", end: "1025" }, 1000, 1100, "1025")).toEqual({ start: "1005", end: "1025" });
  });
  it("clears an auto-filled end when there is no carry-over left", () => {
    expect(carryOverOdo({ start: "1000", end: "1025" }, 1000, undefined, "1025")).toEqual({ start: "", end: "" });
  });
});
