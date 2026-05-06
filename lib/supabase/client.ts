// Browser-side Supabase client. Uses the publishable (a.k.a. anon) key.
// Use this from Client Components ("use client").
import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@/lib/types";

// Supabase renamed "anon key" to "publishable key" — accept either.
const publishableKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export function createClient() {
  return createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    publishableKey,
  );
}
