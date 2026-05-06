import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { formatDateHeading, formatMoney } from "@/lib/format";
import type { Expense, ExpenseSplit, Person } from "@/lib/types";
import { deleteExpense } from "./actions";

export const dynamic = "force-dynamic";

type ExpenseWithSplits = Expense & { expense_splits: ExpenseSplit[] };

export default async function ExpensesPage() {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("expenses")
    .select("*, expense_splits(*)")
    .order("spent_on", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-12">
        <p className="text-rose-600">Failed to load expenses: {error.message}</p>
      </main>
    );
  }

  const expenses = (data ?? []) as ExpenseWithSplits[];

  // Group by spent_on. Insertion order = sort order (recent dates first).
  const groups = new Map<string, ExpenseWithSplits[]>();
  for (const e of expenses) {
    const list = groups.get(e.spent_on);
    if (list) list.push(e);
    else groups.set(e.spent_on, [e]);
  }

  return (
    <main className="mx-auto max-w-3xl px-6 py-12 space-y-8">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Expenses</h1>
          <p className="text-sm opacity-70 mt-1">
            {expenses.length} bill{expenses.length === 1 ? "" : "s"} across{" "}
            {groups.size} day{groups.size === 1 ? "" : "s"}.
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href="/"
            className="rounded-md border border-black/15 dark:border-white/15 px-3 py-2 text-sm hover:bg-black/5 dark:hover:bg-white/5"
          >
            Balances
          </Link>
          <Link
            href="/expenses/new"
            className="rounded-md bg-emerald-600 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-700"
          >
            + Add expense
          </Link>
        </div>
      </header>

      {expenses.length === 0 ? (
        <p className="opacity-70 text-sm">
          No expenses yet. Click <strong>Add expense</strong> to log the first
          one.
        </p>
      ) : (
        <div className="space-y-8">
          {Array.from(groups.entries()).map(([date, list]) => {
            const dailyTotal = list.reduce(
              (sum, e) => sum + Number(e.amount),
              0,
            );
            return (
              <section key={date}>
                <div className="flex items-baseline justify-between mb-3 pb-2 border-b border-black/10 dark:border-white/10">
                  <h2 className="text-base font-semibold">
                    {formatDateHeading(date)}
                  </h2>
                  <span className="text-xs opacity-70 tabular-nums">
                    {list.length} bill{list.length === 1 ? "" : "s"} ·{" "}
                    {formatMoney(dailyTotal)}
                  </span>
                </div>
                <ul className="space-y-3">
                  {list.map((e) => {
                    const participants = e.expense_splits
                      .map((s) => s.person as Person)
                      .sort();
                    return (
                      <li
                        key={e.id}
                        className="rounded-lg border border-black/10 dark:border-white/10 p-4"
                      >
                        <div className="flex items-start justify-between gap-4">
                          <div>
                            <div className="font-medium">{e.description}</div>
                            <div className="text-xs opacity-70 mt-0.5">
                              paid by <strong>{e.paid_by}</strong>
                              {e.category ? ` · ${e.category}` : ""}
                            </div>
                            <div className="text-xs opacity-70 mt-1">
                              Split between: {participants.join(", ")}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="font-semibold tabular-nums">
                              {formatMoney(Number(e.amount))}
                            </div>
                            <div className="mt-2 flex gap-2 justify-end">
                              <Link
                                href={`/expenses/${e.id}/edit`}
                                className="text-xs rounded border border-black/15 dark:border-white/15 px-2 py-1 hover:bg-black/5 dark:hover:bg-white/5"
                              >
                                Edit
                              </Link>
                              <form
                                action={async () => {
                                  "use server";
                                  await deleteExpense(e.id);
                                }}
                              >
                                <button
                                  type="submit"
                                  className="text-xs rounded border border-rose-500/40 text-rose-600 px-2 py-1 hover:bg-rose-500/10"
                                >
                                  Delete
                                </button>
                              </form>
                            </div>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </main>
  );
}
