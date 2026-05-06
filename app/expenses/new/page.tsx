import Link from "next/link";
import ExpenseForm from "@/components/ExpenseForm";
import { createExpense } from "../actions";

export default function NewExpensePage() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-12 space-y-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Add expense</h1>
        <Link
          href="/expenses"
          className="text-sm opacity-70 hover:opacity-100"
        >
          ← Back
        </Link>
      </header>

      <ExpenseForm action={createExpense} submitLabel="Add expense" />
    </main>
  );
}
