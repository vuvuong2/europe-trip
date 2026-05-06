import Link from "next/link";
import { notFound } from "next/navigation";
import ExpenseForm from "@/components/ExpenseForm";
import { createClient } from "@/lib/supabase/server";
import { updateExpense } from "../../actions";
import type { Expense, ExpenseSplit, Person } from "@/lib/types";

export const dynamic = "force-dynamic";

type RouteProps = { params: Promise<{ id: string }> };

export default async function EditExpensePage({ params }: RouteProps) {
  const { id } = await params;
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("expenses")
    .select("*, expense_splits(*)")
    .eq("id", id)
    .single();

  if (error || !data) notFound();

  const expense = data as Expense & { expense_splits: ExpenseSplit[] };

  // Bind id into the server action.
  async function action(formData: FormData) {
    "use server";
    await updateExpense(id, formData);
  }

  return (
    <main className="mx-auto max-w-2xl px-6 py-12 space-y-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Edit expense</h1>
        <Link
          href="/expenses"
          className="text-sm opacity-70 hover:opacity-100"
        >
          ← Back
        </Link>
      </header>

      <ExpenseForm
        action={action}
        submitLabel="Save changes"
        initial={{
          description: expense.description,
          amount: Number(expense.amount),
          paid_by: expense.paid_by,
          spent_on: expense.spent_on,
          category: expense.category,
          notes: expense.notes,
          participants: expense.expense_splits.map(
            (s) => s.person as Person,
          ),
        }}
      />
    </main>
  );
}
