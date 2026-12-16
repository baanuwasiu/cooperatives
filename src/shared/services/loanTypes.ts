// Loan products (loan policy settings) read from the Django API.
//
// `fetchAvailableLoanTypes` is the member/assist list: active, member-visible
// products only, already ordered by the server. It is the single source the loan
// wizard and the admin assist dialog should use; neither should hardcode a type.

import { apiRequest } from "@/shared/lib/api";
import { supabase } from "@/shared/integrations/supabase/client";

export type LoanTypeOption = {
  id: string;
  code: string;
  label: string;
  ledger_type: string;
  is_active: boolean;
  default_profit_rate: string;
  default_tenor_months: number | null;
  sort_order: number;
  member_visible: boolean;
  ledger_active: boolean;
  ledger_label: string;
};

/** A loan ledger type, including ones hidden from new member applications. */
export type LoanLedgerType = {
  ledger_type: string;
  label: string;
  member_visible: boolean;
  sort_order: number;
};

type Paginated<T> = {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
};

function unwrap<T>(data: Paginated<T> | T[]): T[] {
  return Array.isArray(data) ? data : (data.results ?? []);
}

/** Active + member-visible products for the member portal and admin assist. */
export async function fetchAvailableLoanTypes(): Promise<LoanTypeOption[]> {
  return apiRequest<LoanTypeOption[]>("/v1/loan-types/available/");
}

/** Full product list for the admin Loan Policy screen. */
export async function fetchLoanTypes(): Promise<LoanTypeOption[]> {
  const data = await apiRequest<Paginated<LoanTypeOption> | LoanTypeOption[]>(
    "/v1/loan-types/",
  );
  return unwrap(data);
}

/**
 * Every active loan ledger type, including ones not currently offered to members.
 *
 * The History tab needs this to show a legacy balance held under a product that
 * has since been hidden; the application wizard still uses the member-visible
 * list above.
 */
export async function fetchLoanLedgerTypes(): Promise<LoanLedgerType[]> {
  const { data, error } = await supabase
    .from("ledger_type_map")
    .select("ledger_type,label,member_visible,sort_order")
    .eq("category_slug", "loans")
    .eq("active", true)
    .order("sort_order", { ascending: true });
  if (error) throw error;
  return (data ?? []) as LoanLedgerType[];
}
