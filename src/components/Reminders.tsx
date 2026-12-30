import Link from "next/link";
import type { Reminder } from "@/lib/reminders/build";

/**
 * Dashboard banners for time-based reminders (odometer readings, car limit, BAS due date).
 * Renders nothing when the list is empty.
 */
export function Reminders({ items }: Readonly<{ items: Reminder[] }>) {
  if (items.length === 0) return null;
  return (
    <section aria-label="Reminders" className="md:col-span-full flex flex-col gap-2">
      {items.map((r) => (
        <p key={r.id} className="rounded-xl border border-accent bg-surface px-4 py-3 text-sm text-ink">
          {r.text}
          {r.href ? (
            <>
              {" "}
              <Link href={r.href} className="font-medium text-accent-ink underline">
                Open
              </Link>
            </>
          ) : null}
        </p>
      ))}
    </section>
  );
}
