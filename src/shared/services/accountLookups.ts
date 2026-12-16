// Account → subcategory → category lookups, without embedded joins.
//
// Five call sites used:
//
//   .from("accounts").select(`id, code, name, ...,
//      account_subcategories!inner(account_categories!inner(normal_side))`)
//
// The adapter cannot express nested selects. Both lookup tables are small reference
// data, so fetching them once and joining in memory is cheaper than the join was: it
// is two flat requests regardless of how many accounts are involved.
//
// `!inner` semantics are preserved by callers: an account whose subcategory or
// category is missing is treated as unresolvable rather than defaulted silently.

import { supabase } from "@/shared/integrations/supabase/client";

export type CategoryRow = {
  id: string;
  name?: string;
  code?: string;
  normal_side?: "Debit" | "Credit";
};

export type SubcategoryRow = {
  id: string;
  name?: string;
  code?: string;
  category_id?: string;
};

export type CategoryIndex = {
  subcategoryById: Map<string, SubcategoryRow>;
  categoryById: Map<string, CategoryRow>;
};

export async function loadCategoryIndex(): Promise<CategoryIndex> {
  const [{ data: subs, error: sErr }, { data: cats, error: cErr }] = await Promise.all([
    supabase.from("account_subcategories").select("id, name, code, category_id"),
    supabase.from("account_categories").select("id, name, code, normal_side"),
  ]);
  if (sErr) throw sErr;
  if (cErr) throw cErr;

  return {
    subcategoryById: new Map(
      ((subs ?? []) as SubcategoryRow[]).map((s) => [s.id, s]),
    ),
    categoryById: new Map(
      ((cats ?? []) as CategoryRow[]).map((c) => [c.id, c]),
    ),
  };
}

/** Resolve an account's category through its `subcategory_id`. */
export function categoryOfAccount(
  account: { subcategory_id?: string | null },
  index: CategoryIndex,
): CategoryRow | null {
  if (!account.subcategory_id) return null;
  const sub = index.subcategoryById.get(account.subcategory_id);
  if (!sub?.category_id) return null;
  return index.categoryById.get(sub.category_id) ?? null;
}

/**
 * Normal side, defaulting to Debit exactly as the previous embedded-join code did
 * (`?? "Debit"`) so existing balances do not shift for uncategorised accounts.
 */
export function normalSideOfAccount(
  account: { subcategory_id?: string | null },
  index: CategoryIndex,
): "Debit" | "Credit" {
  return categoryOfAccount(account, index)?.normal_side ?? "Debit";
}
