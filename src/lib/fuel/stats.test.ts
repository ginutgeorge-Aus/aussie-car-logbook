import { describe, expect, it } from "vitest";
import { computeFuelStats, odometerWarnings, type FuelFill } from "@/lib/fuel/stats";

const fill = (date: string, cents: number, litres: number | null, odo: number | null): FuelFill => ({
  date,
  amountInclCents: cents,
  litresMl: litres === null ? null : litres * 1000,
  odometerKm: odo,
});

describe("computeFuelStats", () => {
  it("is empty-safe", () => {
    const s = computeFuelStats([]);
    expect(s).toMatchObject({ fillCount: 0, totalCostCents: 0, spanKm: null, costPerKmCents: null, litresPer100Km: null });
  });

  it("needs two odometer readings for ratios", () => {
    const s = computeFuelStats([fill("2026-07-01", 10000, 50, 1000)]);
    expect(s.spanKm).toBeNull();
    expect(s.totalLitresMl).toBe(50000);
  });

  it("excludes the first reading's fill from cost and litres", () => {
    // 1000 -> 1500 km: fuel bought at 1200 and 1500 covers the 500 km.
    const s = computeFuelStats([
      fill("2026-07-01", 9000, 45, 1000),
      fill("2026-07-10", 6000, 30, 1200),
      fill("2026-07-20", 4000, 20, 1500),
    ]);
    expect(s.spanKm).toBe(500);
    expect(s.costPerKmCents).toBe(20); // 10000c / 500km
    expect(s.litresPer100Km).toBe(10); // 50 L / 500 km
    expect(s.totalCostCents).toBe(19000);
  });

  it("sorts unsorted input by date", () => {
    const s = computeFuelStats([fill("2026-07-20", 4000, 20, 1500), fill("2026-07-01", 9000, 45, 1000)]);
    expect(s.spanKm).toBe(500);
    expect(s.costPerKmCents).toBe(8);
  });

  it("gives no L/100km when a fill in the span has no litres", () => {
    const s = computeFuelStats([fill("2026-07-01", 9000, 45, 1000), fill("2026-07-20", 4000, null, 1500)]);
    expect(s.costPerKmCents).toBe(8);
    expect(s.litresPer100Km).toBeNull();
  });

  it("gives no ratios when the odometer ends below where it started", () => {
    const s = computeFuelStats([fill("2026-07-01", 9000, 45, 2000), fill("2026-07-20", 4000, 20, 1500)]);
    expect(s.spanKm).toBeNull();
    expect(s.warnings).toHaveLength(1);
  });

  it("ignores fills with no odometer inside the span for the span but counts their cost", () => {
    const s = computeFuelStats([
      fill("2026-07-01", 9000, 45, 1000),
      fill("2026-07-10", 5000, 25, null),
      fill("2026-07-20", 5000, 25, 1500),
    ]);
    expect(s.costPerKmCents).toBe(20);
  });
});

describe("odometerWarnings", () => {
  it("flags an odometer that goes backwards", () => {
    const w = odometerWarnings([fill("2026-07-01", 1, null, 5000), fill("2026-07-10", 1, null, 4000)]);
    expect(w).toEqual([{ kind: "backwards", date: "2026-07-10", fromKm: 5000, toKm: 4000 }]);
  });

  it("flags a gap over 1500 km as a likely missed fill, but not exactly 1500", () => {
    expect(odometerWarnings([fill("2026-07-01", 1, null, 0), fill("2026-07-10", 1, null, 1500)])).toEqual([]);
    const w = odometerWarnings([fill("2026-07-01", 1, null, 0), fill("2026-07-10", 1, null, 1501)]);
    expect(w[0].kind).toBe("long-gap");
  });

  it("skips fills with no reading when comparing", () => {
    const w = odometerWarnings([fill("2026-07-01", 1, null, 100), fill("2026-07-05", 1, null, null), fill("2026-07-10", 1, null, 90)]);
    expect(w).toEqual([{ kind: "backwards", date: "2026-07-10", fromKm: 100, toKm: 90 }]);
  });
});
