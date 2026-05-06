"use client";

import { useState } from "react";
import { PEOPLE, type Person } from "@/lib/types";
import { formatNumber } from "@/lib/format";

export type ExpenseFormInitial = {
  description?: string;
  amount?: number;
  paid_by?: Person;
  spent_on?: string; // YYYY-MM-DD
  category?: string | null;
  notes?: string | null;
  participants?: Person[];
};

type Props = {
  action: (formData: FormData) => void | Promise<void>;
  initial?: ExpenseFormInitial;
  submitLabel?: string;
};

export default function ExpenseForm({
  action,
  initial = {},
  submitLabel = "Save",
}: Props) {
  const today = new Date().toISOString().slice(0, 10);

  const [participants, setParticipants] = useState<Set<Person>>(
    new Set(initial.participants ?? PEOPLE),
  );

  // Amount state — display value carries thousand separators ("1,000,000"),
  // raw integer is kept so the per-person preview stays accurate.
  const [amountRaw, setAmountRaw] = useState<number | null>(
    typeof initial.amount === "number" ? initial.amount : null,
  );
  const [amountDisplay, setAmountDisplay] = useState<string>(
    typeof initial.amount === "number" ? formatNumber(initial.amount) : "",
  );

  function onAmountChange(e: React.ChangeEvent<HTMLInputElement>) {
    const digits = e.target.value.replace(/[^\d]/g, "");
    if (digits === "") {
      setAmountRaw(null);
      setAmountDisplay("");
      return;
    }
    const n = parseInt(digits, 10);
    setAmountRaw(n);
    setAmountDisplay(formatNumber(n));
  }

  function toggle(person: Person) {
    setParticipants((prev) => {
      const next = new Set(prev);
      if (next.has(person)) next.delete(person);
      else next.add(person);
      return next;
    });
  }

  const perPerson =
    amountRaw && participants.size > 0
      ? Math.floor(amountRaw / participants.size)
      : null;

  return (
    <form action={action} className="space-y-5">
      <div>
        <label className="block text-sm font-medium mb-1">Description</label>
        <input
          name="description"
          required
          defaultValue={initial.description ?? ""}
          placeholder="Dinner in Paris"
          className="w-full rounded-md border border-black/15 dark:border-white/15 bg-transparent px-3 py-2 text-sm"
        />
      </div>

      <div>
        <label className="block text-sm font-medium mb-1">Amount (₫)</label>
        <div className="relative">
          <input
            name="amount"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            required
            value={amountDisplay}
            onChange={onAmountChange}
            placeholder="1,000,000"
            className="w-full rounded-md border border-black/15 dark:border-white/15 bg-transparent px-3 py-2 pr-10 text-sm tabular-nums"
          />
          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm opacity-60">
            ₫
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-sm font-medium mb-1">Paid by</label>
          <select
            name="paid_by"
            required
            defaultValue={initial.paid_by ?? ""}
            className="w-full rounded-md border border-black/15 dark:border-white/15 bg-transparent px-3 py-2 text-sm"
          >
            <option value="" disabled>
              Choose…
            </option>
            {PEOPLE.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Date</label>
          <input
            name="spent_on"
            type="date"
            required
            defaultValue={initial.spent_on ?? today}
            className="w-full rounded-md border border-black/15 dark:border-white/15 bg-transparent px-3 py-2 text-sm"
          />
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium mb-1">
          Category <span className="opacity-50">(optional)</span>
        </label>
        <input
          name="category"
          defaultValue={initial.category ?? ""}
          placeholder="food / transport / lodging"
          className="w-full rounded-md border border-black/15 dark:border-white/15 bg-transparent px-3 py-2 text-sm"
        />
      </div>

      <div>
        <label className="block text-sm font-medium mb-2">
          Split equally between
        </label>
        <div className="flex flex-wrap gap-2">
          {PEOPLE.map((p) => {
            const checked = participants.has(p);
            return (
              <label
                key={p}
                className={
                  "cursor-pointer rounded-full border px-3 py-1 text-sm transition " +
                  (checked
                    ? "border-emerald-500 bg-emerald-500/15"
                    : "border-black/15 dark:border-white/15 opacity-60")
                }
              >
                <input
                  type="checkbox"
                  name="participants"
                  value={p}
                  checked={checked}
                  onChange={() => toggle(p)}
                  className="sr-only"
                />
                {p}
              </label>
            );
          })}
        </div>
        <p className="mt-1 text-xs opacity-60">
          {participants.size === 0
            ? "Pick at least one person."
            : perPerson !== null
              ? `Each pays ~${formatNumber(perPerson)} ₫`
              : "Enter an amount to see per-person share."}
        </p>
      </div>

      <div>
        <label className="block text-sm font-medium mb-1">
          Notes <span className="opacity-50">(optional)</span>
        </label>
        <textarea
          name="notes"
          defaultValue={initial.notes ?? ""}
          rows={2}
          className="w-full rounded-md border border-black/15 dark:border-white/15 bg-transparent px-3 py-2 text-sm"
        />
      </div>

      <div className="flex gap-3">
        <button
          type="submit"
          className="rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
        >
          {submitLabel}
        </button>
        <a
          href="/expenses"
          className="rounded-md border border-black/15 dark:border-white/15 px-4 py-2 text-sm hover:bg-black/5 dark:hover:bg-white/5"
        >
          Cancel
        </a>
      </div>
    </form>
  );
}
