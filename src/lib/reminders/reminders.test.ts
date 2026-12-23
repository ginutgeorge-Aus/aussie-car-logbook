import { expect, test } from "vitest";
import { yearlyReminders } from "@/lib/reminders/reminders";

const ids = (today: string, fyOdometers: { fyLabel: string; odoOpen: number | null; odoClose: number | null }[] = [], gstRegistered = false) =>
  yearlyReminders({ today, fyOdometers, gstRegistered }).map((r) => r.id);

test("nothing mid-year", () => {
  expect(ids("2026-03-01")).toEqual([]);
});

test("closing odometer reminder in the last two weeks of June, until saved", () => {
  expect(ids("2026-06-16")).toEqual(["odo-close"]);
  expect(ids("2026-06-15")).toEqual([]);
  expect(ids("2026-06-30")).toEqual(["odo-close"]);
  expect(ids("2026-06-30", [{ fyLabel: "2025-26", odoOpen: null, odoClose: 9 }])).toEqual([]);
});

test("July: opening odometer (until saved) and car-limit re-check", () => {
  expect(ids("2026-07-01")).toEqual(["odo-open", "car-limit"]);
  expect(ids("2026-07-10", [{ fyLabel: "2026-27", odoOpen: 5, odoClose: null }])).toEqual(["car-limit"]);
  expect(ids("2026-08-01")).toEqual([]);
});

test("BAS due-date reminder only for GST-registered, within 14 days", () => {
  expect(ids("2026-10-20", [], false)).toEqual([]);
  expect(ids("2026-10-20", [], true)).toEqual(["bas-2026-10-28"]);
  expect(ids("2026-10-13", [], true)).toEqual([]);
  expect(ids("2026-10-29", [], true)).toEqual([]);
  expect(ids("2026-12-30", [], true)).toEqual([]);
  expect(ids("2027-02-20", [], true)).toEqual(["bas-2027-02-28"]);
});

test("Jan–Mar BAS is due 28 April", () => {
  expect(ids("2027-04-20", [], true)).toEqual(["bas-2027-04-28"]);
  expect(ids("2027-05-20", [], true)).toEqual([]);
});
