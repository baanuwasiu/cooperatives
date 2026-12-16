import { supabase } from "@/shared/integrations/supabase/client";
import { apiRequest } from "@/shared/lib/api";
import { invalidateLedgerMapCache, backfillAllMemberAccounts } from "./memberAccounts";
import { invalidateAccountCache } from "./journal";
import { loadCategoryIndex, normalSideOfAccount } from "./accountLookups";

/**
 * Admin-definable member ledgers.
 *
 * A "ledger" (group) such as Savings / Loans / Credit Purchases is a set of
 * ledger *types*. Every active member-scoped type has:
 *   • a row in `ledger_type_map`
 *   • a matching subcategory in the chart of accounts
 *   • one leaf account per member (auto-provisioned)
 *
 * Grouping metadata lives in `ledger_type_map.category_slug/category_label`
 * and the routable type slug in `ledger_type_map.type_slug`.
 */

export type LedgerScope = "member" | "vendor";

export type LedgerTypeDef = {
  ledgerType: string;
  label: string;
  typeSlug: string;
  categorySlug: string;
  categoryLabel: string;
  categoryCode: string;
  subcategoryCode: string;
  scope: LedgerScope;
  memberVisible: boolean;
  sortOrder: number;
  /** Leaf accounts currently linked to this ledger type. */
  accountCount: number;
  /** True when at least one linked account carries a journal line. */
  hasActivity: boolean;
  /** Net balance across linked accounts (normal side of the category). */
  balance: number;
};

export type LedgerGroupDef = {
  slug: string;
  label: string;
  categoryCode: string;
  scope: LedgerScope;
  types: LedgerTypeDef[];
};

export type CoaCategoryOption = {
  id: string;
  code: string;
  name: string;
  kind: string;
  normalSide: "Debit" | "Credit";
};

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function snakeify(value: string): string {
  return slugify(value).replace(/-/g, "_");
}

/** Chart-of-accounts categories that may host member ledgers. */
export async function listCoaCategories(): Promise<CoaCategoryOption[]> {
  const { data, error } = await supabase
    .from("account_categories")
    .select("id, code, name, kind, normal_side")
    .order("code");
  if (error) throw error;
  return (data ?? []).map((c: any) => ({
    id: c.id,
    code: String(c.code),
    name: c.name,
    kind: c.kind,
    normalSide: c.normal_side,
  }));
}

// ─── Read ───────────────────────────────────────────────────────────────────

type ApiLedgerType = {
  ledger_type: string;
  ledger_id: string;
  ledger_slug: string;
  ledger_title: string;
  label: string;
  audience: "members" | "staff";
  active: boolean;
  sort_order: number;
  category_code: string;
  subcategory_code: string;
  member_code_prefix: string;
  type_slug: string;
  leaf_count: number;
  has_postings: boolean;
};

type ApiLedger = {
  id: string;
  title: string;
  slug: string;
  accounting_kind: string;
  description: string;
  sort_order: number;
  is_active: boolean;
  category_code: string;
  normal_side: "Debit" | "Credit";
  type_count: number;
  free_slots: number[];
  types: ApiLedgerType[];
};

const KIND_BY_CATEGORY_CODE: Record<string, string> = {
  "1": "Asset",
  "2": "Liability",
  "3": "Equity",
  "4": "Income",
  "5": "Expense",
};

async function fetchLedgers(): Promise<ApiLedger[]> {
  const payload = await apiRequest<any>("/v1/ledgers/");
  const rows = Array.isArray(payload) ? payload : (payload?.results ?? []);
  return rows as ApiLedger[];
}

/**
 * Per-type balances, still read from the ledger itself.
 *
 * The Ledger API owns the *configuration* — titles, slots, audience — but a running
 * balance is a ledger question, not a configuration one, so it stays computed from
 * accounts and journal lines rather than being bolted onto the config endpoint.
 */
async function ledgerBalances(): Promise<
  Map<string, { count: number; hasActivity: boolean; balance: number }>
> {
  const [{ data: accts }, index] = await Promise.all([
    supabase
      .from("accounts")
      .select("id, linked_ledger_type, opening_balance, subcategory_id")
      .not("linked_ledger_type", "is", null)
      .eq("is_active", true),
    loadCategoryIndex(),
  ]);

  const rows = (accts ?? []) as any[];
  const accountIds = rows.map((a) => a.id);
  const sums = new Map<string, { debit: number; credit: number }>();
  const active = new Set<string>();

  if (accountIds.length) {
    const { data: lines, error } = await supabase
      .from("journal_lines")
      .select("account_id, debit, credit")
      .in("account_id", accountIds);
    if (!error) {
      for (const l of (lines ?? []) as any[]) {
        active.add(l.account_id);
        const cur = sums.get(l.account_id) ?? { debit: 0, credit: 0 };
        cur.debit += Number(l.debit ?? 0);
        cur.credit += Number(l.credit ?? 0);
        sums.set(l.account_id, cur);
      }
    }
  }

  const stats = new Map<string, { count: number; hasActivity: boolean; balance: number }>();
  for (const a of rows) {
    const key = a.linked_ledger_type as string;
    const side = normalSideOfAccount(a, index);
    const s = sums.get(a.id) ?? { debit: 0, credit: 0 };
    const opening = Number(a.opening_balance ?? 0);
    const balance =
      side === "Debit" ? opening + s.debit - s.credit : opening + s.credit - s.debit;
    const cur = stats.get(key) ?? { count: 0, hasActivity: false, balance: 0 };
    cur.count += 1;
    cur.hasActivity = cur.hasActivity || active.has(a.id);
    cur.balance += balance;
    stats.set(key, cur);
  }
  return stats;
}

function toTypeDef(
  t: ApiLedgerType,
  stat: { count: number; hasActivity: boolean; balance: number },
): LedgerTypeDef {
  return {
    ledgerType: t.ledger_type,
    label: t.label,
    typeSlug: t.type_slug || slugify(t.label),
    categorySlug: t.ledger_slug,
    categoryLabel: t.ledger_title,
    categoryCode: String(t.category_code),
    subcategoryCode: String(t.subcategory_code),
    // `member_visible` is the audience: members = everyone, staff = restricted.
    scope: "member" as LedgerScope,
    memberVisible: t.audience === "members",
    sortOrder: Number(t.sort_order ?? 0),
    accountCount: stat.count,
    hasActivity: stat.hasActivity,
    balance: stat.balance,
  };
}

export async function listLedgerDefinitions(): Promise<LedgerGroupDef[]> {
  const [ledgers, balances] = await Promise.all([fetchLedgers(), ledgerBalances()]);

  return ledgers
    .filter((l) => l.is_active)
    .sort((a, b) => a.sort_order - b.sort_order || a.title.localeCompare(b.title))
    .map((ledger) => ({
      slug: ledger.slug,
      label: ledger.title,
      categoryCode: String(ledger.category_code),
      scope: "member" as LedgerScope,
      types: (ledger.types ?? [])
        .filter((t) => t.active)
        .sort((a, b) => a.sort_order - b.sort_order || a.label.localeCompare(b.label))
        .map((t) =>
          toTypeDef(
            t,
            balances.get(t.ledger_type) ?? { count: 0, hasActivity: false, balance: 0 },
          ),
        ),
    }));
}

// ─── Write ──────────────────────────────────────────────────────────────────

export type CreateLedgerTypeInput = {
  label: string;
  /** Existing group slug, or a new one when creating a fresh ledger. */
  categorySlug: string;
  categoryLabel: string;
  /** Chart category prefix (e.g. "1" for Assets). Required for a new group. */
  categoryCode?: string;
  scope?: LedgerScope;
  memberVisible?: boolean;
};

/**
 * Create a ledger type, creating its parent Ledger when the group does not exist yet.
 *
 * The panel calls this for both "New ledger" and "Add type", which is why the parent is
 * resolved-or-created here. Everything that decides a code — the next free subcategory
 * slot, the width from the account-code format, the slot cap — is server-side, so two
 * administrators adding a type at the same moment cannot be handed the same slot.
 */
export async function createLedgerType(input: CreateLedgerTypeInput): Promise<LedgerTypeDef> {
  const label = input.label.trim();
  if (!label) throw new Error("Name is required.");

  let ledger = (await fetchLedgers()).find((l) => l.slug === input.categorySlug);

  if (!ledger) {
    const kind = KIND_BY_CATEGORY_CODE[String(input.categoryCode ?? "")];
    if (!kind) throw new Error("Select the chart-of-accounts category for this ledger.");
    ledger = await apiRequest<ApiLedger>("/v1/ledgers/", {
      method: "POST",
      body: {
        title: input.categoryLabel || label,
        slug: input.categorySlug,
        accounting_kind: kind,
      },
    });
  }

  const created = await apiRequest<ApiLedgerType>(`/v1/ledgers/${ledger.id}/types/`, {
    method: "POST",
    body: {
      label,
      audience: input.memberVisible === false ? "staff" : "members",
    },
  });

  invalidateLedgerMapCache();
  invalidateAccountCache();

  return toTypeDef(created, { count: 0, hasActivity: false, balance: 0 });
}

/** Rename a ledger type. Codes and journals are untouched; the server syncs the chart. */
export async function renameLedgerType(ledgerType: string, label: string): Promise<void> {
  const next = label.trim();
  if (!next) throw new Error("Name is required.");

  await apiRequest(`/v1/ledger-types/${encodeURIComponent(ledgerType)}/`, {
    method: "PATCH",
    body: { label: next },
  });

  invalidateLedgerMapCache();
  invalidateAccountCache();
}

/** Rename a whole Ledger (display only — slugs and codes stay). */
export async function renameLedgerGroup(categorySlug: string, label: string): Promise<void> {
  const next = label.trim();
  if (!next) throw new Error("Name is required.");

  const ledger = (await fetchLedgers()).find((l) => l.slug === categorySlug);
  if (!ledger) throw new Error("That ledger no longer exists.");

  await apiRequest(`/v1/ledgers/${ledger.id}/`, {
    method: "PATCH",
    body: { title: next },
  });
  invalidateLedgerMapCache();
}

/**
 * Change a type's audience.
 *
 * Refused server-side once any leaf carries a journal line — the balance would have to be
 * reinterpreted. The thrown message explains that and tells the administrator to create
 * another type.
 */
export async function setLedgerTypeVisibility(
  ledgerType: string,
  visible: boolean,
): Promise<{ removed_leaves?: number }> {
  const result = await apiRequest<{ changed: boolean; removed_leaves: number }>(
    `/v1/ledger-types/${encodeURIComponent(ledgerType)}/audience/`,
    { method: "POST", body: { audience: visible ? "members" : "staff" } },
  );
  invalidateLedgerMapCache();
  return result;
}

/**
 * Delete a ledger type. The server refuses when it still holds member accounts or a loan
 * type points at it, and frees the chart slot when nothing else uses it.
 */
export async function deleteLedgerType(ledgerType: string): Promise<void> {
  await apiRequest(`/v1/ledger-types/${encodeURIComponent(ledgerType)}/`, {
    method: "DELETE",
  });
  invalidateLedgerMapCache();
  invalidateAccountCache();
}

/**
 * Every member must hold an account for every active member ledger type — run after
 * creating a ledger or type.
 */
export async function provisionAllMembersForLedgers() {
  invalidateLedgerMapCache();
  return backfillAllMemberAccounts();
}
