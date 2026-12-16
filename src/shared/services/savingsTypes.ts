// Savings ledger types from the admin ledger configuration.
//
// The Savings page should build its tabs from this list (intersected with the
// accounts the member actually holds), not from a hardcoded monthly/target pair.

import { supabase } from "@/shared/integrations/supabase/client";

export type SavingsTypeOption = {
  ledger_type: string;
  label: string;
  sort_order: number;
  category_slug: string;
};

export async function fetchSavingsTypes(): Promise<SavingsTypeOption[]> {
  const { data, error } = await supabase
    .from("ledger_type_map")
    .select("ledger_type,label,sort_order,category_slug,active,member_visible")
    .eq("category_slug", "savings")
    .eq("active", true)
    // Do not filter on `member_visible`: a member may already hold an account
    // under a type that is no longer offered. The page hides types with no
    // account, so existing balances stay visible without exposing unused ones.
    .order("sort_order", { ascending: true });
  if (error) throw error;
  return (data ?? []) as SavingsTypeOption[];
}
