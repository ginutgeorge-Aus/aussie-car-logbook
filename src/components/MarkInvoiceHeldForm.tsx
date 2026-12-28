"use client";

import { markTaxInvoiceHeldAction } from "@/lib/actions";
import { FormError } from "@/components/FieldError";
import { useFormSubmit } from "@/components/useFormSubmit";

/**
 * One-click "tax invoice held" for the given expense ids. Use only when the user
 * really holds the invoices — `confirmMessage` makes them confirm (bulk use).
 */
export function MarkInvoiceHeldForm({
  ids,
  label,
  className,
  confirmMessage,
}: Readonly<{
  ids: number[];
  label: string;
  className: string;
  confirmMessage?: string;
}>) {
  const { state, pending, onSubmit } = useFormSubmit(markTaxInvoiceHeldAction, { confirmMessage });
  return (
    <form method="post" onSubmit={onSubmit} className="flex flex-col items-end">
      {ids.map((id) => <input key={id} type="hidden" name="id" value={id} />)}
      <button type="submit" disabled={pending} className={className}>{pending ? "Saving…" : label}</button>
      <FormError message={!state.ok ? state.error : null} />
    </form>
  );
}
