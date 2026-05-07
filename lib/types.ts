// ============================================================================
// Hand-written types matching supabase/migrations/*.sql
// Regenerate with `supabase gen types typescript` later if you add tables.
// ============================================================================

export const PEOPLE = [
  "Vu",
  "Tien",
  "Tuan",
  "Yen",
  "Thu",
  "Viet",
  "Hai",
] as const;

export type Person = (typeof PEOPLE)[number];

// ----- Row shapes -----

export type Expense = {
  id: string;
  description: string;
  amount: number;
  category: string | null;
  paid_by: Person;
  spent_on: string; // ISO date
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export type ExpenseInsert = {
  description: string;
  amount: number;
  category?: string | null;
  paid_by: Person;
  spent_on?: string;
  notes?: string | null;
};

export type ExpenseSplit = {
  id: string;
  expense_id: string;
  person: Person;
  share_amount: number;
  created_at: string;
};

export type ExpenseSplitInsert = {
  expense_id: string;
  person: Person;
  share_amount: number;
};

export type Balance = {
  person: Person;
  paid: number;
  owed: number;
  balance: number;
};

export type PairwiseDebt = {
  debtor: Person;
  creditor: Person;
  amount: number;
};

export type Settlement = {
  debtor: Person;
  creditor: Person;
  amount: number;
};

/**
 * One row in the lazy-loaded "what does <Person> owe?" breakdown shown when a
 * balance row is expanded on the home page.
 */
export type PersonExpenseShare = {
  expense_id: string;
  description: string;
  spent_on: string; // ISO date
  amount: number; // total of the parent expense, in VND
  share_amount: number; // this person's share, in VND
  paid_by: Person;
};

// ----- Database type for the Supabase client generic -----

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "12";
  };
  public: {
    Tables: {
      expenses: {
        Row: Expense;
        Insert: ExpenseInsert;
        Update: Partial<ExpenseInsert>;
        Relationships: [];
      };
      expense_splits: {
        Row: ExpenseSplit;
        Insert: ExpenseSplitInsert;
        Update: Partial<ExpenseSplitInsert>;
        Relationships: [
          {
            foreignKeyName: "expense_splits_expense_id_fkey";
            columns: ["expense_id"];
            referencedRelation: "expenses";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      v_balances: { Row: Balance; Relationships: [] };
      v_pairwise_debts: { Row: PairwiseDebt; Relationships: [] };
    };
    Functions: {
      suggest_settlements: {
        Args: Record<PropertyKey, never>;
        Returns: Settlement[];
      };
      replace_expense_splits: {
        Args: {
          p_expense_id: string;
          p_description: string;
          p_amount: number;
          p_paid_by: Person;
          p_spent_on: string;
          p_category: string | null;
          p_notes: string | null;
          p_splits: { person: Person; share_amount: number }[];
        };
        Returns: undefined;
      };
    };
    Enums: {
      person: Person;
    };
    CompositeTypes: Record<string, never>;
  };
};
