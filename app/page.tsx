import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { formatMoney } from "@/lib/format";
import type { Balance, Settlement } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const hasKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !hasKey) {
    return (
      <main className="mx-auto max-w-2xl px-6 py-16">
        <h1 className="text-2xl font-semibold">Europe Trip Money</h1>
        <p className="mt-4 text-sm opacity-80">
          Add your Supabase credentials to{" "}
          <code className="rounded bg-black/10 px-1 py-0.5">.env.local</code>{" "}
          and restart the dev server.
        </p>
      </main>
    );
  }

  const supabase = await createClient();

  const [balancesRes, settlementsRes] = await Promise.all([
    supabase.from("v_balances").select("*"),
    supabase.rpc("suggest_settlements"),
  ]);
  const balances: Balance[] = balancesRes.data ?? [];
  const settlements = (settlementsRes.data ?? []) as Settlement[];

  return (
    <main className="mx-auto max-w-3xl px-6 py-12 space-y-12">
      <header className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">Europe Trip Money</h1>
          <p className="mt-2 text-sm opacity-70">
            Live balances and settlement plan for the 7-person trip.
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href="/expenses"
            className="rounded-md border border-black/15 dark:border-white/15 px-3 py-2 text-sm hover:bg-black/5 dark:hover:bg-white/5"
          >
            Expenses
          </Link>
          <Link
            href="/expenses/new"
            className="rounded-md bg-emerald-600 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-700"
          >
            + Add expense
          </Link>
        </div>
      </header>

      <section>
        <h2 className="text-lg font-semibold mb-3">Balances</h2>
        <div className="overflow-hidden rounded-lg border border-black/10 dark:border-white/10">
          <table className="w-full text-sm">
            <thead className="bg-black/5 dark:bg-white/5">
              <tr>
                <th className="px-4 py-2 text-left">Person</th>
                <th className="px-4 py-2 text-right">Paid</th>
                <th className="px-4 py-2 text-right">Owed</th>
                <th className="px-4 py-2 text-right">Balance</th>
              </tr>
            </thead>
            <tbody>
              {balances.map((b) => (
                <tr
                  key={b.person}
                  className="border-t border-black/10 dark:border-white/10"
                >
                  <td className="px-4 py-2">{b.person}</td>
                  <td className="px-4 py-2 text-right tabular-nums">
                    {formatMoney(Number(b.paid))}
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums">
                    {formatMoney(Number(b.owed))}
                  </td>
                  <td
                    className={
                      "px-4 py-2 text-right tabular-nums font-medium " +
                      (Number(b.balance) > 0
                        ? "text-emerald-600"
                        : Number(b.balance) < 0
                          ? "text-rose-600"
                          : "")
                    }
                  >
                    {formatMoney(Number(b.balance))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2 className="text-lg font-semibold mb-3">Suggested Settlements</h2>
        {settlements.length > 0 ? (
          <ul className="space-y-2">
            {settlements.map((s, i) => (
              <li
                key={i}
                className="flex items-center justify-between rounded-md border border-black/10 dark:border-white/10 px-4 py-2 text-sm"
              >
                <span>
                  <strong>{s.debtor}</strong> pays <strong>{s.creditor}</strong>
                </span>
                <span className="tabular-nums font-medium">
                  {formatMoney(Number(s.amount))}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm opacity-70">
            Nothing to settle — all balances are zero.
          </p>
        )}
      </section>
    </main>
  );
}
