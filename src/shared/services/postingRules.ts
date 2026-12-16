/**
 * Posting rules for automated journals (registration, loans, purchases).
 * Resolves accounts by their accounting role and builds/reverses the
 * source-linked draft journals. Every journal is tagged with
 * `source` + `source_ref` (request id) so it can be traced and reversed.
 */
import { supabase } from "@/shared/integrations/supabase/client";
import { apiRequest } from "@/shared/lib/api";
import type { JournalEntryLine, JournalEntryStatus } from "@/portals/staff/data/journalEntries";
import type { JournalSource } from "./journalNumbering";

/**
 * Persisted journal statuses. `journal_entries.status` stores the capitalised
 * DB spelling ("PendingApproval", "Posted", …) while screens read the
 * lower-case UI spelling, so a linked entry can be in either vocabulary.
 */
type DbJournalStatus = "Draft" | "PendingApproval" | "Approved" | "Rejected" | "Posted" | "Reversed";
export type LinkedJournalStatus = DbJournalStatus | JournalEntryStatus;

const DB_TO_LINKED_STATUS: Record<DbJournalStatus, LinkedJournalStatus> = {
  Draft: "draft",
  PendingApproval: "pending-approval",
  Approved: "approved",
  Rejected: "rejected",
  Posted: "posted",
  Reversed: "posted", // rolled back; the mirror entry carries the reversal
};

/** True when the entry's amounts have moved and only a mirror entry can undo it. */
export function isJournalPosted(status: LinkedJournalStatus | string | null | undefined): boolean {
  return status === "Posted" || status === "posted" || status === "Approved" || status === "approved";
}

type Acct = { id: string; code: string; name: string };

/** First usable account under a subcategory whose name matches. Prefers leaves. */
export async function accountUnderSubcategory(subcategoryName: string): Promise<Acct> {
  const { data: subs } = await (supabase as any)
    .from("account_subcategories")
    .select("id, name")
    .ilike("name", subcategoryName);
  const ids = (subs ?? []).map((s: any) => s.id);
  if (ids.length === 0) {
    throw new Error(`"${subcategoryName}" is missing from the Chart of Accounts — run COA Seeding first.`);
  }
  const { data: accts } = await (supabase as any)
    .from("accounts")
    .select("id, code, name, is_control, member_id, is_active")
    .in("subcategory_id", ids)
    .is("member_id", null)
    .order("code");
  const list = (accts ?? []).filter((a: any) => a.is_active !== false);
  const pick = list.find((a: any) => !a.is_control) ?? list[0];
  if (!pick) {
    throw new Error(`No account exists under "${subcategoryName}". Create one on the Accounts page.`);
  }
  return pick;
}

export async function memberLedgerAccount(memberId: string, ledgerType: string, label: string): Promise<Acct> {
  const { data } = await (supabase as any)
    .from("accounts")
    .select("id, code, name")
    .eq("member_id", memberId)
    .eq("linked_ledger_type", ledgerType)
    .limit(1);
  const a = data?.[0];
  if (!a) throw new Error(`Member has no ${label} account. Provision member accounts first.`);
  return a;
}

/**
 * The account every cash movement posts through: the leaf under
 * Assets > Cash and Cash Equivalent (seeded as "Cash Book").
 *
 * Deliberately NOT derived from `app_settings.receiving_bank_account_id` — the
 * receiving bank (name / number / account name) is information shown to members
 * so they can pay the organisation directly and report back. It is not a ledger
 * account, so cash must never be debited to whatever account it happens to point
 * at. The Cash Book account is the accounting equivalent.
 */
export async function cashBookAccount(): Promise<Acct> {
  try {
    return await accountUnderSubcategory("Cash and Cash Equivalent");
  } catch {
    throw new Error(
      "No account found under Assets > \"Cash and Cash Equivalent\". Run COA Seeding, or create the Cash Book account on the Accounts page.",
    );
  }
}

const LOAN_LEDGER: Record<string, string> = {
  Regular: "regular_loans",
  Special: "special_loans",
  Ram: "ram_loans",
  Administrator: "admin_loans",
};
export const loanLedgerType = (category: string) => LOAN_LEDGER[category] ?? `${category.toLowerCase()}_loans`;

const r2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
const line = (a: Acct, debit: number, credit: number, memo: string): JournalEntryLine =>
  ({ accountCode: a.code, accountName: a.name, debit: r2(debit), credit: r2(credit), memo } as JournalEntryLine);

export async function draftSourceJournal(opts: {
  source: JournalSource;
  sourceRef: string;
  description: string;
  lines: JournalEntryLine[];
  notes?: string;
  actorId: string;
}) {
  const lines = opts.lines.filter((l) => (l.debit || 0) > 0 || (l.credit || 0) > 0);
  const dr = r2(lines.reduce((s, l) => s + (l.debit || 0), 0));
  const cr = r2(lines.reduce((s, l) => s + (l.credit || 0), 0));
  if (dr !== cr) throw new Error(`Journal does not balance (Dr ${dr} / Cr ${cr}).`);
  const { data: reviewers, error: reviewerError } = await supabase
    .from("user_roles")
    .select("user_id")
    .in("role", ["super_admin", "admin", "accountant"]);
  if (reviewerError) throw reviewerError;
  const reviewerIds = ((reviewers ?? []) as Array<{ user_id: string }>)
    .map((reviewer) => reviewer.user_id);
  const approverId = [...new Set(reviewerIds)]
    .find((userId) => userId !== opts.actorId);
  if (!approverId) throw new Error("A second administrator or accountant is required to review this journal.");

  const { createJournalEntry } = await import("./journal");
  const entry = await createJournalEntry({
    date: new Date().toISOString().split("T")[0],
    status: "pending-approval",
    source: opts.source,
    description: opts.description,
    notes: opts.notes,
    lines,
    actorId: opts.actorId,
    actorName: "Administrator",
    approverId,
  });
  const { error: linkError } = await (supabase as any)
    .from("journal_entries")
    .update({ source_ref: opts.sourceRef })
    .eq("id", entry.id);
  if (linkError) {
    const { deleteJournalEntry } = await import("./journal");
    await deleteJournalEntry(entry.id);
    throw linkError;
  }
  return entry;
}

// ─── Rules ────────────────────────────────────────────────────

export async function buildRegistrationLines(fee: number) {
  const cashBook = await cashBookAccount();
  const income = await accountUnderSubcategory("Other Income");
  return [
    line(cashBook, fee, 0, "Registration fee received"),
    line(income, 0, fee, "Registration fee income"),
  ];
}

export async function buildLoanLines(memberId: string, category: string, principal: number, total: number) {
  const member = await memberLedgerAccount(memberId, loanLedgerType(category), `${category} Loan`);
  const holding = await accountUnderSubcategory("Payment Holding");
  const profit = r2(total - principal);
  const lines = [
    line(member, total, 0, `${category} loan — principal + profit`),
    line(holding, 0, principal, "Loan payout pending"),
  ];
  if (profit > 0) lines.push(line(await accountUnderSubcategory("Profits on Loans"), 0, profit, "Loan profit"));
  return lines;
}

export async function buildPurchaseLines(
  memberId: string,
  ledgerType: string,
  items: { productId: string | null; quantity: number; totalAmount: number }[] | undefined,
  amount: number,
) {
  const member = await memberLedgerAccount(memberId, ledgerType, "purchase");
  const inventory = await accountUnderSubcategory("Inventory");
  let cost = amount;
  const ids = (items ?? []).map((i) => i.productId).filter(Boolean) as string[];
  if (ids.length) {
    const { data } = await supabase.from("products").select("id, unit_cost").in("id", ids);
    const costMap = new Map<string, number>();
    for (const p of ((data ?? []) as any[])) {
      costMap.set(String(p.id), Number(p.unit_cost) || 0);
    }
    cost = (items ?? []).reduce<number>(
      (s, i) => s + (i.productId ? (costMap.get(i.productId) ?? 0) * (Number(i.quantity) || 0) : Number(i.totalAmount) || 0),
      0,
    );
  }
  cost = Math.min(r2(cost), r2(amount));
  const profit = r2(amount - cost);
  const lines = [
    line(member, amount, 0, "Purchase on credit"),
    line(inventory, 0, cost, "Inventory issued (at cost)"),
  ];
  if (profit > 0) lines.push(line(await accountUnderSubcategory("Sales Profit"), 0, profit, "Sales profit"));
  return lines;
}

export async function buildCashPurchaseLines(
  items: { productId: string | null; quantity: number; totalAmount: number }[] | undefined,
  amount: number,
) {
  const cashBook = await cashBookAccount();
  const inventory = await accountUnderSubcategory("Inventory");
  const ids = (items ?? []).map((item) => item.productId).filter(Boolean) as string[];
  let cost = amount;
  if (ids.length > 0) {
    const { data, error } = await supabase.from("products").select("id, unit_cost").in("id", ids);
    if (error) throw error;
    const costMap = new Map<string, number>();
    for (const product of ((data ?? []) as any[])) {
      costMap.set(String(product.id), Number(product.unit_cost) || 0);
    }
    cost = (items ?? []).reduce<number>((total, item) => (
      total + (item.productId
        ? (costMap.get(item.productId) ?? 0) * (Number(item.quantity) || 0)
        : Number(item.totalAmount) || 0)
    ), 0);
  }
  cost = Math.min(r2(cost), r2(amount));
  const profit = r2(amount - cost);
  const lines = [
    line(cashBook, amount, 0, "Shop payment received"),
    line(inventory, 0, cost, "Inventory issued (at cost)"),
  ];
  if (profit > 0) lines.push(line(await accountUnderSubcategory("Sales Profit"), 0, profit, "Sales profit"));
  return lines;
}

export async function buildLoanPayoutLines(amount: number) {
  const holding = await accountUnderSubcategory("Payment Holding");
  const cashBook = await cashBookAccount();
  return [
    line(holding, amount, 0, "Loan payout clearing"),
    line(cashBook, 0, amount, "Loan payout from bank"),
  ];
}

// ─── Tracking & reversal ──────────────────────────────────────

export type LinkedJournal = { id: string; entryNo: string; status: LinkedJournalStatus };

export async function journalsForSource(sourceRef: string): Promise<LinkedJournal[]> {
  const { data } = await (supabase as any)
    .from("journal_entries")
    .select("id, entry_no, status")
    .eq("source_ref", sourceRef)
    .is("reverses_entry", null)
    .order("created_at");
  return (data ?? []).map((e: any) => ({
    id: e.id,
    entryNo: e.entry_no,
    // Normalise the DB spelling so callers compare against one vocabulary.
    status: (DB_TO_LINKED_STATUS[e.status as DbJournalStatus] ?? e.status) as LinkedJournalStatus,
  }));
}

/**
 * Reverse an approved loan / purchase / registration whose cash has not moved:
 * pending journals are discarded, posted ones get a mirror reversing entry,
 * and the originating records are cancelled.
 */
export async function reverseSourceTransaction(opts: {
  kind: "loan" | "purchase" | "registration";
  requestId: string;
  actorId: string;
  actorName: string;
  reason: string;
  refundConfirmed?: boolean;
}): Promise<void> {
  if (!opts.reason.trim()) throw new Error("A reversal reason is required.");
  await apiRequest(`/v1/requests/${opts.requestId}/reverse/`, {
    method: "POST",
    body: {
      reason: opts.reason.trim(),
      refund_confirmed: !!opts.refundConfirmed,
    },
  });
  try {
    const { logActivity } = await import("./activityLog");
    await logActivity({
      action: `${opts.kind}.reversed`,
      entityType: "request",
      entityId: opts.requestId,
      summary: `${opts.kind === "loan" ? "Loan" : opts.kind === "registration" ? "Registration" : "Purchase"} reversed — ${opts.reason}`,
      metadata: { via: "request-reversal" },
    });
  } catch {
    // The reversal itself already succeeded; activity logging is best-effort here.
  }
}
