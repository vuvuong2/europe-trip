-- ============================================================================
-- VND only — drop the currency column entirely.
-- All amounts are stored and displayed in Vietnamese Dong.
-- ============================================================================
alter table public.expenses drop column if exists currency;
