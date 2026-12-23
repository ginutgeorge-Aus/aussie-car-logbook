import { financialYear } from "@/lib/tax";
import type { VehicleFyOdometerRow } from "@/lib/logbook/types";

export type Reminder = { id: string; text: string; href?: string };

/** Days of warning before a date-driven reminder (closing odometer, BAS due date). */
const LEAD_DAYS = 14;

 * Quarterly BAS lodgment due dates (month-day): Jul–Sep 28 Oct, Oct–Dec 28 Feb, Jan–Mar 28 Apr, Apr–Jun 28 Jul.
 * Quarterly BAS lodgment due dates (month-day), 28 days after each quarter ends.
 * Source: https://www.ato.gov.au/businesses-and-organisations/preparing-lodging-and-paying/business-activity-statements-bas/due-dates-for-lodging-and-paying-your-bas
 * Dates assume self-lodgment; a tax agent may get extra time.
 */
const BAS_DUE: { month: number; day: number; label: string }[] = [
  { month: 2, day: 28, label: "Oct–Dec" },
  { month: 4, day: 28, label: "Jan–Mar" },
  { month: 7, day: 28, label: "Apr–Jun" },
  { month: 10, day: 28, label: "Jul–Sep" },
];

function daysBetween(fromISO: string, toISO: string): number {
  return Math.round((Date.parse(toISO + "T00:00:00Z") - Date.parse(fromISO + "T00:00:00Z")) / 86_400_000);
}

/**
 * Yearly nudges for today's date. Pure: the caller passes "today".
 * - 16–30 Jun: record the closing odometer (30 Jun) if not saved.
 * - 1–31 Jul: record the opening odometer (1 Jul) if not saved; re-check the car limit.
 * - Up to 14 days before a BAS due date (GST-registered only).
 */
export function yearlyReminders(input: {
  today: string;
  fyOdometers: Pick<VehicleFyOdometerRow, "fyLabel" | "odoOpen" | "odoClose">[];
  gstRegistered: boolean;
}): Reminder[] {
  const { today, fyOdometers, gstRegistered } = input;
  const out: Reminder[] = [];
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const fy = financialYear(today);
  const row = fyOdometers.find((r) => r.fyLabel === fy.label);

  const daysToEnd = daysBetween(today, fy.endISO);
  if (daysToEnd >= 0 && daysToEnd <= LEAD_DAYS && row?.odoClose == null) {
    out.push({
      id: "odo-close",
      text: `Take your odometer reading on 30 June (${daysToEnd === 0 ? "today" : `in ${daysToEnd} day${daysToEnd === 1 ? "" : "s"}`}) and save it for FY ${fy.label}.`,
      href: "/vehicle",
    });
  }
  if (month === 7 && row?.odoOpen == null) {
    out.push({ id: "odo-open", text: `New income year: save your 1 July odometer reading for FY ${fy.label}.`, href: "/vehicle" });
  }
  if (month === 7) {
    out.push({
      id: "car-limit",
      text: "New income year: check the ATO car limit for this year and update the app if it has changed.",
    });
  }
  if (gstRegistered) {
    for (const due of BAS_DUE) {
      for (const y of [year, year + 1]) {
        const dueISO = `${y}-${String(due.month).padStart(2, "0")}-${due.day}`;
        const d = daysBetween(today, dueISO);
        if (d >= 0 && d <= LEAD_DAYS) {
          out.push({
            id: `bas-${dueISO}`,
            text: `BAS for ${due.label} is due ${due.day} ${["", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][due.month]} (${d === 0 ? "today" : `in ${d} day${d === 1 ? "" : "s"}`}).`,
            href: "/reports",
          });
        }
      }
    }
  }
  return out;
}
