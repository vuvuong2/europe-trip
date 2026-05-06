-- ============================================================================
-- suggest_settlements()
-- ----------------------------------------------------------------------------
-- Returns a short list of "debtor pays creditor amount" rows that, when
-- executed, brings every balance in v_balances to zero.
--
-- Algorithm (greedy):
--   1. Read v_balances.
--   2. Largest creditor (most owed money) is matched with largest debtor
--      (owes the most). Transfer min(|creditor|, |debtor|).
--   3. Whichever hits zero is removed; repeat until both sides are empty.
--
-- The greedy approach is not provably minimal in pathological cases (the
-- general problem is NP-hard) but produces an optimal or near-optimal list
-- for a 7-person trip in practice.
--
-- Usage:
--   select * from public.suggest_settlements();
-- ============================================================================

create or replace function public.suggest_settlements()
returns table (
    debtor    public.person,
    creditor  public.person,
    amount    numeric(12,2)
)
language plpgsql
stable
as $$
declare
    creds      public.person[];
    cred_amts  numeric(12,2)[];
    debs       public.person[];
    deb_amts   numeric(12,2)[];
    i          int := 1;
    j          int := 1;
    transfer   numeric(12,2);
begin
    -- Creditors: positive balance, sorted largest first.
    select array_agg(person  order by balance desc),
           array_agg(balance order by balance desc)
    into creds, cred_amts
    from public.v_balances
    where balance > 0.005;

    -- Debtors: negative balance, stored as positive magnitudes, largest first.
    select array_agg(person   order by balance asc),
           array_agg(-balance order by balance asc)
    into debs, deb_amts
    from public.v_balances
    where balance < -0.005;

    -- Nothing to settle.
    if creds is null or debs is null then
        return;
    end if;

    while i <= array_length(creds, 1) and j <= array_length(debs, 1) loop
        transfer := least(cred_amts[i], deb_amts[j]);

        if transfer > 0.005 then
            debtor   := debs[j];
            creditor := creds[i];
            amount   := round(transfer, 2);
            return next;
        end if;

        cred_amts[i] := cred_amts[i] - transfer;
        deb_amts[j]  := deb_amts[j]  - transfer;

        if cred_amts[i] <= 0.005 then
            i := i + 1;
        end if;
        if deb_amts[j] <= 0.005 then
            j := j + 1;
        end if;
    end loop;

    return;
end;
$$;

comment on function public.suggest_settlements() is
    'Greedy minimum-transfer settlement plan derived from v_balances. '
    'Each row says "debtor should pay creditor amount" to zero out balances.';
