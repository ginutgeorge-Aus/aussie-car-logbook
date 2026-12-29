import Link from "next/link";
import { getVehicle } from "@/lib/data/vehicle";
import { listExpenses } from "@/lib/data/expense";
import { getSettings } from "@/lib/data/settings";
import { ExpenseForm } from "@/components/ExpenseForm";
import { ExpenseRow } from "@/components/ExpenseRow";
import { MarkInvoiceHeldForm } from "@/components/MarkInvoiceHeldForm";
import { EmptyState, NeedsVehicle, PageHeader, btnSecondary, cardCls, pageCls } from "@/components/ui";
import { formatMoney } from "@/lib/format";
import { MAX_BULK_IDS, needsTaxInvoice } from "@/lib/expenses/needs-invoice";
import { TAX_INVOICE_THRESHOLD_CENTS } from "@/lib/tax";

export const dynamic = "force-dynamic";

/** Empty state for the full list or the needs-invoice fix list. */
function NoExpenses({ fixList }: Readonly<{ fixList: boolean }>) {
  return fixList ? (
    <EmptyState title="Nothing to fix" body="No expense needs a tax invoice to release its GST credit." />
  ) : (
    <EmptyState title="No expenses yet" body="Scan a fuel or service receipt above — the details fill in for you to check." />
  );
}

/** All / needs-invoice filter links, plus the bulk "invoice held" button on the fix list. */
function ExpenseFilters({ fixList, missingIds }: Readonly<{ fixList: boolean; missingIds: number[] }>) {
  const count = missingIds.length;
  return (
    <nav aria-label="Filter expenses" className="flex flex-wrap items-center gap-3 text-sm">
      <Link href="/expenses" aria-current={fixList ? undefined : "page"} className={fixList ? "underline" : "font-medium"}>All</Link>
      <Link href="/expenses?filter=needs-invoice" aria-current={fixList ? "page" : undefined} className={fixList ? "font-medium" : "underline"}>
        Over {formatMoney(TAX_INVOICE_THRESHOLD_CENTS)} without tax invoice ({count})
      </Link>
      {fixList && count > 0 && count <= MAX_BULK_IDS ? (
        <MarkInvoiceHeldForm
          ids={missingIds}
          label={`Mark all ${count} as invoice held`}
          className={btnSecondary}
          confirmMessage={`Record a tax invoice as held for all ${count} expenses? Only do this if you really have the invoices.`}
        />
      ) : null}
    </nav>
  );
}

/**
 * Expenses: add/scan form, then every expense as cards (phone) / table (desktop).
 * `?filter=needs-invoice` shows only expenses whose GST credit is held back (the
 * fix list the BAS report links to), with a bulk "invoice held" action.
 */
export default async function ExpensesPage({ searchParams }: PageProps<"/expenses">) {
  const vehicle = await getVehicle();
  if (!vehicle) return <NeedsVehicle />;

  const sp = await searchParams;
  // Not GST-registered: no BAS credits, so nothing is held back (matches the Reports page).
  const [all, { gstRegistered }] = await Promise.all([listExpenses(), getSettings()]);
  const fixList = gstRegistered && sp.filter === "needs-invoice";
  const missing = gstRegistered ? all.filter(needsTaxInvoice) : [];
  const expenses = fixList ? missing : all;

  return (
    <main className={`${pageCls} flex flex-col gap-5`}>
      <PageHeader title="Expenses" />
      <ExpenseForm />
      {gstRegistered ? <ExpenseFilters fixList={fixList} missingIds={missing.map((e) => e.id)} /> : null}
      {expenses.length === 0 ? (
        <NoExpenses fixList={fixList} />
      ) : (
        <section aria-label="Expenses">
          <ul className="md:hidden">
            {expenses.map((e) => <ExpenseRow key={e.id} expense={e} variant="card" gstRegistered={gstRegistered} />)}
          </ul>
          <div className={`${cardCls} hidden md:block overflow-x-auto py-2`}>
            <table className="w-full min-w-190 border-collapse text-[15px]">
              <thead>
                <tr className="text-left text-xs uppercase tracking-[0.05em] text-muted">
                  <th className="border-b border-line px-5 py-2.5 font-medium">Date</th>
                  <th className="border-b border-line px-3 py-2.5 font-medium">Category</th>
                  <th className="border-b border-line px-3 py-2.5 font-medium">Vendor</th>
                  <th className="border-b border-line px-3 py-2.5 font-medium text-right">Amount</th>
                  <th className="border-b border-line px-3 py-2.5 font-medium text-right">GST</th>
                  <th className="border-b border-line px-3 py-2.5 font-medium">Receipt</th>
                  <th className="border-b border-line px-3 py-2.5 font-medium"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {expenses.map((e) => <ExpenseRow key={e.id} expense={e} variant="row" gstRegistered={gstRegistered} />)}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </main>
  );
}
