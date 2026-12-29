import { basDueDate, financialYear, fyQuarters } from "@/lib/tax/dates";
import { missingFyOdometers } from "@/lib/logbook/compute";
import type { VehicleFyOdometerRow } from "@/lib/logbook/types";

/** One dashboard reminder banner. */
export type Reminder = {
  /** Stable key: "odo-open" | "odo-close" | "car-limit" | "bas-due". */
  id: string;
  text: string;
  /** In-app page that fixes it, if any. */
  href?: string;
};

/** Whole days from ISO date `a` to ISO date `b` (negative when `b` is earlier). */
function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
}

/**
 * Time-based reminders for the dashboard: the 1 July and 30 June odometer
 * readings the ATO wants for a logbook year, a missing ATO car limit for the
 * current FY (updated each July), and the quarterly BAS due date. Pure: the
 * caller passes today's date (Australia/Sydney) and the facts it knows.
 *
 * - Opening reading: 1 Jul–31 Aug of the FY, while missing.
 * - Closing reading: from 16 Jun until 30 Jun, then for the FY just ended until 31 Oct, while missing.
 * - Car limit: the current FY has no configured limit and the car was bought in it (or the date is unknown).
 * - BAS: GST-registered only; within 28 days before the due date of the quarter that just ended.
 *
 * @param input today (ISO), the saved FY odometer rows, whether the current FY's car limit is configured, and GST registration.
 * @returns reminders in display order (empty when nothing is due).
 */
export function buildReminders(input: {
  today: string;
  fyOdometers: Pick<VehicleFyOdometerRow, "fyLabel" | "odoOpen" | "odoClose">[];
  carLimitConfigured: boolean;
  gstRegistered: boolean;
  /** ISO date the car was acquired (null/omitted when unknown); suppresses readings for days before it. */
  vehicleSince?: string | null;
}): Reminder[] {
  const { today, fyOdometers, carLimitConfigured, gstRegistered, vehicleSince } = input;
  const out: Reminder[] = [];
  const fy = financialYear(today);
  const prevFyLabel = financialYear(`${Number(fy.startISO.slice(0, 4)) - 1}-07-01`).label;
  const vehicleHref = "/vehicle";

  // A car bought after 1 July has no 1 July reading; one bought on/after 1 July has no prior-year 30 June reading.
  const heldAtStart = !vehicleSince || vehicleSince <= fy.startISO;
  const heldAtPrevEnd = !vehicleSince || vehicleSince < fy.startISO;

  if (heldAtStart && today <= `${fy.startISO.slice(0, 4)}-08-31` && missingFyOdometers(fyOdometers, fy.label, today).open) {
    out.push({
      id: "odo-open",
      text: `It's a new financial year. Note your odometer reading as at 1 July (FY ${fy.label}); the ATO wants it for your logbook.`,
      href: vehicleHref,
    });
  }

  const closeSoon =
    (!vehicleSince || vehicleSince <= fy.endISO) &&
    today >= `${fy.endISO.slice(0, 4)}-06-16` &&
    fyOdometers.find((r) => r.fyLabel === fy.label)?.odoClose == null;
  const closeLate = heldAtPrevEnd && today <= `${fy.startISO.slice(0, 4)}-10-31` && missingFyOdometers(fyOdometers, prevFyLabel, today).close;
  if (closeSoon) {
    out.push({
      id: "odo-close",
      text: `The financial year ends on 30 June. Note your odometer reading on that day (FY ${fy.label}).`,
      href: vehicleHref,
    });
  } else if (closeLate) {
    out.push({
      id: "odo-close",
      text: `Your odometer reading at 30 June (end of FY ${prevFyLabel}) isn't recorded. Add it before you lodge your tax return (read it off a service record or photo if you missed the day).`,
      href: vehicleHref,
    });
  }

  // The car limit only matters in the FY the car was bought (unknown date: warn anyway).
  if (!carLimitConfigured && (!vehicleSince || vehicleSince >= fy.startISO)) {
    out.push({
      id: "car-limit",
      text: `The ATO car limit for FY ${fy.label} isn't in this app yet, so the car purchase credit and depreciation can't be worked out. Update to the latest release.`,
    });
  }

  if (gstRegistered) {
    const candidates = [prevFyLabel, fy.label].flatMap((label) =>
      fyQuarters(label).map((q) => ({ fyLabel: label, label: q.label, endISO: q.endISO, due: basDueDate(label, q.quarter) })),
    );
    const next = candidates.find((q) => q.endISO < today && daysBetween(today, q.due) >= 0 && daysBetween(today, q.due) <= 28);
    if (next) {
      out.push({
        id: "bas-due",
        text: `Your BAS for ${next.label} is due ${next.due}. Check the figures on Reports.`,
        href: `/reports?fy=${next.fyLabel}`,
      });
    }
  }

  return out;
}
