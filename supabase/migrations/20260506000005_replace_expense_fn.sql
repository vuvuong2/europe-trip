-- ============================================================================
-- replace_expense_splits()
-- ----------------------------------------------------------------------------
-- Atomic edit: update an expense and replace its splits in a single
-- transaction so the deferred validate_split_totals() trigger evaluates the
-- new (consistent) state at commit time.
--
-- Why this exists:
--   The Supabase HTTP client treats each .from('...').delete()/.insert() as a
--   separate request → separate transaction. Deleting the splits in its own
--   transaction commits with sum=0 ≠ expense.amount, tripping the validation
--   trigger. Doing the full edit in one PL/pgSQL function = one transaction
--   = one deferred trigger evaluation against the final state.
--
-- Splits payload shape:
--   p_splits = jsonb array, e.g.
--     [{"person":"Vu","share_amount":1000},{"person":"Tien","share_amount":1000}]
-- ============================================================================

create or replace function public.replace_expense_splits(
    p_expense_id   uuid,
    p_description  text,
    p_amount       numeric,
    p_paid_by      public.person,
    p_spent_on     date,
    p_category     text,
    p_notes        text,
    p_splits       jsonb
)
returns void
language plpgsql
as $$
begin
    update public.expenses
    set description = p_description,
        amount      = p_amount,
        paid_by     = p_paid_by,
        spent_on    = p_spent_on,
        category    = p_category,
        notes       = p_notes
    where id = p_expense_id;

    if not found then
        raise exception 'Expense % not found', p_expense_id;
    end if;

    delete from public.expense_splits where expense_id = p_expense_id;

    insert into public.expense_splits (expense_id, person, share_amount)
    select p_expense_id,
           (s->>'person')::public.person,
           (s->>'share_amount')::numeric
    from jsonb_array_elements(p_splits) s;
end;
$$;

comment on function public.replace_expense_splits is
    'Atomic update of an expense and its splits. Use from app code instead of '
    'separate update/delete/insert calls so the deferred totals trigger '
    'evaluates the final state.';
