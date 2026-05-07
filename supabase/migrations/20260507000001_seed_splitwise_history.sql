-- ============================================================================
-- 20260507000001_seed_splitwise_history.sql
-- One-shot import of 11 expenses exported from Splitwise group 96998965.
-- (Splitwise had 12 rows; the "Test" 10,000 VND junk row #4444102105 is skipped.)
--
-- Conventions:
--   * App stores everything in VND (no currency column).
--   * 1 EUR = 31,000 VND, 1 DKK = 4,142 VND.
--   * Splitwise rows whose currency_code = 'USD' are misclicks made on the
--     Splitwise UI when the actual amount was VND -> imported 1:1 as VND.
--   * Splitwise user_id -> app `person` enum mapping:
--       120202408 Hoang Yen        -> Yen
--       119132728 Thu              -> Thu
--       120202466 Tuấn Trần Mạnh   -> Tuan
--       120202568 Tien             -> Tien
--       120203045 Vũ Vương Minh    -> Vu
--       120223705 Nguyen Duy Hai   -> Hai
--       120248884 Viet Lam         -> Viet
--   * Each split row is rounded to whole VND. Any 1-VND rounding residue
--     is absorbed by the first non-zero participant so SUM(share_amount)
--     equals expenses.amount and the deferred validate_split_totals trigger
--     accepts the batch.
--   * Whole batch runs in a single transaction with constraints deferred so
--     the trigger evaluates against the final consistent state.
-- ============================================================================
BEGIN;
SET CONSTRAINTS ALL DEFERRED;

-- 1. Khách sạn Harmbug -- 22,468,332 VND (was USD misclick) -- paid by Yen
WITH ins AS (
  INSERT INTO public.expenses (description, amount, category, paid_by, spent_on, notes)
  VALUES ('Khách sạn Harmbug', 22468332, 'lodging', 'Yen', '2026-05-06',
          'Migrated from Splitwise #4445842381 (orig 22468332.0 USD-misclick)')
  RETURNING id
)
INSERT INTO public.expense_splits (expense_id, person, share_amount)
SELECT ins.id, v.person::public.person, v.share FROM ins,
  (VALUES ('Yen',3209760),('Thu',3209762),('Tuan',3209762),
          ('Tien',3209762),('Vu',3209762),('Hai',3209762),('Viet',3209762))
  AS v(person, share);

-- 2. Bus in Hamburg -- 15.25 EUR = 472,750 VND -- paid by Hai
WITH ins AS (
  INSERT INTO public.expenses (description, amount, category, paid_by, spent_on, notes)
  VALUES ('Bus in Hamburg', 472750, 'transport', 'Hai', '2026-05-05',
          'Migrated from Splitwise #4444850948 (orig 15.25 EUR @ 31000)')
  RETURNING id
)
INSERT INTO public.expense_splits (expense_id, person, share_amount)
SELECT ins.id, v.person::public.person, v.share FROM ins,
  (VALUES ('Viet',118110),('Thu',118110),('Hai',118420),('Yen',118110))
  AS v(person, share);

-- 3. (skipped) Splitwise #4444102105 "Test" 10,000 VND — junk row, intentionally not imported.

-- 4. Miniature Wonderland -- 90 EUR = 2,790,000 VND -- paid by Tuan (Tuan owes 0)
WITH ins AS (
  INSERT INTO public.expenses (description, amount, category, paid_by, spent_on, notes)
  VALUES ('Miniature Wonderland', 2790000, 'general', 'Tuan', '2026-05-04',
          'Migrated from Splitwise #4441835665. Vé cho 5 người, Vũ tự mua + góp tiền mặt mua vé. (orig 90 EUR @ 31000)')
  RETURNING id
)
INSERT INTO public.expense_splits (expense_id, person, share_amount)
SELECT ins.id, v.person::public.person, v.share FROM ins,
  (VALUES ('Tuan',0),('Thu',697500),('Yen',697500),('Tien',697500),('Viet',697500))
  AS v(person, share);

-- 5. Khách sạn Stockholm -- 44,196,695 VND (USD misclick) -- paid by Yen
WITH ins AS (
  INSERT INTO public.expenses (description, amount, category, paid_by, spent_on, notes)
  VALUES ('Khách sạn Stockholm', 44196695, 'lodging', 'Yen', '2026-05-04',
          'Migrated from Splitwise #4441823709 (orig 44196695.0 USD-misclick)')
  RETURNING id
)
INSERT INTO public.expense_splits (expense_id, person, share_amount)
SELECT ins.id, v.person::public.person, v.share FROM ins,
  (VALUES ('Yen',7366115),('Thu',7366116),('Tuan',7366116),
          ('Tien',7366116),('Viet',7366116),('Vu',7366116))
  AS v(person, share);

-- 6. Bill trả hộ chị Vic + chị Yến -- 60.2 EUR = 1,866,200 VND -- Hai paid for Viet & Yen only
WITH ins AS (
  INSERT INTO public.expenses (description, amount, category, paid_by, spent_on, notes)
  VALUES ('Bill trả hộ chị Vic + chị Yến', 1866200, 'groceries', 'Hai', '2026-04-28',
          'Migrated from Splitwise #4444871635 (orig 60.2 EUR @ 31000)')
  RETURNING id
)
INSERT INTO public.expense_splits (expense_id, person, share_amount)
SELECT ins.id, v.person::public.person, v.share FROM ins,
  (VALUES ('Hai',0),('Viet',933100),('Yen',933100))
  AS v(person, share);

-- 7. Phở tình in Hamburg -- 100.5 EUR = 3,115,500 VND -- paid by Hai
WITH ins AS (
  INSERT INTO public.expenses (description, amount, category, paid_by, spent_on, notes)
  VALUES ('Phở tình in Hamburg', 3115500, 'food', 'Hai', '2026-04-28',
          'Migrated from Splitwise #4444863003 (orig 100.5 EUR @ 31000)')
  RETURNING id
)
INSERT INTO public.expense_splits (expense_id, person, share_amount)
SELECT ins.id, v.person::public.person, v.share FROM ins,
  (VALUES ('Thu',623100),('Hai',623100),('Yen',623100),('Vu',623100),('Viet',623100))
  AS v(person, share);

-- 8. Burger dinner in Hamburg -- 166.8 EUR = 5,170,800 VND -- paid by Tuan
WITH ins AS (
  INSERT INTO public.expenses (description, amount, category, paid_by, spent_on, notes)
  VALUES ('Burger dinner in Hamburg', 5170800, 'food', 'Tuan', '2026-04-27',
          'Migrated from Splitwise #4441831208. Burger gồm 7 người (nhớ là ko đều nhau đâu). (orig 166.8 EUR @ 31000)')
  RETURNING id
)
INSERT INTO public.expense_splits (expense_id, person, share_amount)
SELECT ins.id, v.person::public.person, v.share FROM ins,
  (VALUES ('Tuan',1723600),('Thu',1723600),('Yen',1723600))
  AS v(person, share);

-- 9. Nhà hàng thái + siêu thị tại Copen -- 1869 DKK = 7,741,398 VND -- paid by Hai
WITH ins AS (
  INSERT INTO public.expenses (description, amount, category, paid_by, spent_on, notes)
  VALUES ('Nhà hàng thái + siêu thị tại Copen (1724+145)', 7741398, 'food', 'Hai', '2026-04-26',
          'Migrated from Splitwise #4444838905 (orig 1869 DKK @ 4142)')
  RETURNING id
)
INSERT INTO public.expense_splits (expense_id, person, share_amount)
SELECT ins.id, v.person::public.person, v.share FROM ins,
  (VALUES ('Viet',1290233),('Hai',1290233),('Thu',1290233),
          ('Yen',1290233),('Vu',1290233),('Tien',1290233))
  AS v(person, share);

-- 10. Lego - tt hộ Vũ -- 1,146,260 VND (USD misclick) -- Yen paid on behalf of Vu
WITH ins AS (
  INSERT INTO public.expenses (description, amount, category, paid_by, spent_on, notes)
  VALUES ('Lego - tt hộ Vũ', 1146260, 'general', 'Yen', '2026-04-25',
          'Migrated from Splitwise #4445846783 (orig 1146260.0 USD-misclick). Yen paid 100% on behalf of Vu.')
  RETURNING id
)
INSERT INTO public.expense_splits (expense_id, person, share_amount)
SELECT ins.id, v.person::public.person, v.share FROM ins,
  (VALUES ('Yen',0),('Vu',1146260))
  AS v(person, share);

-- 11. H&M tt hộ Vũ -- 1,446,800 VND (USD misclick) -- Yen paid on behalf of Vu
WITH ins AS (
  INSERT INTO public.expenses (description, amount, category, paid_by, spent_on, notes)
  VALUES ('H&M tt hộ Vũ', 1446800, 'general', 'Yen', '2026-04-24',
          'Migrated from Splitwise #4445844770 (orig 1446800.0 USD-misclick). Yen paid 100% on behalf of Vu.')
  RETURNING id
)
INSERT INTO public.expense_splits (expense_id, person, share_amount)
SELECT ins.id, v.person::public.person, v.share FROM ins,
  (VALUES ('Yen',0),('Vu',1446800))
  AS v(person, share);

-- 12. Trà sữa -- 970,112 VND (USD misclick) -- paid by Yen
WITH ins AS (
  INSERT INTO public.expenses (description, amount, category, paid_by, spent_on, notes)
  VALUES ('Trà sữa', 970112, 'food', 'Yen', '2026-04-24',
          'Migrated from Splitwise #4445843767 (orig 970112.0 USD-misclick)')
  RETURNING id
)
INSERT INTO public.expense_splits (expense_id, person, share_amount)
SELECT ins.id, v.person::public.person, v.share FROM ins,
  (VALUES ('Yen',242528),('Vu',242528),('Viet',242528),('Thu',242528))
  AS v(person, share);

COMMIT;

-- ============================================================================
-- Post-import sanity check (run manually):
--   SELECT person, paid, owed, balance FROM public.v_balances ORDER BY balance DESC;
--
-- Expected balances after this batch (11 rows, "Test" excluded):
--   Yen   :  +54,024,153
--   Hai   :   +7,954,333
--   Tuan  :   -4,338,678
--   Tien  :  -12,563,611
--   Viet  :  -14,480,449
--   Thu   :  -15,270,949
--   Vu    :  -15,324,799
--   (sum   :          0)
-- ============================================================================
