import { supabase } from "@/shared/integrations/supabase/client";
import { apiRequest } from "@/shared/lib/api";
import type { Database } from "@/shared/integrations/supabase/types";

export type DbCategory = Database["public"]["Tables"]["account_categories"]["Row"];
export type DbSubcategory = Database["public"]["Tables"]["account_subcategories"]["Row"];
export type DbAccount = Database["public"]["Tables"]["accounts"]["Row"];

export type CategoryKind = "Asset" | "Liability" | "Equity" | "Income" | "Expense";
export type NormalSide = "Debit" | "Credit";

export type LoadedChart = {
  categories: (DbCategory & {
    subcategories: (DbSubcategory & { accounts: DbAccount[] })[];
  })[];
};

/** Fetch the full chart-of-accounts tree in one call. */
export async function fetchChart(): Promise<LoadedChart> {
  const [{ data: cats, error: e1 }, { data: subs, error: e2 }, { data: accts, error: e3 }] =
    await Promise.all([
      supabase.from("account_categories").select("*").order("sort_order"),
      supabase.from("account_subcategories").select("*").order("sort_order"),
      supabase.from("accounts").select("*").order("code"),
    ]);
  if (e1) throw e1;
  if (e2) throw e2;
  if (e3) throw e3;

  const subsByCat = new Map<string, (DbSubcategory & { accounts: DbAccount[] })[]>();
  for (const s of subs ?? []) {
    const arr = subsByCat.get(s.category_id) ?? [];
    arr.push({ ...s, accounts: [] });
    subsByCat.set(s.category_id, arr);
  }
  for (const a of accts ?? []) {
    for (const list of subsByCat.values()) {
      const sub = list.find((s) => s.id === a.subcategory_id);
      if (sub) {
        sub.accounts.push(a);
        break;
      }
    }
  }
  return {
    categories: (cats ?? []).map((c) => ({
      ...c,
      subcategories: subsByCat.get(c.id) ?? [],
    })),
  };
}

// ─── Category CRUD ───────────────────────────────────────────────────

export async function createCategory(input: {
  name: string;
  code: string;
  kind: CategoryKind;
  normal_side: NormalSide;
  sort_order: number;
}) {
  const { data, error } = await supabase
    .from("account_categories")
    .insert(input)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function updateCategory(
  id: string,
  updates: Partial<{ name: string; code: string; kind: CategoryKind; normal_side: NormalSide; sort_order: number }>
) {
  const { error } = await supabase.from("account_categories").update(updates).eq("id", id);
  if (error) throw error;
}

export async function deleteCategory(id: string) {
  const { error } = await supabase.from("account_categories").delete().eq("id", id);
  if (error) throw error;
}

// ─── Subcategory CRUD ────────────────────────────────────────────────

export async function createSubcategory(input: {
  category_id: string;
  name: string;
  code: string;
  sort_order: number;
}) {
  const { data, error } = await supabase
    .from("account_subcategories")
    .insert(input)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function updateSubcategory(
  id: string,
  updates: Partial<{ name: string; code: string; sort_order: number }>
) {
  const { error } = await supabase.from("account_subcategories").update(updates).eq("id", id);
  if (error) throw error;
}

export async function deleteSubcategory(id: string) {
  const { error } = await supabase.from("account_subcategories").delete().eq("id", id);
  if (error) throw error;
}

// ─── Account CRUD ────────────────────────────────────────────────────

export async function createAccount(input: {
  subcategory_id: string;
  code: string;
  name: string;
  description?: string | null;
  is_control?: boolean;
  is_system?: boolean;
  linked_ledger_type?: string | null;
  member_id?: string | null;
  opening_balance?: number;
}) {
  const { data, error } = await supabase
    .from("accounts")
    .insert({
      subcategory_id: input.subcategory_id,
      code: input.code,
      name: input.name,
      description: input.description ?? null,
      is_control: input.is_control ?? false,
      is_active: true,
      is_system: input.is_system ?? false,
      linked_ledger_type: input.linked_ledger_type ?? null,
      member_id: input.member_id ?? null,
      opening_balance: input.opening_balance ?? 0,
    } as any)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function updateAccount(
  id: string,
  updates: Partial<{
    name: string;
    description: string | null;
    code: string;
    is_active: boolean;
  }>
) {
  const { error } = await supabase.from("accounts").update(updates).eq("id", id);
  if (error) throw error;
}

export async function deleteAccount(id: string) {
  const { error } = await supabase.from("accounts").delete().eq("id", id);
  if (error) throw error;
}

// ─── Reset ──────────────────────────────────────────────────────────

/**
 * Wipe the entire chart of accounts + all journal activity.
 * Order matters: children before parents to satisfy FKs.
 * Returns per-table deletion counts.
 */
export async function resetChartOfAccounts(): Promise<{
  journalLines: number;
  journalEntries: number;
  accounts: number;
  subcategories: number;
  categories: number;
  memberOpeningBalances: number;
}> {
  const NEVER = "00000000-0000-0000-0000-000000000000";

  const del = async (
    table:
      | "journal_lines"
      | "journal_entries"
      | "accounts"
      | "account_subcategories"
      | "account_categories"
      | "member_opening_balances"
  ) => {
    // count first (best-effort — RLS may hide rows)
    const { count } = await supabase.from(table).select("*", { count: "exact", head: true });
    const { error } = await supabase.from(table).delete().neq("id", NEVER);
    if (error) throw new Error(`${table}: ${error.message}`);
    return count ?? 0;
  };

  const journalLines = await del("journal_lines");
  const journalEntries = await del("journal_entries");
  let memberOpeningBalances = 0;
  try {
    memberOpeningBalances = await del("member_opening_balances");
  } catch {
    /* table may not exist in some envs */
  }
  const accounts = await del("accounts");
  const subcategories = await del("account_subcategories");
  const categories = await del("account_categories");

  return { journalLines, journalEntries, accounts, subcategories, categories, memberOpeningBalances };
}

// ─── Seeding ─────────────────────────────────────────────────────────

export type ChartEmptinessReport = {
  isEmpty: boolean;
  counts: {
    categories: number;
    subcategories: number;
    accounts: number;
    journalEntries: number;
    journalLines: number;
  };
};

async function countTable(
  table: "account_categories" | "account_subcategories" | "accounts" | "journal_entries" | "journal_lines"
): Promise<number> {
  const { count, error } = await supabase.from(table).select("*", { count: "exact", head: true });
  if (error) throw error;
  return count ?? 0;
}

export async function getChartEmptinessReport(): Promise<ChartEmptinessReport> {
  const [c, s, a, je, jl] = await Promise.all([
    countTable("account_categories"),
    countTable("account_subcategories"),
    countTable("accounts"),
    countTable("journal_entries"),
    countTable("journal_lines"),
  ]);
  return {
    isEmpty: c === 0 && s === 0 && a === 0 && je === 0 && jl === 0,
    counts: { categories: c, subcategories: s, accounts: a, journalEntries: je, journalLines: jl },
  };
}

export type SeedTreeInput = {
  categoryDigits: number;
  subcategoryDigits: number;
  accountDigits: number;
  categories: {
    name: string;
    kind: CategoryKind;
    normalSide: NormalSide;
    prefix: number;
    subcategories: {
      name: string;
      prefix: number;
      accounts: { name: string; description?: string | null; code?: string }[];
    }[];
  }[];
};

/** Insert a full chart of accounts. Best-effort client-side rollback on failure. */
export async function seedChartOfAccounts(
  _tree: SeedTreeInput
): Promise<{ categories: number; subcategories: number; accounts: number }> {
  // Seeding is server-side now, and the canonical chart is authoritative — the client's
  // tree shape is kept for signature compatibility but not used. The browser used to
  // write these rows itself with single-digit subcategory codes, which after the 2-digit
  // change would have produced codes the slot allocator could not read.
  //
  // `_tree` is ignored deliberately: the server seeds all five categories, twenty
  // subcategories, the organisation accounts and the Ledger skeleton at the configured
  // width, and is idempotent, so a chart that is already complete is left untouched.
  const result = await apiRequest<{
    categories: number;
    subcategories: number;
    accounts: number;
    ledgers: number;
    types: number;
    unchanged: number;
  }>("/v1/seed-chart/", { method: "POST", body: {} });

  return {
    categories: result.categories,
    subcategories: result.subcategories,
    accounts: result.accounts,
  };
}

// ─── Ledger Type Map sync ────────────────────────────────────────────

export type LedgerTypeMapUpsert = {
  ledger_type: string;
  label: string;
  category_code: string;
  subcategory_code: string;
  sort_order: number;
  scope?: "member" | "vendor";
};

/**
 * Replace the active ledger_type_map with the given rows.
 * Called after a chart seed so per-member account provisioning knows which
 * category/subcategory codes to use for each ledger type.
 */
export async function syncLedgerTypeMap(rows: LedgerTypeMapUpsert[]): Promise<void> {
  // Deactivate everything first so removed ledger types stop being provisioned.
  const { error: deErr } = await (supabase as any)
    .from("ledger_type_map")
    .update({ active: false })
    .neq("ledger_type", "");
  if (deErr) throw deErr;

  if (rows.length === 0) return;

  const payload = rows.map((r) => ({
    ledger_type: r.ledger_type,
    label: r.label,
    category_code: r.category_code,
    subcategory_code: r.subcategory_code,
    control_account_code: null,
    member_code_prefix: `${r.category_code}${r.subcategory_code}`,
    active: true,
    sort_order: r.sort_order,
    scope: r.scope ?? "member",
  }));

  const { error } = await (supabase as any)
    .from("ledger_type_map")
    .upsert(payload, { onConflict: "ledger_type" });
  if (error) throw error;
}


// ─── Compulsory account verification / top-up ────────────────────────

export type ChartTopUpResult = {
  created: { categories: string[]; subcategories: string[]; accounts: string[] };
  missing: { categories: string[]; subcategories: string[]; accounts: string[] };
};

const norm = (s: string) => s.trim().toLowerCase();

/**
 * Compare the live chart against a required tree.
 * `apply = false` reports what is missing; `apply = true` also creates it.
 * Existing categories/sub-categories/accounts are never modified.
 */
export async function verifyCompulsoryChart(
  tree: SeedTreeInput,
  apply: boolean
): Promise<ChartTopUpResult> {
  const pad = (n: number, d: number) => String(n).padStart(d, "0");
  const chart = await fetchChart();
  const res: ChartTopUpResult = {
    created: { categories: [], subcategories: [], accounts: [] },
    missing: { categories: [], subcategories: [], accounts: [] },
  };

  for (const c of tree.categories) {
    let cat = chart.categories.find((x) => norm(x.name) === norm(c.name));
    if (!cat) {
      res.missing.categories.push(c.name);
      if (!apply) continue;
      const catCode = pad(c.prefix, tree.categoryDigits) + "0".repeat(tree.subcategoryDigits);
      const created = await createCategory({
        name: c.name,
        code: catCode,
        kind: c.kind,
        normal_side: c.normalSide,
        sort_order: c.prefix,
      });
      cat = { ...created, subcategories: [] } as any;
      res.created.categories.push(c.name);
    }
    if (!cat) continue;

    const catPrefix = cat.code.slice(0, tree.categoryDigits);
    let nextSub =
      Math.max(
        0,
        ...cat.subcategories.map((s) =>
          parseInt(s.code.slice(tree.categoryDigits, tree.categoryDigits + tree.subcategoryDigits), 10) || 0
        )
      ) + 1;

    for (const s of c.subcategories) {
      let sub = cat.subcategories.find((x) => norm(x.name) === norm(s.name));
      const subLabel = `${c.name} › ${s.name}`;
      if (!sub) {
        res.missing.subcategories.push(subLabel);
        if (!apply) continue;
        const created = await createSubcategory({
          category_id: cat.id,
          name: s.name,
          code: catPrefix + pad(nextSub, tree.subcategoryDigits),
          sort_order: nextSub,
        });
        sub = { ...created, accounts: [] } as any;
        cat.subcategories.push(sub as any);
        nextSub++;
        res.created.subcategories.push(subLabel);
      }
      if (!sub) continue;

      const subPrefix = sub.code.slice(0, tree.categoryDigits + tree.subcategoryDigits);
      let nextAcct =
        Math.max(
          0,
          ...sub.accounts.map((a) => parseInt(a.code.slice(subPrefix.length), 10) || 0)
        ) + 1;

      for (const a of s.accounts) {
        const exists = sub.accounts.some((x) => norm(x.name) === norm(a.name));
        if (exists) continue;
        const label = `${subLabel} › ${a.name}`;
        res.missing.accounts.push(label);
        if (!apply) continue;
        const created = await createAccount({
          subcategory_id: sub.id,
          code: subPrefix + pad(nextAcct, tree.accountDigits),
          name: a.name,
          description: a.description ?? null,
        });
        sub.accounts.push(created as any);
        nextAcct++;
        res.created.accounts.push(label);
      }
    }
  }

  return res;
}