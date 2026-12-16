import { supabase } from "@/shared/integrations/supabase/client";

export type LoanVisibilityRow = {
  ledger_type: string;
  label: string;
  member_visible: boolean;
};

/**
 * Fetches member-visibility flags for loan + credit ledger types from ledger_type_map.
 * Returned map is keyed by ledger_type (e.g. "RegularLoans", "SpecialLoans").
 */
export async function fetchLedgerVisibility(): Promise<LoanVisibilityRow[]> {
  const { data, error } = await (supabase as any)
    .from("ledger_type_map")
    .select("ledger_type, label, member_visible, active")
    .eq("active", true);
  if (error) throw error;
  return (data ?? []) as LoanVisibilityRow[];
}

export async function setLedgerVisibility(ledgerType: string, memberVisible: boolean): Promise<void> {
  const { error } = await (supabase as any)
    .from("ledger_type_map")
    .update({ member_visible: memberVisible })
    .eq("ledger_type", ledgerType);
  if (error) throw error;
}

/** Map admin loan-category enum values to the ledger_type keys used in ledger_type_map. */
export const LOAN_CATEGORY_TO_LEDGER: Record<string, string> = {
  Regular: "RegularLoans",
  Special: "SpecialLoans",
  Ram: "RamLoans",
  Administrator: "AdministratorLoans",
};
