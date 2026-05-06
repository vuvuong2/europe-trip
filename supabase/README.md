# Database Schema — Europe Share Money Trip

Supabase / PostgreSQL schema for splitting expenses across a fixed group
of 7: **Vu, Tien, Tuan, Yen, Thu, Viet, Hai**.

The names are baked into a Postgres `person` enum — there is no `people`
or `users` table.

## Type

### `person` (enum)

```
'Vu' | 'Tien' | 'Tuan' | 'Yen' | 'Thu' | 'Viet' | 'Hai'
```

Used directly as the column type wherever a person is referenced. Adding
or renaming a member later means an `ALTER TYPE ... ADD VALUE` /
`RENAME VALUE` migration.

## Tables

### `expenses`
One row per bill. Records who fronted the money and the total.

| column      | type          | notes                                 |
| ----------- | ------------- | ------------------------------------- |
| id          | uuid (pk)     |                                       |
| description | text          | "Dinner in Paris"                     |
| amount      | numeric(12,2) | total bill                            |
| currency    | char(3)       | default `EUR`                         |
| category    | text          | optional: food / transport / lodging  |
| paid_by     | person        | the single person who paid            |
| spent_on    | date          | when the expense happened             |
| notes       | text          | free text                             |

### `expense_splits`
One row per participant in an expense. The participant owes `share_amount`
toward this bill. Sum of `share_amount` across all rows of an expense must
equal `expenses.amount` (enforced by a deferred trigger, allows 1¢ rounding).

| column       | type          | notes                              |
| ------------ | ------------- | ---------------------------------- |
| id           | uuid (pk)     |                                    |
| expense_id   | uuid (fk)     | cascades on expense delete         |
| person       | person        | enum value                         |
| share_amount | numeric(12,2) | what THIS person owes for this bill|

This shape supports both equal splits (everyone gets the same `share_amount`)
and uneven splits (custom amount per person — useful when only some people
ate dessert, etc.).

## Views

### `v_balances`
Net position per person across the whole trip:

```
balance = paid - owed
```

- `balance > 0` → the group owes this person.
- `balance < 0` → this person owes the group.
- The sum of balances over all 7 people is always 0.

People with no activity still appear (zeros) because the view is built
from `enum_range(null::person)`.

### `v_pairwise_debts`
Raw debtor → creditor amounts before any settlement minimization. For each
expense, every participant (other than the payer) owes the payer their
`share_amount`; this view aggregates that across all expenses.

## Settlement suggestions

### `suggest_settlements()` (function)

Returns a short list of "debtor pays creditor amount" rows that, when paid
out, zero every balance.

```sql
select * from public.suggest_settlements();
```

Example output for a real test run (Vu paid dinner €70, Tien paid hotel
€140, Hai paid taxis €21 split 3 ways):

| debtor | creditor | amount |
| ------ | -------- | -----: |
| Tuan   | Tien     |  30.00 |
| Yen    | Tien     |  30.00 |
| Thu    | Tien     |  30.00 |
| Viet   | Tien     |  13.00 |
| Viet   | Vu       |  17.00 |
| Hai    | Vu       |  16.00 |

Algorithm is greedy: largest creditor matched with largest debtor,
transfer `min(|creditor|, |debtor|)`, repeat. Optimal for typical trip
data; the general minimum-transfer problem is NP-hard, but for 7 people
the greedy answer is effectively always optimal.

Call it from Next.js as a Supabase RPC:

```ts
const { data } = await supabase.rpc('suggest_settlements');
// data: [{ debtor: 'Tuan', creditor: 'Tien', amount: 30.00 }, ...]
```

## Applying the schema

With the Supabase CLI:

```bash
supabase start              # local dev
supabase db reset           # applies migrations + seed.sql
```

Or against a hosted Supabase project, run the SQL in
`migrations/20260506000001_initial_schema.sql` from the SQL editor.

## Adding an expense (example)

```sql
-- Vu paid €84 for dinner, split equally across all 7 (€12 each)
with new_expense as (
    insert into public.expenses (description, amount, paid_by, spent_on)
    values ('Dinner in Paris', 84.00, 'Vu', '2026-06-01')
    returning id
)
insert into public.expense_splits (expense_id, person, share_amount)
select ne.id, p, 12.00
from new_expense ne,
     unnest(enum_range(null::public.person)) as p;
```

For an uneven split (e.g. Vu paid €100 and Hai didn't eat), insert just
the 6 rows that participated, with `share_amount` summing to 100.
