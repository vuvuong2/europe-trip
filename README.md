# Europe Trip Money

Tiny Next.js + Supabase app to split shared expenses across a fixed group of 7
people on a Europe trip — and tell each person who they should pay at the end.

People are baked into a Postgres `person` enum: **Vu, Tien, Tuan, Yen, Thu,
Viet, Hai**. All amounts are VND.

## Stack

- Next.js 15 (App Router, TypeScript)
- Tailwind CSS
- Supabase (Postgres + RLS) via `@supabase/ssr`

## Local setup

1. Copy env file and fill in Supabase credentials (Settings → API):

   ```bash
   cp .env.example .env.local
   ```

   Required: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   (legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY` also accepted).

2. Apply the SQL migrations to your Supabase project — paste each file in
   `supabase/migrations/` into the SQL editor in numerical order.

3. Install + run:

   ```bash
   npm install
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000).

## Database

See `supabase/README.md` for full schema docs. Summary:

- `expenses` — one row per bill (description, amount, paid_by, spent_on, …)
- `expense_splits` — per-person share of an expense
- `v_balances` — net position per person
- `suggest_settlements()` — minimum-transfer settlement plan
- `replace_expense_splits()` — atomic edit of an expense and its splits

A deferred trigger guarantees that splits always sum to the bill total
(±0.01 rounding tolerance).

## Routes

- `/` — balances + suggested settlements
- `/expenses` — timeline view, grouped by date
- `/expenses/new` — add a bill (equal split among selected participants)
- `/expenses/[id]/edit` — edit / replace splits

## Project layout

```
app/
  page.tsx                 balances + settlements
  expenses/
    page.tsx               grouped by date
    actions.ts             create / update / delete server actions
    new/page.tsx
    [id]/edit/page.tsx
components/
  ExpenseForm.tsx          shared form (client component)
lib/
  format.ts                VND formatter, parseAmount, date helpers
  types.ts                 Database type for typed Supabase client
  supabase/{client,server}.ts
supabase/
  migrations/              numbered SQL migrations
  README.md                schema docs
```
