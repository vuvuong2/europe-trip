// ============================================================================
// Lazy fetcher for the "expand a person's row" feature on the Balances table.
// ----------------------------------------------------------------------------
// Returns every expense the given person has a split in, ordered by spent_on
// (most recent first), along with that person's share for each one.
//
// We start the query on `expense_splits` so the `person` filter applies
// directly to the row we care about, then `!inner` joins `expenses` so
// PostgREST drops splits whose expense was somehow missing and lets us order
// by the joined column.
// ============================================================================
import { createClient } from "@/lib/supabase/client";
import type { Person, PersonExpenseShare } from "@/lib/types";

type Row = {
  expense_id: string;
  share_amount: number | string;
  expenses: {
    description: string;
    spent_on: string;
    amount: number | string;
    paid_by: Person;
  };
};

export async function fetchExpensesForPerson(
  person: Person,
): Promise<PersonExpenseShare[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("expense_splits")
    .select(
      "expense_id, share_amount, expenses!inner(description, spent_on, amount, paid_by)",
    )
    .eq("person", person)
    .order("spent_on", { foreignTable: "expenses", ascending: false });

  if (error) throw error;

  // Supabase types the joined column as an array; cast through `unknown` to
  // the shape PostgREST actually returns for a one-to-one inner join.
  return ((data ?? []) as unknown as Row[]).map((row) => ({
    expense_id: row.expense_id,
    share_amount: Number(row.share_amount),
    description: row.expenses.description,
    spent_on: row.expenses.spent_on,
    amount: Number(row.expenses.amount),
    paid_by: row.expenses.paid_by,
  }));
}
