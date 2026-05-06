"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { PEOPLE, type Person } from "@/lib/types";
import { parseAmount } from "@/lib/format";

// ----------------------------------------------------------------------------
// Helpers
// ----------------------------------------------------------------------------

function isPerson(value: string): value is Person {
  return (PEOPLE as readonly string[]).includes(value);
}

/**
 * Equal-split an integer VND amount across n participants. Returns n integer
 * shares whose sum equals `amount` exactly. Any remainder ₫ goes to the
 * first participants.
 */
function equalSplit(amount: number, n: number): number[] {
  if (n <= 0) return [];
  const base = Math.floor(amount / n);
  const remainder = amount - base * n;
  return Array.from({ length: n }, (_, i) =>
    base + (i < remainder ? 1 : 0),
  );
}

type RawForm = {
  description: string;
  amount: number;
  paid_by: Person;
  spent_on: string;
  category: string | null;
  notes: string | null;
  participants: Person[];
};

function parseForm(formData: FormData): RawForm {
  const description = String(formData.get("description") ?? "").trim();
  const amount = parseAmount(String(formData.get("amount") ?? ""));
  const paid_by_raw = String(formData.get("paid_by") ?? "");
  const spent_on = String(formData.get("spent_on") ?? "");
  const category = (String(formData.get("category") ?? "").trim() || null);
  const notes = (String(formData.get("notes") ?? "").trim() || null);

  const participants = formData
    .getAll("participants")
    .map((v) => String(v))
    .filter(isPerson);

  if (!description) throw new Error("Description is required.");
  if (!Number.isFinite(amount) || amount <= 0)
    throw new Error("Amount must be a positive number.");
  if (!isPerson(paid_by_raw)) throw new Error("Invalid payer.");
  if (!spent_on) throw new Error("Date is required.");
  if (participants.length === 0)
    throw new Error("Pick at least one participant.");

  return {
    description,
    amount,
    paid_by: paid_by_raw,
    spent_on,
    category,
    notes,
    participants,
  };
}

// ----------------------------------------------------------------------------
// Create
// ----------------------------------------------------------------------------
export async function createExpense(formData: FormData) {
  const f = parseForm(formData);
  const supabase = await createClient();

  const { data: expense, error: insertErr } = await supabase
    .from("expenses")
    .insert({
      description: f.description,
      amount: f.amount,
      category: f.category,
      paid_by: f.paid_by,
      spent_on: f.spent_on,
      notes: f.notes,
    })
    .select("id")
    .single();

  if (insertErr || !expense) {
    throw new Error(insertErr?.message ?? "Failed to create expense.");
  }

  const shares = equalSplit(f.amount, f.participants.length);
  const splits = f.participants.map((person, i) => ({
    expense_id: expense.id,
    person,
    share_amount: shares[i],
  }));

  const { error: splitErr } = await supabase
    .from("expense_splits")
    .insert(splits);

  if (splitErr) {
    // Roll back the expense — splits failed validation/insert.
    await supabase.from("expenses").delete().eq("id", expense.id);
    throw new Error(splitErr.message);
  }

  revalidatePath("/");
  revalidatePath("/expenses");
  redirect("/expenses");
}

// ----------------------------------------------------------------------------
// Update
// ----------------------------------------------------------------------------
// Routed through the `replace_expense_splits` SQL function so the whole edit
// (expense fields + delete + insert) happens in a single transaction. The
// deferred validate_split_totals() trigger only fires once, against the
// final consistent state.
// ----------------------------------------------------------------------------
export async function updateExpense(id: string, formData: FormData) {
  const f = parseForm(formData);
  const supabase = await createClient();

  const shares = equalSplit(f.amount, f.participants.length);
  const splits = f.participants.map((person, i) => ({
    person,
    share_amount: shares[i],
  }));

  const { error } = await supabase.rpc("replace_expense_splits", {
    p_expense_id: id,
    p_description: f.description,
    p_amount: f.amount,
    p_paid_by: f.paid_by,
    p_spent_on: f.spent_on,
    p_category: f.category,
    p_notes: f.notes,
    p_splits: splits,
  });

  if (error) throw new Error(error.message);

  revalidatePath("/");
  revalidatePath("/expenses");
  redirect("/expenses");
}

// ----------------------------------------------------------------------------
// Delete
// ----------------------------------------------------------------------------
export async function deleteExpense(id: string) {
  const supabase = await createClient();
  // expense_splits cascade-delete via FK.
  const { error } = await supabase.from("expenses").delete().eq("id", id);
  if (error) throw new Error(error.message);

  revalidatePath("/");
  revalidatePath("/expenses");
}
