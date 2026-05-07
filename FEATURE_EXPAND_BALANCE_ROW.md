# Feature: Expandable balance row (lazy-loaded breakdown)

## What we're adding

In the **Balances** section on the home page (`app/page.tsx`), each person's row
becomes clickable. Clicking it expands a sub-section underneath the row that lists every
expense the person participates in along with their share of that expense. The list is
**lazy-loaded** — the network call only fires the first time a given row is opened.
Subsequent open/close cycles just toggle visibility.

## UX shape

```
┌── Person ── Paid ────── Owed ────── Balance ─┐
│  Yen       70,228,199   16,204,046  +54M ▾   │   ← clickable row, ▾ chevron
│ ┌──────────────────────────────────────────┐ │
│ │ 2026-05-06  Khách sạn Harmbug  3,209,762 │ │   ← only this person's share
│ │ 2026-05-04  Khách sạn Stockholm 7,366,116│ │
│ │ 2026-04-28  Phở tình in Hamburg   623,100│ │
│ │ ...                                      │ │
│ │ Total share: 16,204,046 ₫                │ │   ← matches `owed` column
│ └──────────────────────────────────────────┘ │
│  Hai       13,195,848   ...               ▸  │
│  Tuan        ...                          ▸  │
└──────────────────────────────────────────────┘
```

- Chevron flips ▸ → ▾ to indicate state.
- While loading: render a 1-row skeleton ("Loading…") inside the expansion.
- Empty state (person never owed anything): "No expenses for this person."
- Error state: "Couldn't load — tap to retry."
- Keep the static "Suggested Settlements" section unchanged.

## Why this needs a refactor

`app/page.tsx` is currently a **Server Component** that renders the balances table as
plain HTML. Click-to-expand is interactive state, so the rows need to become a Client
Component. We'll keep the rest of the page server-rendered (initial balances + settlements
still arrive in the first SSR payload) and only client-ify the rows that need state.

## File changes

| Action | Path | Purpose |
|---|---|---|
| New | `components/BalancesTable.tsx` | Client Component holding the table + per-row state. Receives `balances: Balance[]` as a prop from the server. |
| New | `components/BalanceRow.tsx` (optional split) | One row + its expansion. Owns local state. Could also live inside `BalancesTable.tsx` to keep things in one file. |
| New | `lib/queries/personExpenses.ts` | Browser-side fetcher: returns `{ expense_id, description, spent_on, amount, share_amount }[]` for one person. Reused in tests. |
| Edit | `app/page.tsx` | Replace the inline `<table>` with `<BalancesTable balances={balances} />`. Server Component remains the data entry point. |
| Edit | `lib/types.ts` | Add `PersonExpenseShare` row type for the new query. |

No SQL migration is required for the basic version. An optional view (§5) makes the query
shorter and is a one-line migration if we want it.

## Data fetch

Two viable paths — pick A unless we need pagination later.

### A. Direct PostgREST query (simplest, no new SQL)

In `lib/queries/personExpenses.ts`:

```ts
import { createClient } from "@/lib/supabase/client";
import type { Person } from "@/lib/types";

export type PersonExpenseShare = {
  expense_id: string;
  description: string;
  spent_on: string;     // ISO date
  amount: number;       // expense total in VND
  share_amount: number; // this person's share
  paid_by: Person;
};

export async function fetchExpensesForPerson(
  person: Person,
): Promise<PersonExpenseShare[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("expense_splits")
    .select(
      "share_amount, expense_id, expenses!inner(description, spent_on, amount, paid_by)",
    )
    .eq("person", person)
    .order("spent_on", { foreignTable: "expenses", ascending: false });

  if (error) throw error;

  return (data ?? []).map((row: any) => ({
    expense_id: row.expense_id,
    share_amount: Number(row.share_amount),
    description: row.expenses.description,
    spent_on: row.expenses.spent_on,
    amount: Number(row.expenses.amount),
    paid_by: row.expenses.paid_by,
  }));
}
```

Why `expense_splits` first (not `expenses` first): the `person` filter lives on
`expense_splits`, and PostgREST will only return `expenses` rows whose splits matched.
`!inner` forces an inner join so we can sort by the joined `spent_on`.

RLS: existing policies are `using (true)` on both tables, so the publishable key works.

### B. Server-side helper view (cleaner SQL, optional)

If we want to keep the client query trivial:

```sql
-- supabase/migrations/2026XXXXXXXXXX_v_person_expense_shares.sql
create or replace view public.v_person_expense_shares as
select
    s.person,
    s.expense_id,
    s.share_amount,
    e.description,
    e.amount,
    e.spent_on,
    e.paid_by
from public.expense_splits s
join public.expenses e on e.id = s.expense_id;
```

Then the client just `from('v_person_expense_shares').select('*').eq('person', p)`.
Skip this for the first cut.

## Component sketch

```tsx
// components/BalancesTable.tsx
"use client";

import { useState, useTransition } from "react";
import { formatMoney } from "@/lib/format";
import type { Balance, Person } from "@/lib/types";
import { fetchExpensesForPerson, type PersonExpenseShare }
  from "@/lib/queries/personExpenses";

type RowState = {
  open: boolean;
  loading: boolean;
  data: PersonExpenseShare[] | null;
  error: string | null;
};

const initial = (): RowState =>
  ({ open: false, loading: false, data: null, error: null });

export default function BalancesTable({ balances }: { balances: Balance[] }) {
  // One state slot per person — keyed by enum so we don't lose state on re-render.
  const [rows, setRows] = useState<Record<Person, RowState>>(
    () => Object.fromEntries(balances.map((b) => [b.person, initial()])) as any,
  );

  const toggle = async (person: Person) => {
    const cur = rows[person];
    // 1. flip open immediately for snappy UI
    const nextOpen = !cur.open;
    setRows((r) => ({ ...r, [person]: { ...cur, open: nextOpen } }));
    // 2. fetch only on first open
    if (nextOpen && cur.data === null && !cur.loading) {
      setRows((r) => ({ ...r, [person]: { ...r[person], loading: true, error: null } }));
      try {
        const data = await fetchExpensesForPerson(person);
        setRows((r) => ({ ...r, [person]: { ...r[person], loading: false, data } }));
      } catch (e: any) {
        setRows((r) => ({
          ...r,
          [person]: { ...r[person], loading: false, error: e?.message ?? "Failed" },
        }));
      }
    }
  };

  return (
    <table className="w-full text-sm">
      {/* …thead unchanged… */}
      <tbody>
        {balances.map((b) => {
          const s = rows[b.person];
          return (
            <Fragment key={b.person}>
              <tr
                onClick={() => toggle(b.person)}
                className="cursor-pointer hover:bg-black/5 dark:hover:bg-white/5 border-t border-black/10 dark:border-white/10"
                aria-expanded={s.open}
              >
                <td className="px-4 py-2">
                  <span className="inline-block w-3 mr-1 opacity-60">{s.open ? "▾" : "▸"}</span>
                  {b.person}
                </td>
                {/* …paid / owed / balance… */}
              </tr>
              {s.open && (
                <tr className="bg-black/[0.02] dark:bg-white/[0.03]">
                  <td colSpan={4} className="px-4 py-3">
                    <ExpansionBody state={s} person={b.person} />
                  </td>
                </tr>
              )}
            </Fragment>
          );
        })}
      </tbody>
    </table>
  );
}
```

`ExpansionBody` renders the four states (loading / error / empty / list). The list is a
small inner table or `<ul>`:

```
2026-05-06  Khách sạn Harmbug ……………… 3,209,762 ₫   (paid by Yen)
2026-05-04  Khách sạn Stockholm ………… 7,366,116 ₫   (paid by Yen)
…
─────────────────────────────────────
                                       Total: 16,204,046 ₫
```

`Total` cross-checks against `b.owed` from the parent row — useful for catching bugs
during dev.

## State / caching strategy

- **Lazy**: fetch fires only on the first open, gated by `data === null && !loading`.
- **Sticky cache**: data stays in component state for the page's lifetime, so toggling
  open/close is instant after the first load.
- **Invalidation**: the cache lives in the client component instance. Navigating to
  `/expenses` and back triggers a fresh SSR (`force-dynamic` is set), which re-mounts the
  component — fine. We don't try to invalidate after a new expense is added; the user
  already gets fresh data via SSR on the next page load.
- **Loading flicker**: keep the chevron flipping immediately; the body shows a 1-line
  skeleton during the fetch (typically <200 ms).

## Accessibility

- Row `role="button"` + `tabIndex={0}` + Enter/Space handlers (or wrap the cell content in
  a `<button>` to get keyboard support for free, but that breaks table semantics — using
  `aria-expanded` on the `<tr>` is enough).
- Chevron is `aria-hidden`; expansion state is conveyed via `aria-expanded`.
- The expansion body gets `aria-live="polite"` so screen readers announce the loaded
  list.

## Edge cases

- Person with **paid > 0 but owed = 0** (e.g., shouldn't happen given the import, but
  schema-allowed): the expansion shows "No expenses owed."
- Person with **a 0 share row** (e.g., Yen on the Lego/H&M payer-only rows): include it,
  formatted as `0 ₫`. Useful for showing "this person was the payer but owes nothing."
- **Many expenses** (>200): currently we show all. Future enhancement: cap at first 50
  with a "Show more" footer.
- **Numbers don't reconcile**: if `sum(share_amount) ≠ b.owed`, that means the trigger
  let something through that shouldn't have. Surface a small `⚠ totals don't match` hint
  rather than silently lying.

## Step-by-step implementation

1. Add `PersonExpenseShare` type to `lib/types.ts`.
2. Create `lib/queries/personExpenses.ts` with `fetchExpensesForPerson()`.
3. Create `components/BalancesTable.tsx` (Client Component) — extract the existing
   `<table>` markup, add the expansion logic.
4. Update `app/page.tsx` to render `<BalancesTable balances={balances} />` and remove
   the inline table.
5. Manual smoke test: open each person, verify the displayed total matches the `Owed`
   column from the parent row.
6. Optional polish: smooth height transition on expand using a CSS grid trick
   (`grid-template-rows: 0fr → 1fr`) — purely cosmetic.

## What we're not doing (yet)

- No server-side pagination. All splits per person fit in a single round-trip.
- No realtime (Supabase channels). New expense → user reloads to see it.
- No expand-all / collapse-all buttons.
- No drilldown into the expense detail page from the row (could be a follow-up: each
  child row links to `/expenses/[id]`).
