-- ============================================================================
-- Default currency -> VND
-- Existing rows are NOT changed (only the column default).
-- ============================================================================
alter table public.expenses
    alter column currency set default 'VND';
