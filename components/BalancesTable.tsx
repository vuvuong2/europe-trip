"use client";

// ============================================================================
// BalancesTable
// ----------------------------------------------------------------------------
// Client wrapper around the home-page Balances list. Each row is clickable;
// clicking expands an inner panel that lists every expense the person
// participates in, lazy-loaded on first open and cached in component state.
// ============================================================================
import { Fragment, useCallback, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { formatDateHeading, formatMoney } from "@/lib/format";
import {
  fetchExpensesForPerson,
} from "@/lib/queries/personExpenses";
import type { Balance, Person, PersonExpenseShare } from "@/lib/types";

type RowState = {
  open: boolean;
  loading: boolean;
  data: PersonExpenseShare[] | null;
  error: string | null;
};

type RowsState = Record<Person, RowState>;

const initialRow = (): RowState => ({
  open: false,
  loading: false,
  data: null,
  error: null,
});

const initRows = (balances: Balance[]): RowsState =>
  balances.reduce((acc, b) => {
    acc[b.person] = initialRow();
    return acc;
  }, {} as RowsState);

export default function BalancesTable({ balances }: { balances: Balance[] }) {
  const [rows, setRows] = useState<RowsState>(() => initRows(balances));

  const loadFor = useCallback(async (person: Person) => {
    setRows((r) => ({
      ...r,
      [person]: { ...r[person], loading: true, error: null },
    }));
    try {
      const data = await fetchExpensesForPerson(person);
      setRows((r) => ({
        ...r,
        [person]: { ...r[person], loading: false, data },
      }));
    } catch (e) {
      const message =
        e instanceof Error ? e.message : "Failed to load expenses.";
      setRows((r) => ({
        ...r,
        [person]: { ...r[person], loading: false, error: message },
      }));
    }
  }, []);

  const toggle = useCallback(
    (person: Person) => {
      setRows((r) => ({
        ...r,
        [person]: { ...r[person], open: !r[person].open },
      }));
      const cur = rows[person];
      // Fire the fetch only the first time this row is opened.
      const willOpen = !cur.open;
      if (willOpen && cur.data === null && !cur.loading) {
        void loadFor(person);
      }
    },
    [rows, loadFor],
  );

  const onRowKeyDown = (e: KeyboardEvent<HTMLTableRowElement>, person: Person) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      toggle(person);
    }
  };

  return (
    <div className="overflow-x-auto rounded-lg border border-black/10 dark:border-white/10">
      <table className="w-full min-w-[520px] text-sm">
        <thead className="bg-black/5 dark:bg-white/5">
          <tr>
            <th className="px-4 py-2 text-left whitespace-nowrap">Person</th>
            <th className="px-4 py-2 text-right whitespace-nowrap">Paid</th>
            <th className="px-4 py-2 text-right whitespace-nowrap">Owed</th>
            <th className="px-4 py-2 text-right whitespace-nowrap">Balance</th>
          </tr>
        </thead>
        <tbody>
          {balances.map((b) => {
            const s = rows[b.person] ?? initialRow();
            const balanceNum = Number(b.balance);
            return (
              <Fragment key={b.person}>
                <tr
                  role="button"
                  tabIndex={0}
                  aria-expanded={s.open}
                  aria-controls={`balance-panel-${b.person}`}
                  onClick={() => toggle(b.person)}
                  onKeyDown={(e) => onRowKeyDown(e, b.person)}
                  className={
                    "cursor-pointer select-none border-t border-black/10 dark:border-white/10 " +
                    "hover:bg-black/[0.04] dark:hover:bg-white/[0.05] " +
                    "focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60"
                  }
                >
                  <td className="px-4 py-2 whitespace-nowrap">
                    <span
                      aria-hidden="true"
                      className="inline-block w-3 mr-1 opacity-60"
                    >
                      {s.open ? "▾" : "▸"}
                    </span>
                    {b.person}
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums whitespace-nowrap">
                    {formatMoney(Number(b.paid))}
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums whitespace-nowrap">
                    {formatMoney(Number(b.owed))}
                  </td>
                  <td
                    className={
                      "px-4 py-2 text-right tabular-nums whitespace-nowrap font-medium " +
                      (balanceNum > 0
                        ? "text-emerald-600"
                        : balanceNum < 0
                          ? "text-rose-600"
                          : "")
                    }
                  >
                    {formatMoney(balanceNum)}
                  </td>
                </tr>
                {s.open && (
                  <tr
                    id={`balance-panel-${b.person}`}
                    className="bg-black/[0.02] dark:bg-white/[0.03]"
                  >
                    <td colSpan={4} className="px-4 py-3">
                      <ExpansionBody
                        state={s}
                        person={b.person}
                        owedTotal={Number(b.owed)}
                        onRetry={() => loadFor(b.person)}
                      />
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// ----------------------------------------------------------------------------
function ExpansionBody({
  state,
  person,
  owedTotal,
  onRetry,
}: {
  state: RowState;
  person: Person;
  owedTotal: number;
  onRetry: () => void;
}) {
  if (state.loading) {
    return (
      <p className="text-sm opacity-70" aria-live="polite">
        Loading {person}&apos;s expenses…
      </p>
    );
  }

  if (state.error) {
    return (
      <div className="text-sm" aria-live="polite">
        <p className="text-rose-600">Couldn&apos;t load: {state.error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-1 rounded-md border border-black/15 dark:border-white/15 px-2 py-1 text-xs hover:bg-black/5 dark:hover:bg-white/5"
        >
          Retry
        </button>
      </div>
    );
  }

  const data = state.data ?? [];
  if (data.length === 0) {
    return (
      <p className="text-sm opacity-70" aria-live="polite">
        No expenses for {person} yet.
      </p>
    );
  }

  const computedTotal = data.reduce((sum, r) => sum + r.share_amount, 0);
  const drift = Math.abs(computedTotal - owedTotal);

  return (
    <div aria-live="polite">
      <ul className="divide-y divide-black/5 dark:divide-white/10">
        {data.map((row) => (
          <li
            key={row.expense_id}
            className="flex items-baseline gap-3 py-1.5 text-sm"
          >
            <span className="w-32 shrink-0 opacity-70 tabular-nums">
              {formatDateHeading(row.spent_on)}
            </span>
            <Link
              href={`/expenses/${row.expense_id}/edit`}
              className="flex-1 truncate hover:underline"
              onClick={(e) => e.stopPropagation()}
            >
              {row.description}
            </Link>
            <span className="shrink-0 text-xs opacity-60">
              paid by {row.paid_by}
            </span>
            <span className="w-32 shrink-0 text-right tabular-nums font-medium">
              {formatMoney(row.share_amount)}
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex items-center justify-between border-t border-black/10 dark:border-white/10 pt-2 text-sm">
        <span className="opacity-70">
          {data.length} expense{data.length === 1 ? "" : "s"}
        </span>
        <span className="tabular-nums font-medium">
          Total: {formatMoney(computedTotal)}
        </span>
      </div>
      {drift > 0.01 && (
        <p className="mt-1 text-xs text-amber-600">
          ⚠ Computed total ({formatMoney(computedTotal)}) doesn&apos;t match the
          Owed column ({formatMoney(owedTotal)}).
        </p>
      )}
    </div>
  );
}
