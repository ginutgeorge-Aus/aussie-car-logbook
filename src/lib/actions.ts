"use server";

import { revalidatePath } from "next/cache";
import { parseVehicleForm, parseTripForm, parseLogbookPeriodForm, parseLogbookPeriodOdometerForm, parseLogbookPeriodNominatedFyForm, parseVehicleFyOdometerForm } from "@/lib/logbook/parse";
import { createLogbookPeriod, deleteLogbookPeriod, getLogbookPeriod, updateLogbookPeriodNominatedFy, updateLogbookPeriodOdometer } from "@/lib/data/logbookPeriod";
import { upsertVehicle } from "@/lib/data/vehicle";
import { upsertVehicleFyOdometer } from "@/lib/data/vehicleFyOdometer";
import { createTrip, updateTrip, deleteTrip } from "@/lib/data/trip";
import type { ActionResult } from "@/lib/logbook/types";
import { parseExpenseForm } from "@/lib/expenses/parse";
import { putReceipt } from "@/lib/data/receipts";
import { createExpense, updateExpense, deleteExpense, markTaxInvoiceHeld } from "@/lib/data/expense";
import { getVehicle } from "@/lib/data/vehicle";
import { parseSettingsForm } from "@/lib/settings/parse";
import { updateSettings } from "@/lib/data/settings";

/** Revalidates every page that reads trips, expenses or the vehicle. */
function revalidateAll(listPath: string): void {
  revalidatePath(listPath);
  revalidatePath("/");
  revalidatePath("/reports");
}

/** Normalises a thrown error into a failed ActionResult. */
function failure(e: unknown): ActionResult {
  return { ok: false, error: e instanceof Error ? e.message : "Something went wrong." };
}

/** Reads the row id posted by a delete form, or null if it is not an integer. */
function idFrom(fd: FormData): number | null {
  const id = Number(fd.get("id"));
  return Number.isInteger(id) && id > 0 ? id : null;
}

export async function saveVehicleAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const parsed = parseVehicleForm(fd);
  if (!parsed.ok) return { ok: false, fieldErrors: parsed.fieldErrors };
  try {
    await upsertVehicle(parsed.value);
  } catch (e) {
    return failure(e);
  }
  revalidateAll("/vehicle");
  return { ok: true, saved: true };
}

/** Saves the start/end-of-year odometer readings for one FY (replaces that FY's saved readings). */
export async function saveVehicleFyOdometerAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const parsed = parseVehicleFyOdometerForm(fd);
  if (!parsed.ok) return { ok: false, fieldErrors: parsed.fieldErrors };
  try {
    await upsertVehicleFyOdometer(parsed.value);
  } catch (e) {
    return failure(e);
  }
  revalidateAll("/vehicle");
  return { ok: true, saved: true };
}

/** Saves the GST-registered flag and ABN; revalidates every page that reads settings. */
export async function saveSettingsAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const parsed = parseSettingsForm(fd);
  if (!parsed.ok) return { ok: false, fieldErrors: parsed.fieldErrors };
  try {
    await updateSettings(parsed.value);
  } catch (e) {
    return failure(e);
  }
  revalidateAll("/settings");
  return { ok: true, saved: true };
}

export async function createTripAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const parsed = parseTripForm(fd);
  if (!parsed.ok) return { ok: false, fieldErrors: parsed.fieldErrors };
  try {
    await createTrip(parsed.value);
  } catch (e) {
    return failure(e);
  }
  revalidateAll("/trips");
  return { ok: true };
}

export async function updateTripAction(id: number, _prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const parsed = parseTripForm(fd);
  if (!parsed.ok) return { ok: false, fieldErrors: parsed.fieldErrors };
  try {
    await updateTrip(id, parsed.value);
  } catch (e) {
    return failure(e);
  }
  revalidateAll("/trips");
  return { ok: true };
}

export async function deleteTripAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const id = idFrom(fd);
  if (id === null) return { ok: false, error: "Invalid trip." };
  try {
    await deleteTrip(id);
  } catch (e) {
    return failure(e);
  }
  revalidateAll("/trips");
  return { ok: true };
}

/** Creates a logbook period (≥12 weeks) for the current vehicle. */
export async function createLogbookPeriodAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const parsed = parseLogbookPeriodForm(fd);
  if (!parsed.ok) return { ok: false, fieldErrors: parsed.fieldErrors };
  try {
    await createLogbookPeriod(parsed.value);
  } catch (e) {
    return failure(e);
  }
  revalidateAll("/trips");
  return { ok: true };
}

/** Sets the start/end odometer readings on the existing logbook period whose id is posted. */
export async function updateLogbookPeriodOdometerAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const id = idFrom(fd);
  if (id === null) return { ok: false, error: "Invalid logbook period." };
  const parsed = parseLogbookPeriodOdometerForm(fd);
  if (!parsed.ok) return { ok: false, fieldErrors: parsed.fieldErrors };
  try {
    await updateLogbookPeriodOdometer(id, parsed.value.odoStart, parsed.value.odoEnd);
  } catch (e) {
    return failure(e);
  }
  revalidateAll("/trips");
  return { ok: true, saved: true };
}

/** Sets the nominated FY on the existing logbook period whose id is posted (validated against the stored dates). */
export async function updateLogbookPeriodNominatedFyAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const id = idFrom(fd);
  if (id === null) return { ok: false, error: "Invalid logbook period." };
  try {
    const period = await getLogbookPeriod(id);
    if (!period) return { ok: false, error: "Logbook period not found." };
    const parsed = parseLogbookPeriodNominatedFyForm(fd, period.startDate, period.endDate);
    if (!parsed.ok) return { ok: false, fieldErrors: parsed.fieldErrors };
    await updateLogbookPeriodNominatedFy(id, parsed.value.nominatedFy);
  } catch (e) {
    return failure(e);
  }
  revalidateAll("/trips");
  return { ok: true, saved: true };
}

/** Deletes the logbook period whose id is posted by the delete form. */
export async function deleteLogbookPeriodAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const id = idFrom(fd);
  if (id === null) return { ok: false, error: "Invalid logbook period." };
  try {
    await deleteLogbookPeriod(id);
  } catch (e) {
    return failure(e);
  }
  revalidateAll("/trips");
  return { ok: true };
}

function fileFrom(fd: FormData): File | null {
  const f = fd.get("receipt");
  return f instanceof File && f.size > 0 ? f : null;
}

export async function createExpenseAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const parsed = parseExpenseForm(fd);
  if (!parsed.ok) return { ok: false, fieldErrors: parsed.fieldErrors };
  try {
    const file = fileFrom(fd);
    let receiptKey: string | null = null;
    if (file) {
      const vehicle = await getVehicle();
      if (!vehicle) return { ok: false, error: "No vehicle set up yet." };
      receiptKey = await putReceipt(vehicle.id, file, {
        date: parsed.value.date,
        category: parsed.value.category,
        amountInclCents: parsed.value.amountInclCents,
      });
    }
    await createExpense(parsed.value, receiptKey);
  } catch (e) {
    return failure(e);
  }
  revalidateAll("/expenses");
  return { ok: true };
}

export async function updateExpenseAction(id: number, _prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const parsed = parseExpenseForm(fd);
  if (!parsed.ok) return { ok: false, fieldErrors: parsed.fieldErrors };
  try {
    const file = fileFrom(fd);
    let receiptKey: string | undefined = undefined; // undefined = keep existing
    if (file) {
      const vehicle = await getVehicle();
      if (!vehicle) return { ok: false, error: "No vehicle set up yet." };
      receiptKey = await putReceipt(vehicle.id, file, {
        date: parsed.value.date,
        category: parsed.value.category,
        amountInclCents: parsed.value.amountInclCents,
      });
    }
    await updateExpense(id, parsed.value, receiptKey);
  } catch (e) {
    return failure(e);
  }
  revalidateAll("/expenses");
  return { ok: true };
}

/**
 * Marks "tax invoice held" on every expense id posted (repeated `id` fields).
 * Used by the fix list for one row or all rows; ids are capped to keep the D1 query small.
 */
export async function markTaxInvoiceHeldAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const ids = fd.getAll("id").map(Number).filter((n) => Number.isInteger(n) && n > 0);
  if (ids.length === 0 || ids.length > 90) return { ok: false, error: "Invalid expense selection." };
  try {
    await markTaxInvoiceHeld(ids);
  } catch (e) {
    return failure(e);
  }
  revalidateAll("/expenses");
  return { ok: true };
}

export async function deleteExpenseAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const id = idFrom(fd);
  if (id === null) return { ok: false, error: "Invalid expense." };
  try {
    await deleteExpense(id);
  } catch (e) {
    return failure(e);
  }
  revalidateAll("/expenses");
  return { ok: true };
}
