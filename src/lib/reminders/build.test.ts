import { describe, expect, it } from "vitest";
import { buildReminders } from "@/lib/reminders/build";

const base = { fyOdometers: [], gstRegistered: true, carLimitConfigured: true };
const ids = (today: string, over: Partial<Parameters<typeof buildReminders>[0]> = {}) =>
  buildReminders({ ...base, today, ...over }).map((r) => r.id);

describe("odometer reminders", () => {
  it("asks for the 1 July reading in July and August while missing", () => {
    expect(ids("2026-07-01")).toContain("odo-open");
    expect(ids("2026-08-31")).toContain("odo-open");
    expect(ids("2026-09-01")).not.toContain("odo-open");
    expect(ids("2026-06-30")).not.toContain("odo-open");
  });
  it("stops once the opening reading is saved", () => {
    const rows = [{ fyLabel: "2026-27", odoOpen: 1000, odoClose: null }];
    expect(ids("2026-07-10", { fyOdometers: rows })).not.toContain("odo-open");
  });
  it("asks for the 30 June reading from 16 June", () => {
    expect(ids("2027-06-16")).toContain("odo-close");
    expect(ids("2027-06-15")).not.toContain("odo-close");
    const rows = [{ fyLabel: "2026-27", odoOpen: 1, odoClose: 9 }];
    expect(ids("2027-06-20", { fyOdometers: rows })).not.toContain("odo-close");
  });
  it("still asks for last year's closing reading until 31 October", () => {
    expect(ids("2026-10-31")).toContain("odo-close");
    expect(ids("2026-11-01")).not.toContain("odo-close");
  });
});

describe("car acquired recently", () => {
  it("skips readings for days before the purchase date", () => {
    expect(ids("2026-08-20", { vehicleSince: "2026-08-15" })).not.toContain("odo-close");
    expect(ids("2026-08-20", { vehicleSince: "2026-08-15" })).not.toContain("odo-open");
    expect(ids("2026-08-20", { vehicleSince: "2026-01-15" })).toContain("odo-close");
  });
  it("a saved prior-year closing reading clears the late reminder", () => {
    const rows = [{ fyLabel: "2025-26", odoOpen: 1, odoClose: 9 }];
    expect(ids("2026-08-20", { fyOdometers: rows })).not.toContain("odo-close");
  });
});

describe("car limit reminder", () => {
  it("fires when the current FY has no configured limit", () => {
    expect(ids("2027-07-02", { carLimitConfigured: false })).toContain("car-limit");
    expect(ids("2027-07-02")).not.toContain("car-limit");
  });
});

describe("BAS due date reminder", () => {
  it("shows in the 28 days before the due date for the quarter just ended", () => {
    const r = buildReminders({ ...base, today: "2026-10-01" }).find((x) => x.id === "bas-due");
    expect(r?.text).toContain("Q1 2026-27");
    expect(r?.text).toContain("2026-10-28");
    expect(ids("2026-10-28")).toContain("bas-due");
    expect(ids("2026-10-29")).not.toContain("bas-due");
    expect(ids("2026-09-30")).not.toContain("bas-due");
  });
  it("Q4 is due 28 July of the next FY", () => {
    const r = buildReminders({ ...base, today: "2026-07-05" }).find((x) => x.id === "bas-due");
    expect(r?.text).toContain("Q4 2025-26");
    expect(r?.text).toContain("2026-07-28");
  });
  it("is skipped when not GST-registered", () => {
    expect(ids("2026-10-01", { gstRegistered: false })).not.toContain("bas-due");
  });
});

describe("reminders around the purchase date", () => {
  it("skips the closing reading when the car is acquired after that 30 June", () => {
    expect(ids("2027-06-20", { vehicleSince: "2027-07-15" })).not.toContain("odo-close");
  });
  it("skips the car limit warning for a car bought in an earlier FY", () => {
    expect(ids("2027-07-02", { carLimitConfigured: false, vehicleSince: "2025-03-01" })).not.toContain("car-limit");
    expect(ids("2027-07-02", { carLimitConfigured: false, vehicleSince: "2027-07-01" })).toContain("car-limit");
  });
});

describe("BAS reminder link", () => {
  it("opens the financial year of the quarter that is due", () => {
    const r = buildReminders({ ...base, today: "2026-07-05" }).find((x) => x.id === "bas-due");
    expect(r?.href).toBe("/reports?fy=2025-26");
  });
});
