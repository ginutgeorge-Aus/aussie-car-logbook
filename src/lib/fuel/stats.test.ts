import { describe, expect, it } from "vitest";
import { computeFuelStats, odometerWarnings, type FuelFill } from "@/lib/fuel/stats";

let nextId = 1;
const fill = (date: string, cents: number, litres: number | null, odo: number | null): FuelFill => ({
  id: nextId++,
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

describe("computeFuelStats edge cases", () => {
  it("rounds litres per 100 km half-up at 1 dp (9.95 L/100km -> 10)", () => {
    // 49,750 mL over 500 km = 9.95 L/100km exactly, the real rounding boundary
    const s = computeFuelStats([
      { ...fill("2026-07-01", 100, 10, 1000) },
      { ...fill("2026-07-20", 100, null, 1500), litresMl: 49750 },
    ]);
    expect(s.litresPer100Km).toBe(10);
  });

  it("keeps same-day fills in entry order, so a backwards reading is flagged", () => {
    const a = fill("2026-07-01", 1, null, 5000);
    const b = fill("2026-07-01", 1, null, 4000); // entered second, lower reading
    expect(odometerWarnings([b, a]).map((w) => w.kind)).toEqual(["backwards"]);
  });

  it("does not let a same-day fill with no reading jump ahead of one with a reading", () => {
    const a = fill("2026-07-01", 1, null, 5000);
    const none = fill("2026-07-01", 1, null, null);
    const c = fill("2026-07-10", 1, null, 5200);
    const s = computeFuelStats([c, none, a]);
    expect(s.spanKm).toBe(200);
    expect(s.warnings).toEqual([]);
  });

  it("reports reading count and the cost behind the ratios", () => {
    const s = computeFuelStats([fill("2026-07-01", 9000, 45, 1000), fill("2026-07-20", 4000, 20, 1500)]);
    expect(s.readingCount).toBe(2);
    expect(s.spanCostCents).toBe(4000);
    const bad = computeFuelStats([fill("2026-07-01", 9000, 45, 2000), fill("2026-07-20", 4000, 20, 1500)]);
    expect(bad.readingCount).toBe(2);
    expect(bad.spanCostCents).toBeNull();
  });
});

describe("odometerWarnings", () => {
  it("flags an odometer that goes backwards", () => {
    const w = odometerWarnings([fill("2026-07-01", 1, null, 5000), fill("2026-07-10", 1, null, 4000)]);
    expect(w).toEqual([{ kind: "backwards", date: "2026-07-10", fromKm: 5000, toKm: 4000 }]);
  });

  it("flags a gap over 1000 km as a likely missed fill, but not exactly 1000", () => {
    expect(odometerWarnings([fill("2026-07-01", 1, null, 0), fill("2026-07-10", 1, null, 1000)])).toEqual([]);
    const w = odometerWarnings([fill("2026-07-01", 1, null, 0), fill("2026-07-10", 1, null, 1001)]);
    expect(w[0].kind).toBe("long-gap");
  });

  it("skips fills with no reading when comparing", () => {
    const w = odometerWarnings([fill("2026-07-01", 1, null, 100), fill("2026-07-05", 1, null, null), fill("2026-07-10", 1, null, 90)]);
    expect(w).toEqual([{ kind: "backwards", date: "2026-07-10", fromKm: 100, toKm: 90 }]);
  });
});
