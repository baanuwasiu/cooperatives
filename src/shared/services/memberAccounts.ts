import { supabase } from "@/shared/integrations/supabase/client";
import { invalidateAccountCache } from "./journal";
import { fetchPostedTotals, totalsByAccount } from "./postedTotals";

/**
 * Attach each subcategory's parent category.
 *
 * Replaces the PostgREST embedded join `category:account_categories(code)`, which the
 * adapter cannot express. Both tables are small reference data, so joining in memory
 * costs nothing and removes a round trip rather than adding one.
 */
function withCategory(subcategories: any[], categories: any[]): any[] {
  const byId = new Map<string, any>(categories.map((c) => [c.id, c]));
  return subcategories.map((s) => ({
    ...s,
    category: byId.get(s.category_id) ?? null,
  }));
}

/**
 * Per-member account auto-provisioning.
 *
 * Reads the ledger_type_map table for the (category_code, subcategory_code)
 * pair per ledger type. The 6-digit per-member account code is
 * `${category_code}${subcategory_code}${pad4(staff_id)}` (e.g. 311234).
 *
 * All-or-nothing provisioning is done server-side via the
 * `public.provision_member_accounts(uuid)` RPC. This module wraps the RPC
 * and exposes a readiness check the UI uses to render banners.
 */

export type LedgerType =
  | "monthly_savings"
  | "target_savings"
  | "regular_loans"
  | "special_loans"
  | "ram_loans"
  | "admin_loans"
  | "credit_sales"
  | "account_payables";

export type LedgerMapRow = {
  ledger_type: LedgerType;
  label: string;
  category_code: string;
  subcategory_code: string;
  control_account_code: string | null;
  member_code_prefix: string;
  active: boolean;
  scope?: "member" | "vendor";
};

let ledgerMapCache: LedgerMapRow[] | null = null;

export async function loadLedgerMap(force = false): Promise<LedgerMapRow[]> {
  if (ledgerMapCache && !force) return ledgerMapCache;
  const { data, error } = await (supabase as any)
    .from("ledger_type_map")
    .select("*")
    .eq("active", true);
  if (error) throw error;
  const rows = ((data ?? []) as unknown) as LedgerMapRow[];
  // Only member-scoped ledgers are auto-provisioned per member.
  ledgerMapCache = rows.filter((r) => (r.scope ?? "member") === "member");
  return ledgerMapCache;
}

export function invalidateLedgerMapCache() { ledgerMapCache = null; }

function pad4(staffId: string | number | null | undefined): string {
  const digits = String(staffId ?? "").replace(/\D/g, "");
  return digits.padStart(4, "0").slice(-4);
}

export function memberAccountCode(row: LedgerMapRow, staffId: string): string {
  return `${row.category_code}${row.subcategory_code}${pad4(staffId)}`;
}

type CategoryCodeRow = { id?: string; code: string | number | null };
type SubcategoryCodeRow = {
  id?: string;
  code: string | number | null;
  category_id?: string | null;
  category?: { code: string | number | null } | { code: string | number | null }[] | null;
};

function rowCode(value: string | number | null | undefined): string {
  return String(value ?? "").trim();
}

function categoryCodeFromSub(row: SubcategoryCodeRow): string {
  const category = Array.isArray(row.category) ? row.category[0] : row.category;
  return rowCode(category?.code);
}

function resolveLedgerControl(
  row: LedgerMapRow,
  categories: CategoryCodeRow[],
  subcategories: SubcategoryCodeRow[],
): { category: CategoryCodeRow | null; subcategory: SubcategoryCodeRow | null; expectedPrefix: string } {
  const mapCat = rowCode(row.category_code);
  const mapSub = rowCode(row.subcategory_code);

  const category = categories.find((cat) => rowCode(cat.code).startsWith(mapCat)) ?? null;
  if (!category) return { category: null, subcategory: null, expectedPrefix: `${mapCat}${mapSub}` };

  const categoryCode = rowCode(category.code);
  const subcategory = subcategories.find((sub) => {
    const subCode = rowCode(sub.code);
    const subCategoryCode = categoryCodeFromSub(sub);
    const belongsToCategory = sub.category_id
      ? sub.category_id === category.id
      : subCategoryCode === categoryCode;

    return belongsToCategory && subCode.startsWith(mapCat) && subCode.slice(mapCat.length).startsWith(mapSub);
  }) ?? null;

  return { category, subcategory, expectedPrefix: `${mapCat}${mapSub}` };
}

// ─── Readiness check ────────────────────────────────────────────

export type MissingItem = {
  ledger_type: LedgerType;
  label: string;
  reason: string;
};

export type ProvisioningStatus = {
  ready: boolean;                 // all controls exist AND all member accounts exist
  controlsReady: boolean;         // categories + subcategories exist for every active ledger
  missingControls: MissingItem[]; // categories/subcategories not yet set up
  missingAccounts: MissingItem[]; // controls exist but this member has no leaf yet
};

export async function checkMemberProvisioningReadiness(
  memberId: string,
): Promise<ProvisioningStatus> {
  const [map, member] = await Promise.all([
    loadLedgerMap(true),
    supabase.from("members").select("id, staff_id").eq("id", memberId).maybeSingle(),
  ]);
  if (member.error) throw member.error;
  if (!member.data) throw new Error("Member not found");

  const [{ data: cats }, { data: subs }, { data: accts }] = await Promise.all([
    supabase.from("account_categories").select("id, code"),
    supabase.from("account_subcategories").select("id, code, category_id"),
    supabase
      .from("accounts")
      .select("linked_ledger_type")
      .eq("member_id", memberId),
  ]);

  // The select used an embedded join (`category:account_categories(code)`); the adapter
  // cannot express that, and the categories are already fetched above. Joining in
  // memory is free here because both tables are small reference data.
  const subsWithCategory = withCategory((subs ?? []) as any[], (cats ?? []) as any[]);

  const existingTypes = new Set(
    (accts ?? []).map((r: any) => r.linked_ledger_type).filter(Boolean),
  );

  const missingControls: MissingItem[] = [];
  const missingAccounts: MissingItem[] = [];

  for (const row of map) {
    const control = resolveLedgerControl(row, (cats ?? []) as any[], subsWithCategory);
    if (!control.category || !control.subcategory) {
      missingControls.push({
        ledger_type: row.ledger_type,
        label: row.label,
        reason: !control.category
          ? `Category prefix ${row.category_code} not set up`
          : `Subcategory prefix ${control.expectedPrefix} not set up`,
      });
      continue;
    }
    if (!existingTypes.has(row.ledger_type)) {
      missingAccounts.push({
        ledger_type: row.ledger_type,
        label: row.label,
        reason: "Not yet provisioned",
      });
    }
  }

  const controlsReady = missingControls.length === 0;
  const ready = controlsReady && missingAccounts.length === 0;
  return { ready, controlsReady, missingControls, missingAccounts };
}

// ─── Provisioning (atomic via RPC) ──────────────────────────────

export type ProvisionResult = {
  memberId: string;
  staffId: string;
  created: { ledger_type: LedgerType; code: string }[];
  skipped: { ledger_type: LedgerType; reason: string }[];
};

export async function provisionMemberAccounts(memberId: string): Promise<ProvisionResult> {
  const { data, error } = await (supabase as any).rpc("provision_member_accounts", {
    p_member_id: memberId,
  });
  if (error) throw error;
  invalidateAccountCache();
  const out = (data ?? {}) as any;
  return {
    memberId,
    staffId: out.staff_id ?? "",
    created: out.created ?? [],
    skipped: out.skipped ?? [],
  };
}

// Backward-compatible alias used elsewhere in the codebase.
export const ensureMemberAccounts = provisionMemberAccounts;

export async function backfillAllMemberAccounts(): Promise<{
  totalMembers: number;
  totalCreated: number;
  errors: { memberId: string; message: string }[];
}> {
  const { data: members, error } = await supabase.from("members").select("id");
  if (error) throw error;

  let totalCreated = 0;
  const errors: { memberId: string; message: string }[] = [];

  for (const m of members ?? []) {
    try {
      const res = await provisionMemberAccounts(m.id);
      totalCreated += res.created.length;
    } catch (e: any) {
      errors.push({ memberId: m.id, message: e?.message ?? String(e) });
    }
  }
  return { totalMembers: members?.length ?? 0, totalCreated, errors };
}

// ─── Batched status across all members (for bulk provisioning UI) ───

export type MemberProvisioningStatus = {
  memberId: string;
  staffId: string;
  fullName: string;
  existingCount: number;
  expectedCount: number;
  missing: MissingItem[];
};

export type MembersProvisioningReport = {
  controlsReady: boolean;
  missingControls: MissingItem[];
  members: MemberProvisioningStatus[];
};

export async function listMembersProvisioningStatus(): Promise<MembersProvisioningReport> {
  const [map, membersRes, catsRes, subsRes, acctsRes] = await Promise.all([
    loadLedgerMap(true),
    supabase.from("members").select("id, staff_id, surname, other_names").order("staff_id"),
    supabase.from("account_categories").select("id, code"),
    supabase.from("account_subcategories").select("id, code, category_id"),
    supabase.from("accounts").select("member_id, linked_ledger_type"),
  ]);
  if (membersRes.error) throw membersRes.error;
  if (catsRes.error) throw catsRes.error;
  if (subsRes.error) throw subsRes.error;
  if (acctsRes.error) throw acctsRes.error;

  const missingControls: MissingItem[] = [];
  const activeMap: LedgerMapRow[] = [];
  const subsWithCategory = withCategory(
    (subsRes.data ?? []) as any[],
    (catsRes.data ?? []) as any[],
  );
  for (const row of map) {
    const control = resolveLedgerControl(row, (catsRes.data ?? []) as any[], subsWithCategory);
    if (!control.category || !control.subcategory) {
      missingControls.push({
        ledger_type: row.ledger_type,
        label: row.label,
        reason: !control.category
          ? `Category prefix ${row.category_code} not set up`
          : `Subcategory prefix ${control.expectedPrefix} not set up`,
      });
    } else {
      activeMap.push(row);
    }
  }

  const byMember = new Map<string, Set<string>>();
  for (const r of acctsRes.data ?? []) {
    if (!r.member_id || !r.linked_ledger_type) continue;
    if (!byMember.has(r.member_id)) byMember.set(r.member_id, new Set());
    byMember.get(r.member_id)!.add(r.linked_ledger_type);
  }

  const members: MemberProvisioningStatus[] = (membersRes.data ?? []).map((m: any) => {
    const have = byMember.get(m.id) ?? new Set();
    const missing: MissingItem[] = activeMap
      .filter((r) => !have.has(r.ledger_type))
      .map((r) => ({ ledger_type: r.ledger_type, label: r.label, reason: "Not yet provisioned" }));
    return {
      memberId: m.id,
      staffId: m.staff_id,
      fullName: `${m.surname ?? ""} ${m.other_names ?? ""}`.trim(),
      existingCount: activeMap.filter((r) => have.has(r.ledger_type)).length,
      expectedCount: activeMap.length,
      missing,
    };
  });

  return {
    controlsReady: missingControls.length === 0,
    missingControls,
    members,
  };
}


// ─── Lookup helpers used by recoveries / journal posting ────────

export async function getMemberAccountId(
  memberId: string,
  ledgerType: LedgerType,
): Promise<string | null> {
  const { data, error } = await supabase
    .from("accounts")
    .select("id")
    .eq("member_id", memberId)
    .eq("linked_ledger_type", ledgerType)
    .maybeSingle();
  if (error) throw error;
  return data?.id ?? null;
}

export async function ensureAndGetMemberAccountId(
  memberId: string,
  ledgerType: LedgerType,
): Promise<string> {
  let id = await getMemberAccountId(memberId, ledgerType);
  if (id) return id;
  await provisionMemberAccounts(memberId);
  id = await getMemberAccountId(memberId, ledgerType);
  if (!id) throw new Error(`Could not provision ${ledgerType} account for member ${memberId}`);
  return id;
}

// ─── Member balances (aggregated from posted journals) ───────────

export type MemberAccountBalance = {
  id: string;
  code: string;
  name: string;
  categoryName: string;
  categoryCode: string;
  normalSide: "Debit" | "Credit";
  linkedLedgerType: string | null;
  openingBalance: number;
  debit: number;
  credit: number;
  /** Signed balance in the account's normal direction (positive = on normal side). */
  balance: number;
};

export type MemberBalances = {
  accounts: MemberAccountBalance[];
  totals: {
    assets: number;
    liabilities: number;
    monthlySavings: number;
    targetSavings: number;
    outstandingLoans: number;
    creditSales: number;
  };
};

const LOAN_LEDGERS = new Set([
  "regular_loans",
  "special_loans",
  "ram_loans",
  "admin_loans",
]);

export async function getMemberAccountBalances(memberId: string): Promise<MemberBalances> {
  // This was a three-level embedded join:
  //   accounts -> account_subcategories!inner(... account_categories!inner(...))
  // The adapter cannot express nested selects, and the two lookup tables are small, so
  // they are fetched flat and joined in memory. `!inner` semantics are preserved by
  // dropping accounts whose subcategory or category is missing.
  const [{ data: accts, error }, { data: cats }, { data: subs }] = await Promise.all([
    supabase
      .from("accounts")
      .select("id, code, name, opening_balance, linked_ledger_type, subcategory_id, is_active")
      .eq("member_id", memberId)
      .eq("is_active", true)
      .order("code"),
    supabase.from("account_categories").select("id, name, code, normal_side"),
    supabase.from("account_subcategories").select("id, name, category_id"),
  ]);
  if (error) throw error;

  const categoryById = new Map<string, any>(
    ((cats ?? []) as any[]).map((c) => [c.id, c]),
  );
  const subcategoryById = new Map<string, any>(
    ((subs ?? []) as any[]).map((s) => [s.id, s]),
  );

  const rows = ((accts ?? []) as any[]).flatMap((a) => {
    const sub = subcategoryById.get(a.subcategory_id);
    const cat = sub ? categoryById.get(sub.category_id) : undefined;
    // Mirrors `!inner`: an account without a resolvable category is excluded.
    if (!sub || !cat) return [];
    return [{ ...a, account_subcategories: { ...sub, account_categories: cat } }];
  });

  const posted = await fetchPostedTotals(rows.map((r) => r.id));
  const sums = totalsByAccount(posted);

  const accounts: MemberAccountBalance[] = rows.map((a) => {
    const cat = a.account_subcategories?.account_categories ?? {};
    const side = (cat.normal_side as "Debit" | "Credit") ?? "Debit";
    const s = sums.get(a.id) ?? { debit: 0, credit: 0 };
    const opening = Number(a.opening_balance ?? 0);
    const balance =
      side === "Debit"
        ? opening + s.debit - s.credit
        : opening + s.credit - s.debit;
    return {
      id: a.id,
      code: a.code,
      name: a.name,
      categoryName: cat.name ?? "",
      categoryCode: String(cat.code ?? ""),
      normalSide: side,
      linkedLedgerType: a.linked_ledger_type ?? null,
      openingBalance: opening,
      debit: s.debit,
      credit: s.credit,
      balance,
    };
  });

  const totals = {
    assets: 0,
    liabilities: 0,
    monthlySavings: 0,
    targetSavings: 0,
    outstandingLoans: 0,
    creditSales: 0,
  };
  for (const a of accounts) {
    if (a.normalSide === "Debit") totals.assets += a.balance;
    else totals.liabilities += a.balance;
    if (a.linkedLedgerType === "monthly_savings") totals.monthlySavings += a.balance;
    if (a.linkedLedgerType === "target_savings") totals.targetSavings += a.balance;
    if (a.linkedLedgerType && LOAN_LEDGERS.has(a.linkedLedgerType)) totals.outstandingLoans += a.balance;
    if (a.linkedLedgerType === "credit_sales") totals.creditSales += a.balance;
  }
  return { accounts, totals };
}
