-- ============================================================================
-- Europe Share Money Trip — Expense Splitter Schema
-- ============================================================================
-- Fixed group of 7: Vu, Tien, Tuan, Yen, Thu, Viet, Hai.
-- No people table — names are a Postgres enum.
--
-- Tables:
--   expenses         -> each bill/payment (who paid, total, currency, etc.)
--   expense_splits   -> who is included in each expense and how much they owe
-- Views:
--   v_balances       -> net balance per person (positive = others owe them)
--   v_pairwise_debts -> raw "A owes B" amounts (before settlement minimization)
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- person enum — the fixed group of 7
-- ----------------------------------------------------------------------------
do $$
begin
    if not exists (select 1 from pg_type where typname = 'person') then
        create type public.person as enum
            ('Vu', 'Tien', 'Tuan', 'Yen', 'Thu', 'Viet', 'Hai');
    end if;
end$$;

-- ----------------------------------------------------------------------------
-- expenses
-- ----------------------------------------------------------------------------
create table if not exists public.expenses (
    id           uuid primary key default gen_random_uuid(),
    description  text not null,
    amount       numeric(12,2) not null check (amount > 0),
    currency     char(3) not null default 'EUR',
    category     text,                       -- e.g. 'food', 'transport', 'lodging'
    paid_by      public.person not null,
    spent_on     date not null default current_date,
    notes        text,
    created_at   timestamptz not null default now(),
    updated_at   timestamptz not null default now()
);

create index if not exists idx_expenses_paid_by  on public.expenses(paid_by);
create index if not exists idx_expenses_spent_on on public.expenses(spent_on);

comment on table public.expenses is 'A bill that was paid by one person on behalf of a group.';
comment on column public.expenses.amount  is 'Total amount of the bill in the given currency.';
comment on column public.expenses.paid_by is 'The single person who fronted the money.';

-- ----------------------------------------------------------------------------
-- expense_splits
-- ----------------------------------------------------------------------------
-- One row per person who participates in (i.e. owes a share of) an expense.
-- `share_amount` = how much THIS person owes for THIS expense.
-- Sum of share_amount across an expense should equal expenses.amount
-- (enforced by trigger below).
-- ----------------------------------------------------------------------------
create table if not exists public.expense_splits (
    id            uuid primary key default gen_random_uuid(),
    expense_id    uuid not null references public.expenses(id) on delete cascade,
    person        public.person not null,
    share_amount  numeric(12,2) not null check (share_amount >= 0),
    created_at    timestamptz not null default now(),
    unique (expense_id, person)
);

create index if not exists idx_splits_expense on public.expense_splits(expense_id);
create index if not exists idx_splits_person  on public.expense_splits(person);

comment on table public.expense_splits is
    'Per-person share of an expense. Equal split = same share_amount for each participant.';

-- ----------------------------------------------------------------------------
-- Trigger: keep expenses.updated_at fresh
-- ----------------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
    new.updated_at := now();
    return new;
end;
$$;

drop trigger if exists trg_expenses_updated_at on public.expenses;
create trigger trg_expenses_updated_at
before update on public.expenses
for each row execute function public.touch_updated_at();

-- ----------------------------------------------------------------------------
-- Trigger: validate that splits sum to expense total (within 1 cent tolerance)
-- ----------------------------------------------------------------------------
create or replace function public.validate_split_totals()
returns trigger
language plpgsql
as $$
declare
    v_expense_id uuid;
    v_total      numeric(12,2);
    v_split_sum  numeric(12,2);
begin
    v_expense_id := coalesce(new.expense_id, old.expense_id);

    select amount into v_total
    from public.expenses where id = v_expense_id;

    -- expense was deleted (cascade) -> nothing to validate
    if v_total is null then
        return null;
    end if;

    select coalesce(sum(share_amount), 0) into v_split_sum
    from public.expense_splits where expense_id = v_expense_id;

    if abs(v_total - v_split_sum) > 0.01 then
        raise exception
            'Splits for expense % sum to %, but expense total is %',
            v_expense_id, v_split_sum, v_total;
    end if;

    return null;  -- AFTER trigger, return value ignored
end;
$$;

-- Deferred so we can insert all splits in one transaction.
drop trigger if exists trg_validate_split_totals on public.expense_splits;
create constraint trigger trg_validate_split_totals
after insert or update or delete on public.expense_splits
deferrable initially deferred
for each row execute function public.validate_split_totals();

-- ----------------------------------------------------------------------------
-- View: v_balances
--   Net position per person.
--      paid     = total they fronted
--      owed     = total of their share across all expenses
--      balance  = paid - owed
--   balance > 0 => the group owes them money
--   balance < 0 => they owe the group
-- ----------------------------------------------------------------------------
create or replace view public.v_balances as
with people as (
    select unnest(enum_range(null::public.person)) as person
),
paid as (
    select paid_by as person, sum(amount) as paid
    from public.expenses
    group by paid_by
),
owed as (
    select person, sum(share_amount) as owed
    from public.expense_splits
    group by person
)
select
    p.person,
    coalesce(paid.paid, 0)                            as paid,
    coalesce(owed.owed, 0)                            as owed,
    coalesce(paid.paid, 0) - coalesce(owed.owed, 0)   as balance
from people p
left join paid on paid.person = p.person
left join owed on owed.person = p.person
order by balance desc;

-- ----------------------------------------------------------------------------
-- View: v_pairwise_debts
--   For each expense, "every participant (other than the payer) owes the payer
--   their share_amount". Aggregated across all expenses, this gives a raw
--   debtor -> creditor matrix. Use this as input for a settlement-minimization
--   algorithm in the app layer if you want the shortest list of transfers.
-- ----------------------------------------------------------------------------
create or replace view public.v_pairwise_debts as
select
    s.person   as debtor,
    e.paid_by  as creditor,
    sum(s.share_amount) as amount
from public.expense_splits s
join public.expenses e on e.id = s.expense_id
where s.person <> e.paid_by
group by s.person, e.paid_by
having sum(s.share_amount) > 0
order by amount desc;

-- ----------------------------------------------------------------------------
-- RLS — enable but leave permissive for now (single trusted group).
-- ----------------------------------------------------------------------------
alter table public.expenses        enable row level security;
alter table public.expense_splits  enable row level security;

drop policy if exists "expenses: read"  on public.expenses;
drop policy if exists "expenses: write" on public.expenses;
drop policy if exists "splits: read"    on public.expense_splits;
drop policy if exists "splits: write"   on public.expense_splits;

create policy "expenses: read"  on public.expenses       for select using (true);
create policy "expenses: write" on public.expenses       for all    using (true) with check (true);
create policy "splits: read"    on public.expense_splits for select using (true);
create policy "splits: write"   on public.expense_splits for all    using (true) with check (true);
