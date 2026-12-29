"use client";

import { useEffect, useRef, useState } from "react";
import { createTripAction } from "@/lib/actions";
import { FormError } from "@/components/FieldError";
import { TripFields } from "@/components/TripFields";
import { useFormSubmit } from "@/components/useFormSubmit";
import { PlusIcon } from "@/components/icons";
import { btnPrimary, cardCls, eyebrowCls } from "@/components/ui";
import { carryOverOdo } from "@/lib/logbook/quickEntry";
import { todayIso } from "@/lib/today";

/** What the form needs to know about the previous trip to speed up entry. */
export type TripQuickEntry = {
  /** Odometer end of the last trip — becomes the next trip's start. */
  nextOdoStart?: number;
  /** Last trip to copy with "Repeat last trip"; null when there are no trips yet. */
  last: { purpose: string | null; isBusiness: boolean; km: number } | null;
  /** Remembered trip reasons, most recent first. */
  purposes: string[];
};

/**
 * Sets a named control's value on an uncontrolled form.
 * @param form the form element
 * @param name the control's `name`
 * @param value the value to set (checkbox: "1" = checked)
 */
function setField(form: HTMLFormElement, name: string, value: string | number | boolean): void {
  const el = form.elements.namedItem(name);
  if (!(el instanceof HTMLInputElement)) return;
  if (el.type === "checkbox") el.checked = Boolean(value);
  else el.value = String(value);
}

/**
 * "Log a trip" card. Resets after a successful add and confirms with a status line.
 * Quick entry: odometer start carries over from the last trip, reasons autocomplete
 * from past trips, and "Repeat last trip" copies the last trip's reason, type and distance.
 */
export function TripForm({ quick }: Readonly<{ quick: TripQuickEntry }>) {
  const [added, setAdded] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const autoEnd = useRef<string | undefined>(undefined);
  const { state, pending, onSubmit } = useFormSubmit(createTripAction, {
    onSuccess: (form) => {
      form.reset();
      autoEnd.current = undefined;
      setAdded(true);
    },
  });

  // Carry-over changed (a trip was saved, edited or deleted): refresh the odometer
  // fields only where the user hasn't typed their own value, so a half-typed trip survives.
  const prevOdo = useRef(quick.nextOdoStart);
  useEffect(() => {
    const form = formRef.current;
    const prev = prevOdo.current;
    prevOdo.current = quick.nextOdoStart;
    if (!form || quick.nextOdoStart === prev) return;
    const start = form.elements.namedItem("odoStart");
    const end = form.elements.namedItem("odoEnd");
    if (!(start instanceof HTMLInputElement) || !(end instanceof HTMLInputElement)) return;
    const next = carryOverOdo({ start: start.value, end: end.value }, prev, quick.nextOdoStart, autoEnd.current);
    if (autoEnd.current !== undefined && end.value === autoEnd.current) autoEnd.current = next.end;
    start.value = next.start;
    end.value = next.end;
  }, [quick.nextOdoStart]);
  const errs = state.ok ? {} : (state.fieldErrors ?? {});

  /** Fill the form from the last trip: same reason + type, odometer start carried over, same distance. */
  function repeatLast() {
    const form = formRef.current;
    const { last, nextOdoStart } = quick;
    if (!form || !last) return;
    setField(form, "date", todayIso());
    setField(form, "endDate", "");
    setField(form, "purpose", last.purpose ?? "");
    setField(form, "isBusiness", last.isBusiness);
    if (nextOdoStart !== undefined) {
      setField(form, "odoStart", nextOdoStart);
      setField(form, "odoEnd", nextOdoStart + last.km);
      autoEnd.current = String(nextOdoStart + last.km);
    }
    setAdded(false);
  }

  return (
    <section id="add-trip" aria-labelledby="add-trip-h" className={`${cardCls} scroll-mt-24 p-4 md:p-5`}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id="add-trip-h" className={eyebrowCls}>Log a trip</h2>
        {quick.last && (
          <button type="button" onClick={repeatLast} className="min-h-11 text-sm font-medium text-accent-ink underline">
            Repeat last trip
          </button>
        )}
      </div>
      <form ref={formRef} method="post" onSubmit={onSubmit} onInput={() => setAdded(false)} className="flex flex-col gap-3">
        <TripFields defaultDate={todayIso()} defaultOdoStart={quick.nextOdoStart} purposeListId="trip-purposes" errs={errs} />
        <datalist id="trip-purposes">
          {quick.purposes.map((p) => <option key={p} value={p} />)}
        </datalist>
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={pending} className={`${btnPrimary} w-full md:w-auto`}>
            <PlusIcon size={18} />
            {pending ? "Adding…" : "Add trip"}
          </button>
          <p role="status" className="text-sm text-success">{added && state.ok && !pending ? "Trip added." : ""}</p>
        </div>
        <FormError message={!state.ok ? state.error : null} />
      </form>
    </section>
  );
}
