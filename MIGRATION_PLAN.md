# Splitwise → App Migration Plan

Source: Splitwise group `96998965` export (12 raw expenses; "Test" 10,000 VND row dropped → 11 imported, dates 2026-04-24 → 2026-05-06).
Target: this Next.js + Supabase app. Schema = `public.expenses` + `public.expense_splits`,
amounts in VND only, person enum of 7 names.

## 1. People mapping

The Splitwise group has the same 7 humans as our `public.person` enum. The match is by
first name (Splitwise) → enum value (app):

| Splitwise `user_id` | Splitwise `first_name` (+ last) | App enum |
|---|---|---|
| 120202408 | Hoang Yen Vu                | `Yen`  |
| 119132728 | Thu                         | `Thu`  |
| 120202466 | Tuấn Trần Mạnh              | `Tuan` |
| 120202568 | Tien                        | `Tien` |
| 120203045 | Vũ Vương Minh               | `Vu`   |
| 120223705 | Nguyen Duy Hai              | `Hai`  |
| 120248884 | Viet Lam                    | `Viet` |

Encoded in SQL as a CASE on `user_id`. No new rows added to any people table — the app
uses an enum, so the mapping only matters at insert time.

## 2. Currency rules

The app schema dropped the `currency` column (migration `..._drop_currency.sql`); every
amount is stored as VND. Conversion table:

| Splitwise `currency_code` | Treatment | Rate |
|---|---|---|
| `VND` | as-is | 1 |
| `EUR` | multiply | 31,000 |
| `DKK` | multiply | 4,142 |
| `USD` | **misclick → treat as VND** | 1 |

Rationale for USD: the expenses tagged USD have round-million values like `22,468,332` —
that's clearly Vietnamese dong typed into a Splitwise field that was still stuck on USD
from a previous expense. We import them at face value into VND.

Rounding policy: convert each share to whole VND with `ROUND_HALF_UP`. Any 1-VND residue
between `SUM(share_amount)` and `expenses.amount` is absorbed into the first non-zero
participant in the row. The `validate_split_totals` trigger tolerates ≤ 0.01 difference,
so whole-VND rounding is well within bounds.

## 3. Step-by-step migration

1. **Generate the migration file** — already produced at
   `supabase/migrations/20260507000001_seed_splitwise_history.sql`. It is a single
   `BEGIN … COMMIT` block with `SET CONSTRAINTS ALL DEFERRED` so the splits trigger
   evaluates against the final state (same pattern that motivated
   `replace_expense_splits()`).
2. **Sanity-preview** — open the SQL file and confirm the per-row totals in the
   "Converted expenses" table below match.
3. **Dry-run locally** — `supabase db reset` against a local branch, or wrap the file in
   `BEGIN; … ROLLBACK;` and run via `psql` to verify the trigger doesn't complain.
4. **Apply** — `supabase db push` (or paste into the Studio SQL editor for the prod
   project). The file is idempotent only if the table is empty; re-running it duplicates
   the rows. If you ever need to re-run, prefix with
   `DELETE FROM public.expenses WHERE notes LIKE 'Migrated from Splitwise%';` and the
   `expense_splits` cascade will clean up.
5. **Verify** — run the queries in §6 and compare against the expected balances at the
   bottom of the SQL file.
6. **Future Splitwise pulls** — if more expenses come in, dump the JSON, re-run the
   conversion script (`/tmp/convert.py` snapshot embedded in §5 below), and append a new
   timestamped migration file. Don't edit the existing one.

## 4. Converted expenses (11 rows)

All amounts in VND. `Paid` and `Owed` columns reference the app enum.

| # | Description | Date | Original | VND total | Paid by | Splits (person : VND) |
|---|---|---|---|---:|---|---|
| 1 | Khách sạn Harmbug | 2026-05-06 | 22,468,332 USD* | 22,468,332 | Yen | Yen 3,209,760 · Thu 3,209,762 · Tuan 3,209,762 · Tien 3,209,762 · Vu 3,209,762 · Hai 3,209,762 · Viet 3,209,762 |
| 2 | Bus in Hamburg | 2026-05-05 | 15.25 EUR | 472,750 | Hai | Viet 118,110 · Thu 118,110 · Hai 118,420 · Yen 118,110 |
| 3 | ~~Test~~ (dropped, junk row) | — | 10,000 VND | — | — | — |
| 4 | Miniature Wonderland | 2026-05-04 | 90 EUR | 2,790,000 | Tuan | Tuan 0 · Thu 697,500 · Yen 697,500 · Tien 697,500 · Viet 697,500 |
| 5 | Khách sạn Stockholm | 2026-05-04 | 44,196,695 USD* | 44,196,695 | Yen | Yen 7,366,115 · Thu 7,366,116 · Tuan 7,366,116 · Tien 7,366,116 · Viet 7,366,116 · Vu 7,366,116 |
| 6 | Bill trả hộ chị Vic + chị Yến | 2026-04-28 | 60.20 EUR | 1,866,200 | Hai | Hai 0 · Viet 933,100 · Yen 933,100 |
| 7 | Phở tình in Hamburg | 2026-04-28 | 100.50 EUR | 3,115,500 | Hai | Thu 623,100 · Hai 623,100 · Yen 623,100 · Vu 623,100 · Viet 623,100 |
| 8 | Burger dinner in Hamburg | 2026-04-27 | 166.80 EUR | 5,170,800 | Tuan | Tuan 1,723,600 · Thu 1,723,600 · Yen 1,723,600 |
| 9 | Nhà hàng thái + siêu thị tại Copen (1724+145) | 2026-04-26 | 1,869 DKK | 7,741,398 | Hai | Viet 1,290,233 · Hai 1,290,233 · Thu 1,290,233 · Yen 1,290,233 · Vu 1,290,233 · Tien 1,290,233 |
| 10 | Lego - tt hộ Vũ | 2026-04-25 | 1,146,260 USD* | 1,146,260 | Yen | Yen 0 · Vu 1,146,260 |
| 11 | H&M tt hộ Vũ | 2026-04-24 | 1,446,800 USD* | 1,446,800 | Yen | Yen 0 · Vu 1,446,800 |
| 12 | Trà sữa | 2026-04-24 | 970,112 USD* | 970,112 | Yen | Yen 242,528 · Vu 242,528 · Viet 242,528 · Thu 242,528 |

\* USD = misclick on Splitwise, imported 1:1 as VND.

## 5. Conversion script snapshot

The file `supabase/migrations/20260507000001_seed_splitwise_history.sql` was generated
deterministically from the JSON dump using a small Python script (kept alongside the
migration as a comment header). Re-running it on the same JSON yields byte-identical
output. The core logic:

```python
RATES = {"EUR": 31000, "DKK": 4142, "VND": 1, "USD": 1}  # USD = VND misclick
ID2PERSON = {120202408:"Yen",119132728:"Thu",120202466:"Tuan",
             120202568:"Tien",120203045:"Vu",120223705:"Hai",120248884:"Viet"}
amount_vnd = round(Decimal(cost) * RATES[currency_code])           # whole VND
share_vnd  = round(Decimal(owed_share) * RATES[currency_code])
# residue = amount_vnd − sum(share_vnd) is added to first non-zero participant
```

## 6. Verification queries

After applying the migration, run these in Studio SQL editor:

```sql
-- A. 12 expenses, balances net to zero
SELECT count(*) AS n_expenses FROM public.expenses;            -- expect 11
SELECT person, paid, owed, balance FROM public.v_balances ORDER BY balance DESC;
-- expect:
--   Yen  +54,024,153 | Hai +7,954,333 | Tuan -4,338,678
--   Tien -12,563,611 | Viet -14,480,449 | Thu -15,270,949 | Vu -15,324,799
--   sum(balance) = 0

-- B. Suggested settlements (after minimisation)
SELECT * FROM public.suggest_settlements();

-- C. Each expense's splits sum to its total
SELECT e.description,
       e.amount,
       (SELECT sum(s.share_amount) FROM public.expense_splits s WHERE s.expense_id = e.id) AS split_sum,
       e.amount - (SELECT sum(s.share_amount) FROM public.expense_splits s WHERE s.expense_id = e.id) AS diff
FROM public.expenses e
WHERE e.notes LIKE 'Migrated from Splitwise%'
ORDER BY e.spent_on;
-- diff column should be 0 for every row
```

## 7. Notes / caveats

- **Lego, H&M, Trà sữa, Bill Vic+Yến**: Splitwise rows where the payer's `owed_share = 0`
  (paid 100 % on behalf of someone else). We preserve this by inserting a `share_amount=0`
  row for the payer. The `share_amount >= 0` check + the deferred sum-trigger both accept
  zero-shares, and they keep the per-expense participant list complete for UI listings.
  If the UI prefers omitting zero-share rows, drop them — the trigger still passes because
  the remaining shares already equal the total.
- **Burger dinner Hamburg**: imported exactly as Splitwise has it (3-way split among
  Tuan/Thu/Yen at 1,723,600 VND each). The `details` note "không đều nhau đâu" flags that
  the real-life split wasn't perfectly even, but we leave the data as-is — the team will
  adjust manually in the app via `replace_expense_splits()` if needed.
- **Miniature Wonderland**: Splitwise note says "Vé cho 5 người, Vũ tự mua + góp tiền mặt
  mua vé." Vũ paid himself in cash so he isn't in the split — preserved.
- **Test row (10,000 VND)**: dropped from the import — it was a Splitwise sandbox row
  with no real spend behind it, so it stays out of the ledger entirely.
- **Categories** chosen heuristically (`lodging`, `food`, `transport`, `groceries`,
  `general`) since the schema has a free-text `category` column but no enum.
