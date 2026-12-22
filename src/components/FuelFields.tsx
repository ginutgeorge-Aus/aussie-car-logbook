"use client";

import { FieldError, useFieldErrors } from "@/components/FieldError";
import { inputCls, labelCls } from "@/components/ui";

/** Optional litres + odometer inputs, shown only for fuel expenses (feed the fuel stats). */
export function FuelFields({
  errors,
  litres,
  odometerKm,
  hidden = false,
}: {
  errors: Record<string, string>;
  litres?: string;
  odometerKm?: string;
  /** Keep mounted but out of sight and out of the submit, so typed values survive a category toggle. */
  hidden?: boolean;
}) {
  const fe = useFieldErrors(errors);
  return (
    <fieldset disabled={hidden} hidden={hidden} className="contents">
      <label className="flex flex-col gap-1.5">
        <span className={labelCls}>Litres (optional)</span>
        <input {...fe("litres").input} name="litres" type="number" step="0.001" min="0" inputMode="decimal" defaultValue={litres} className={`${inputCls} font-mono`} />
        <FieldError {...fe("litres").error} />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className={labelCls}>Odometer km (optional)</span>
        <input {...fe("odometerKm").input} name="odometerKm" type="number" step="1" min="0" inputMode="numeric" defaultValue={odometerKm} className={`${inputCls} font-mono`} />
        <FieldError {...fe("odometerKm").error} />
      </label>
    </fieldset>
  );
}
