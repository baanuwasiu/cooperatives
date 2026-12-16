import { supabase } from "@/shared/integrations/supabase/client";
import {
  loadCategoryIndex,
  normalSideOfAccount,
  type CategoryIndex,
} from "@/shared/services/accountLookups";
import { fetchStatementLines } from "@/shared/services/postedTotals";

export type LedgerAccountRow = {
  id: string; // account id
  memberId: string; // staff_id (or account code for vendors)
  fullName: string;
  accountNumber: string; // account code
  debits: number;
  credits: number;
  balance: number;
  transactions: LedgerTransaction[];
  // raw refs
  accountId: string;
  memberRowId: string | null;
};

export type LedgerTransaction = {
  date: string;
  particular: string;
  debit: number;
  credit: number;
  balance: number;
  entryId: string;
  entryNo: string;
  lineId: string;
  status?: string;
};

export type AccountStatement = {
  account: {
    id: string;
    code: string;
    name: string;
    normalSide: "Debit" | "Credit";
  };
  member: {
    id: string;
    staffId: string;
    fullName: string;
  } | null;
  openingBalance: number;
  transactions: LedgerTransaction[];
  totals: { debits: number; credits: number; balance: number };
};

/** Sign multiplier — for Debit-normal accounts, debits increase the balance. */
function sideSign(side: "Debit" | "Credit", debit: number, credit: number) {
  return side === "Debit" ? debit - credit : credit - debit;
}

/**
 * List all accounts linked to a given ledger (category/type),
 * with aggregated posted debits/credits and running balance.
 */
const SLUG_TO_LEDGER_TYPE: Record<string, string> = {
  "savings/monthly": "monthly_savings",
  "savings/target": "target_savings",
  "loans/regular": "regular_loans",
  "loans/special": "special_loans",
  "loans/ram": "ram_loans",
  "loans/admin": "admin_loans",
  "loans/administrator": "admin_loans",
  "credit-sales/default": "credit_sales",
  "credit-sales/credit-sales": "credit_sales",
  "payables/default": "account_payables",
  "payables/account-payables": "account_payables",
};

/**
 * Ledger definitions are admin-configurable, so the slug → ledger_type map is
 * refreshed at runtime from `ledger_type_map` (see LedgerConfigContext).
 */
export function registerLedgerSlugMap(map: Record<string, string>) {
  Object.assign(SLUG_TO_LEDGER_TYPE, map);
}

export function resolveLedgerTypeKey(categorySlug: string, typeSlug: string): string {
  const key = `${categorySlug}/${typeSlug}`;
  return SLUG_TO_LEDGER_TYPE[key] ?? key;
}

export async function listLedgerAccounts(
  categorySlug: string,
  typeSlug: string
): Promise<LedgerAccountRow[]> {
  const linkedKey = resolveLedgerTypeKey(categorySlug, typeSlug);

  const [{ data: accounts, error: accErr }, index] = await Promise.all([
    supabase
      .from("accounts")
      .select("id, code, name, opening_balance, member_id, subcategory_id, is_active")
      .eq("linked_ledger_type", linkedKey)
      .eq("is_active", true)
      .order("code"),
    loadCategoryIndex(),
  ]);

  if (accErr) throw accErr;
  const accts = (accounts ?? []) as any[];
  if (accts.length === 0) return [];

  // Fetch member info for accounts linked to members
  const memberIds = Array.from(new Set(accts.map((a) => a.member_id).filter(Boolean))) as string[];
  let membersById = new Map<string, { staff_id: string; full_name: string }>();
  if (memberIds.length) {
    const { data: members, error: mErr } = await supabase
      .from("members")
      .select("id, staff_id, surname, other_names")
      .in("id", memberIds);
    if (mErr) throw mErr;
    (members ?? []).forEach((m: any) =>
      membersById.set(m.id, {
        staff_id: m.staff_id,
        full_name: `${m.surname ?? ""} ${m.other_names ?? ""}`.trim(),
      })
    );
  }

  // Fetch all posted lines for these accounts, with entry headers flattened on.
  const accountIds = accts.map((a) => a.id);
  const statements = await fetchStatementLines(accountIds);

  const linesByAccount = new Map<string, any[]>();
  statements.forEach((l) => {
    const arr = linesByAccount.get(l.account_id) ?? [];
    arr.push(l);
    linesByAccount.set(l.account_id, arr);
  });

  return accts.map((a) => {
    const side = normalSideOfAccount(a, index);
    // Already ordered by entry date, entry number and line order by the endpoint.
    const accountLines = linesByAccount.get(a.id) ?? [];

    let running = Number(a.opening_balance ?? 0);
    const transactions: LedgerTransaction[] = [];
    if (running !== 0) {
      transactions.push({
        date: "—",
        particular: "Opening Balance",
        debit: side === "Debit" ? running : 0,
        credit: side === "Credit" ? running : 0,
        balance: running,
        entryId: "",
        entryNo: "",
        lineId: "opening",
      });
    }
    let debitTotal = 0;
    let creditTotal = 0;
    for (const l of accountLines) {
      const debit = Number(l.debit ?? 0);
      const credit = Number(l.credit ?? 0);
      running += sideSign(side, debit, credit);
      debitTotal += debit;
      creditTotal += credit;
      transactions.push({
        date: l.entry_date,
        particular: l.particular ?? "",
        debit,
        credit,
        balance: running,
        entryId: l.entry_id,
        entryNo: l.entry_no,
        lineId: l.id,
        status: l.status,
      });
    }

    const member = a.member_id ? membersById.get(a.member_id) : null;
    return {
      id: a.id,
      accountId: a.id,
      memberRowId: a.member_id ?? null,
      memberId: member?.staff_id ?? a.code,
      fullName: member?.full_name ?? a.name,
      accountNumber: a.code,
      debits: debitTotal,
      credits: creditTotal,
      balance: running,
      transactions,
    };
  });
}

/** Single-account statement with running balance and member info. */
export async function getAccountStatement(accountId: string): Promise<AccountStatement | null> {
  const [{ data: acc, error }, index] = await Promise.all([
    supabase
      .from("accounts")
      .select("id, code, name, opening_balance, member_id, subcategory_id")
      .eq("id", accountId)
      .maybeSingle(),
    loadCategoryIndex(),
  ]);
  if (error) throw error;
  if (!acc) return null;

  const a: any = acc;
  const side = normalSideOfAccount(a, index);

  let member: AccountStatement["member"] = null;
  if (a.member_id) {
    const { data: m } = await supabase
      .from("members")
      .select("id, staff_id, surname, other_names")
      .eq("id", a.member_id)
      .maybeSingle();
    if (m) {
      member = {
        id: m.id,
        staffId: m.staff_id,
        fullName: `${m.surname ?? ""} ${m.other_names ?? ""}`.trim(),
      };
    }
  }

  // Already ordered by entry date, entry number and line order by the endpoint.
  const sorted = await fetchStatementLines([accountId]);

  const opening = Number(a.opening_balance ?? 0);
  let running = opening;
  const transactions: LedgerTransaction[] = [];
  if (opening !== 0) {
    transactions.push({
      date: "—",
      particular: "Opening Balance",
      debit: side === "Debit" ? opening : 0,
      credit: side === "Credit" ? opening : 0,
      balance: opening,
      entryId: "",
      entryNo: "",
      lineId: "opening",
    });
  }
  let debits = 0;
  let credits = 0;
  for (const l of sorted as any[]) {
    const debit = Number(l.debit ?? 0);
    const credit = Number(l.credit ?? 0);
    running += sideSign(side, debit, credit);
    debits += debit;
    credits += credit;
    transactions.push({
      date: l.entry_date,
      particular: l.particular ?? "",
      debit,
      credit,
      balance: running,
      entryId: l.entry_id,
      entryNo: l.entry_no,
      lineId: l.id,
      status: l.status,
    });
  }

  return {
    account: { id: a.id, code: a.code, name: a.name, normalSide: side },
    member,
    openingBalance: opening,
    transactions,
    totals: { debits, credits, balance: running },
  };
}

export type ConversionTarget = {
  id: string;
  code: string;
  name: string;
  ledgerKey: string; // "savings/monthly", "loans/regular", ...
  normalSide: "Debit" | "Credit";
};

/**
 * Conversion targets within the SAME category as the source account
 * (e.g. savings↔savings, loans↔loans), scoped to the same member when
 * the source is a member sub-account. Excludes the source itself.
 */
const CATEGORY_TO_LEDGER_TYPES: Record<string, string[]> = {
  savings: ["monthly_savings", "target_savings"],
  loans: ["regular_loans", "special_loans", "ram_loans", "admin_loans"],
  "credit-sales": ["credit_sales"],
  payables: ["account_payables"],
};

export async function listConversionTargets(
  sourceAccountId: string,
  memberRowId: string | null,
  categorySlug: string
): Promise<ConversionTarget[]> {
  const types = CATEGORY_TO_LEDGER_TYPES[categorySlug] ?? [];
  let query = supabase
    .from("accounts")
    .select("id, code, name, linked_ledger_type, member_id, subcategory_id, is_active")
    .eq("is_active", true)
    .in("linked_ledger_type", types)
    .neq("id", sourceAccountId);
  if (memberRowId) query = query.eq("member_id", memberRowId);

  const [{ data, error }, index] = await Promise.all([
    query.order("code"),
    loadCategoryIndex(),
  ]);
  if (error) throw error;
  return ((data ?? []) as any[]).map((a) => ({
    id: a.id,
    code: a.code,
    name: a.name,
    ledgerKey: a.linked_ledger_type,
    normalSide: normalSideOfAccount(a, index),
  }));
}

/** Find a single member-linked account by its ledger key (e.g. "regular_loans"). */
export async function findMemberAccountByLedger(
  memberRowId: string,
  ledgerKey: string
): Promise<ConversionTarget | null> {
  const resolved = SLUG_TO_LEDGER_TYPE[ledgerKey] ?? ledgerKey;
  const [{ data, error }, index] = await Promise.all([
    supabase
      .from("accounts")
      .select("id, code, name, linked_ledger_type, subcategory_id")
      .eq("member_id", memberRowId)
      .eq("linked_ledger_type", resolved)
      .eq("is_active", true)
      .maybeSingle(),
    loadCategoryIndex(),
  ]);
  if (error) throw error;
  if (!data) return null;
  const a: any = data;
  return {
    id: a.id,
    code: a.code,
    name: a.name,
    ledgerKey: a.linked_ledger_type,
    normalSide: normalSideOfAccount(a, index),
  };
}


