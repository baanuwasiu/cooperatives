import { supabase } from "@/shared/integrations/supabase/client";
import { apiRequest } from "@/shared/lib/api";
import { loadCategoryIndex, normalSideOfAccount } from "./accountLookups";
import type {
  JournalEntry,
  JournalEntryLine,
  JournalEntryStatus,
  JournalComment,
} from "@/portals/staff/data/journalEntries";
import { JOURNAL_SOURCE_PREFIX, type JournalSource } from "./journalNumbering";

// ─── Status mapping ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

type DbStatus = "Draft" | "PendingApproval" | "Approved" | "Rejected" | "Posted" | "Reversed";

const DB_TO_UI: Record<DbStatus, JournalEntryStatus> = {
  Draft: "draft",
  PendingApproval: "pending-approval",
  Approved: "approved",
  Rejected: "rejected",
  Posted: "posted",
  Reversed: "posted", // original entry shown as posted+rolledBack
};

const UI_TO_DB: Record<JournalEntryStatus, DbStatus> = {
  draft: "Draft",
  "pending-approval": "PendingApproval",
  approved: "Approved",
  rejected: "Rejected",
  posted: "Posted",
};

// ─── Row shapes ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

type EntryRow = {
  id: string;
  entry_no: string;
  entry_date: string;
  narration: string;
  status: DbStatus;
  source: string | null;
  source_ref: string | null;
  created_by: string | null;
  posted_by: string | null;
  posted_at: string | null;
  reversed_by_entry: string | null;
  reverses_entry: string | null;
  assigned_to: string | null;
  nominated_approver_id: string | null;
  submitted_by: string | null;
  approved_by: string | null;
  approved_at: string | null;
  rejected_by: string | null;
  rejected_at: string | null;
  rejection_reason: string | null;
  notes: string | null;
  comments: JournalComment[] | null;
  created_at: string;
  updated_at: string;
};

type LineRow = {
  id: string;
  entry_id: string;
  account_id: string;
  debit: number | string;
  credit: number | string;
  particular: string | null;
  memo: string | null;
  member_id: string | null;
  line_no: number;
};

// ─── Caches for account id <-> code/name resolution ─────────────────────────────────────────────────────────────────────────────────

// `subcategory_id` is what resolves the account's category, and therefore its normal
// side — the balance sign depends on it.
let accountCache: Map<
  string,
  { id: string; code: string; name: string; subcategory_id?: string | null }
> | null = null;

async function loadAccountCache() {
  if (accountCache) return accountCache;
  // `subcategory_id` is carried so the account's normal side can be resolved from its
  // category; the balance sign depends on it.
  const { data, error } = await supabase
    .from("accounts")
    .select("id, code, name, subcategory_id");
  if (error) throw error;
  accountCache = new Map();
  (data || []).forEach((a: any) =>
    accountCache!.set(a.id, {
      id: a.id,
      code: a.code,
      name: a.name,
      subcategory_id: a.subcategory_id,
    }),
  );
  return accountCache;
}

export function invalidateAccountCache() {
  accountCache = null;
}

// ─── Posted-line aggregates for financial statements ───────────────────────────────────────────────────────────────────────────

export type PostedAccountLine = {
  id: string;
  date: string; // entry_date
  createdAt: string;
  description: string; // particular || narration
  debit: number;
  credit: number;
  status?: string;
};

export type PostedAccountTotals = {
  transactions: PostedAccountLine[];
  totals: { debit: number; credit: number; balance: number };
};

/**
 * Fetches all journal lines from Posted entries (excluding reversed-out originals
 * Postgres flag is reversed_by_entry, but the reversing entry itself is also Posted,
 * so both sides remain and net out, which is correct for reports), grouped by account code.
 */
export async function loadPostedLineMapByCode(): Promise<Map<string, PostedAccountTotals>> {
  // Accounts can be created by backend processes (for example Recovery Suspense)
  // after the module-level lookup was first populated. Refresh it before mapping
  // posted lines, otherwise new accounts are silently skipped and show zero.
  invalidateAccountCache();
  const [cache, categoryIndex] = await Promise.all([
    loadAccountCache(),
    loadCategoryIndex(),
  ]);
  const { data: entries, error: eErr } = await supabase
    .from("journal_entries")
    .select("id, entry_date, created_at, narration, status")
    .in("status", ["Posted", "Reversed"]);
  if (eErr) throw eErr;
  const entryMap = new Map<string, { date: string; createdAt: string; narration: string; status: string }>();
  (entries || []).forEach((e: any) => entryMap.set(e.id, {
    date: e.entry_date,
    createdAt: e.created_at ?? e.entry_date,
    narration: e.narration,
    status: e.status,
  }));
  if (entryMap.size === 0) return new Map();

  const { data: lines, error: lErr } = await supabase
    .from("journal_lines")
    .select("id, entry_id, account_id, debit, credit, particular")
    .in("entry_id", Array.from(entryMap.keys()));
  if (lErr) throw lErr;

  const out = new Map<string, PostedAccountTotals>();
  for (const ln of lines || []) {
    const acct = cache.get(ln.account_id);
    if (!acct) continue;
    const side = normalSideOfAccount(acct, categoryIndex);
    const entry = entryMap.get(ln.entry_id);
    if (!entry) continue;
    const debit = Number(ln.debit) || 0;
    const credit = Number(ln.credit) || 0;
    const bucket = out.get(acct.code) ?? {
      transactions: [],
      totals: { debit: 0, credit: 0, balance: 0 },
    };
    bucket.transactions.push({
      id: ln.id,
      date: entry.date,
      createdAt: entry.createdAt,
      description: ln.particular || entry.narration || "",
      debit,
      credit,
      status: entry.status,
    });
    bucket.totals.debit += debit;
    bucket.totals.credit += credit;
    // Balance follows the account's NORMAL SIDE, not a universal debit-minus-credit.
    // A revenue or liability account is increased by credits, so `debit - credit` showed
    // every credit-balance account as a negative number on the chart of accounts. The
    // financial statements apply their own sign per category and were already correct;
    // this is the raw per-account figure they and the chart both read.
    bucket.totals.balance =
      side === "Credit"
        ? bucket.totals.credit - bucket.totals.debit
        : bucket.totals.debit - bucket.totals.credit;
    out.set(acct.code, bucket);
  }
  // Sort each bucket's transactions by date asc
  for (const b of out.values()) {
    b.transactions.sort((a, z) => a.createdAt.localeCompare(z.createdAt));
  }
  return out;
}



// ─── User name lookup ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

const userNameCache = new Map<string, string>();

/**
 * "1234 · Fatima Nafiu" — the staff ID first, then the name.
 *
 * Audit reads better with the identifier leading: names repeat in a cooperative, staff
 * IDs do not, and a journal's history is exactly the place where "which Fatima approved
 * this" has to be answerable. Falls back to the login name, then to a dash.
 */
async function getUserName(uid: string | null | undefined): Promise<string> {
  if (!uid) return "—";
  if (userNameCache.has(uid)) return userNameCache.get(uid)!;
  const { data } = await supabase
    .from("members")
    .select("surname, other_names, staff_id")
    .eq("user_id", uid)
    .maybeSingle();
  const fullName = data ? `${data.other_names ?? ""} ${data.surname ?? ""}`.trim() : "";
  const identifier = data?.staff_id ?? "";

  if (identifier || fullName) {
    const name = [identifier, fullName].filter(Boolean).join(" · ");
    userNameCache.set(uid, name);
    return name;
  }

  // No member record — the super administrator, for instance. Fall back to the login
  // name so the entry says "0001" rather than the useless "User".
  const { data: role } = await supabase
    .from("user_roles")
    .select("username")
    .eq("user_id", uid)
    .limit(1)
    .maybeSingle();
  const name = role?.username ?? "User";
  userNameCache.set(uid, name);
  return name;
}

// ─── Mappers ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

async function mapEntry(row: EntryRow, lines: LineRow[]): Promise<JournalEntry> {
  const cache = await loadAccountCache();
  const mappedLines: JournalEntryLine[] = lines
    .sort((a, b) => a.line_no - b.line_no)
    .map((l) => {
      const acct = cache.get(l.account_id);
      return {
        accountCode: acct?.code ?? "",
        accountName: acct?.name ?? "—",
        debit: Number(l.debit) || 0,
        credit: Number(l.credit) || 0,
        memo: l.memo ?? l.particular ?? undefined,
      };
    });

  const totalDebit = mappedLines.reduce((s, l) => s + l.debit, 0);
  const totalCredit = mappedLines.reduce((s, l) => s + l.credit, 0);
  const isReversal = !!row.reverses_entry;
  const rolledBack = row.status === "Reversed" || !!row.reversed_by_entry;

  const [createdByName, assignedToName, approvedByName] = await Promise.all([
    // A null author means the system raised it (registration fees), not that it is unknown.
    row.created_by ? getUserName(row.created_by) : Promise.resolve("System"),
    getUserName(row.assigned_to ?? row.nominated_approver_id),
    getUserName(row.approved_by),
  ]);

  return {
    id: row.id,
    date: row.entry_date,
    reference: row.entry_no,
    description: row.narration,
    lines: mappedLines,
    status: rolledBack && row.status === "Reversed" ? "posted" : DB_TO_UI[row.status],
    createdBy: row.created_by ?? "",
    createdByName,
    // "Addressed to me" means the nominated approver. Manual journals set
    // `nominated_approver_id`, not `assigned_to`, so reading only the latter made every
    // manual journal look unaddressed.
    assignedTo: row.assigned_to ?? row.nominated_approver_id ?? undefined,
    assignedToName: row.assigned_to || row.nominated_approver_id ? assignedToName : undefined,
    approvedBy: row.approved_by ?? undefined,
    approvedByName: row.approved_by ? approvedByName : undefined,
    createdDate: row.created_at.split("T")[0],
    approvedDate: row.approved_at ? row.approved_at.split("T")[0] : undefined,
    totalDebit,
    totalCredit,
    notes: row.notes ?? undefined,
    source: row.source ?? undefined,
    comments: Array.isArray(row.comments) ? row.comments : [],
    rolledBack,
    rollbackRef: row.reversed_by_entry ?? undefined,
    originalRef: row.reverses_entry ?? (isReversal ? row.reverses_entry ?? undefined : undefined),
  };
}

// ─── Public API ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export async function listJournalEntries(): Promise<JournalEntry[]> {
  const { data: entries, error } = await supabase
    .from("journal_entries")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw error;

  const ids = (entries || []).map((e: any) => e.id);
  if (ids.length === 0) return [];

  const { data: lines, error: lineErr } = await supabase
    .from("journal_lines")
    .select("*")
    .in("entry_id", ids);
  if (lineErr) throw lineErr;

  const linesByEntry = new Map<string, LineRow[]>();
  (lines || []).forEach((l: any) => {
    if (!linesByEntry.has(l.entry_id)) linesByEntry.set(l.entry_id, []);
    linesByEntry.get(l.entry_id)!.push(l as LineRow);
  });

  return Promise.all(
    (entries as unknown as EntryRow[]).map((e) => mapEntry(e, linesByEntry.get(e.id) || []))
  );
}

/**
 * Builds the next entry number for a given source, e.g. `WDL-2026-014`.
 * A caller-supplied `custom` reference always wins.
 */


export type CreateEntryInput = {
  date: string;
  reference?: string;
  description: string;
  lines: JournalEntryLine[];
  status: "draft" | "pending-approval";
  notes?: string;
  approverId?: string;
  actorId: string;
  actorName: string;
  /** Drives the entry-number prefix (and is stored on the entry). */
  source?: JournalSource;
};

// ─── Server-backed writes ──────────────────────────────────────
//
// Every write now goes through the backend services. This module used to write
// `journal_entries` and `journal_lines` rows directly, which meant it generated
// `entry_no` in the browser while the server generated them too — two generators on one
// unique column. It also did no balance validation and allowed a drafter to post their
// own entry.
//
// The endpoints return the entry with its lines attached, in DATABASE field shape, so
// `mapEntry` consumes them unchanged.

async function entryFromResponse(resp: any): Promise<JournalEntry> {
  if (!resp || typeof resp !== "object") {
    throw new Error("The server did not return the journal entry.");
  }
  return mapEntry(resp as unknown as EntryRow, (resp.lines ?? []) as LineRow[]);
}

async function journalAction(
  entryId: string,
  verb: "approve" | "reject" | "reverse" | "edit" | "meta",
  body: Record<string, unknown> = {},
): Promise<any> {
  if (!entryId) throw new Error("This entry has no id.");
  return apiRequest(`/v1/journals/${entryId}/${verb}/`, { method: "POST", body });
}

function ledgerLines(lines: JournalEntryLine[]) {
  return lines
    .filter((l) => !!l.accountCode)
    .map((l) => ({
      account_code: l.accountCode,
      debit: l.debit || 0,
      credit: l.credit || 0,
      memo: l.memo ?? "",
    }));
}

export async function createJournalEntry(input: CreateEntryInput): Promise<JournalEntry> {
  const resp = await apiRequest<any>("/v1/journals/manual/", {
    method: "POST",
    body: {
      description: input.description,
      date: input.date,
      notes: input.notes ?? "",
      source: input.source ?? "general",
      reference: input.reference,
      status: input.status === "draft" ? "draft" : "pending_approval",
      approver_id: input.approverId ?? null,
      lines: ledgerLines(input.lines),
    },
  });
  invalidateAccountCache();
  return entryFromResponse(resp);
}


export async function approveJournalEntry(
  entry: JournalEntry,
  actorId: string,
  actorName: string,
  message?: string
): Promise<void> {
  await journalAction(entry.id, "approve", message ? { reason: message } : {});
}
/** Replace a Draft's narration and lines. Non-draft entries are immutable server-side. */
export async function updateJournalEntry(input: {
  entryId: string;
  date: string;
  description: string;
  lines: { accountCode: string; debit: number; credit: number; memo?: string }[];
  status: "draft" | "pending-approval";
  approverId?: string;
  actorId: string;
  actorName: string;
}): Promise<void> {
  if (input.status === "pending-approval" && !input.approverId) {
    throw new Error("An approver must be selected before submitting a journal for approval.");
  }

  await journalAction(input.entryId, "edit", {
    description: input.description,
    date: input.date,
    status: input.status === "draft" ? "draft" : "pending_approval",
    approver_id: input.approverId ?? null,
    lines: input.lines
      .filter((l) => !!l.accountCode)
      .map((l) => ({
        account_code: l.accountCode,
        debit: l.debit || 0,
        credit: l.credit || 0,
        memo: l.memo ?? "",
      })),
  });
  invalidateAccountCache();
}
export async function rejectJournalEntry(
  entry: JournalEntry,
  actorId: string,
  actorName: string,
  reason: string
): Promise<void> {
  await journalAction(entry.id, "reject", { reason: reason || "Rejected." });
}
/**
 * Post a draft directly.
 *
 * Same endpoint as approval, and the server refuses self-approval — so an author can no
 * longer post their own entry. That is a deliberate tightening: it is the whole point of
 * dual authorisation.
 */
export async function postJournalEntry(
  entry: JournalEntry,
  actorId: string,
  actorName: string
): Promise<void> {
  await journalAction(entry.id, "approve");
  invalidateAccountCache();
}
/**
 * Reverse a posted entry.
 *
 * The server creates the mirror entry, links both directions and marks the original
 * Reversed. This module used to build the mirror itself, including swapping debits and
 * credits and generating the reversal number.
 */
export async function rollbackJournalEntry(
  entry: JournalEntry,
  actorId: string,
  actorName: string
): Promise<JournalEntry> {
  const resp = await journalAction(entry.id, "reverse", {
    reason: `Reversed from the journal screen by ${actorName || "an administrator"}.`,
  });
  invalidateAccountCache();
  return entryFromResponse(resp);
}
/** Delete an entry. The server refuses a posted one — those must be reversed. */
export async function deleteJournalEntry(entryId: string): Promise<void> {
  await apiRequest(`/v1/journals/${entryId}/`, { method: "DELETE" });
  invalidateAccountCache();
}
/**
 * Correct the date (entry-level) and the wording (line-level). Amounts are immutable —
 * the server endpoint only accepts those two fields.
 */
export async function updateTransactionMeta(params: {
  entryId: string;
  lineId: string;
  date: string;
  narration: string;
}): Promise<void> {
  const { entryId, lineId, date, narration } = params;
  const isoDate = date.includes("T") ? date.split("T")[0] : date;

  await journalAction(entryId, "meta", {
    date: isoDate,
    line_id: lineId,
    narration,
  });
  invalidateAccountCache();
}
/**
 * Draft a journal from an automated flow (registration fee, opening balances).
 *
 * Uses the same endpoint as a manual entry, with `status: "draft"` and the nominated
 * approver. Supplying a `reference` re-enables the server's idempotency check, so a fee
 * journal keyed to a request cannot be drafted twice.
 */
export async function createDraftJournal(input: {
  date: string;
  reference?: string;
  description: string;
  lines: JournalEntryLine[];
  notes?: string;
  actorId: string;
  actorName?: string;
  nominatedApproverId?: string | null;
  source?: JournalSource;
}): Promise<JournalEntry> {
  const resp = await apiRequest<any>("/v1/journals/manual/", {
    method: "POST",
    body: {
      description: input.description,
      date: input.date,
      notes: input.notes ?? "",
      source: input.source ?? "general",
      reference: input.reference,
      status: "draft",
      approver_id: input.nominatedApproverId ?? null,
      lines: ledgerLines(input.lines),
    },
  });
  invalidateAccountCache();
  return entryFromResponse(resp);
}
export async function reverseJournalEntryById(
  entryId: string,
  actorId: string,
  actorName: string
): Promise<JournalEntry> {
  const resp = await journalAction(entryId, "reverse", {
    reason: `Reversed by ${actorName || "an administrator"}.`,
  });
  invalidateAccountCache();
  return entryFromResponse(resp);
}