// Posted journal totals per account.
//
// Three former call sites used an embedded join purely as a filter:
//
//   .from("journal_lines")
//   .select("account_id, debit, credit, journal_entries!inner(status)")
//   .in("account_id", ids)
//   .eq("journal_entries.status", "Posted")
//
// The backend now includes `Reversed` originals alongside their `Posted`
// mirrors, so a reversal nets to zero instead of leaving the mirror alone.
//
// The adapter does not support embedded joins, and doing it in two round trips would
// mean first fetching every Posted entry id — an unbounded list that would overflow the
// URL on an `in.(...)` filter. Summing is the server's job, so this calls one aggregate
// endpoint instead.
//
// See api/aggregates.py for the backend side.

import { apiRequest } from "@/shared/lib/api";

export type PostedTotal = {
  account_id: string;
  debit: string;
  credit: string;
};

/**
 * Posted debit/credit totals for the given accounts.
 *
 * Amounts arrive as strings so they can be summed without float drift; call
 * `Number()` only at the display boundary.
 */
export async function fetchPostedTotals(
  accountIds: string[],
  opts: { includePending?: boolean } = {},
): Promise<PostedTotal[]> {
  if (!accountIds.length) return [];
  const data = await apiRequest<{ totals: PostedTotal[] }>(
    "/v1/journal-lines/posted-totals/",
    {
      method: "POST",
      body: { account_ids: accountIds, include_pending: !!opts.includePending },
    },
  );
  return data?.totals ?? [];
}

/** Indexed view of `fetchPostedTotals` for per-account lookups. */
export function totalsByAccount(
  totals: PostedTotal[],
): Map<string, { debit: number; credit: number }> {
  const map = new Map<string, { debit: number; credit: number }>();
  for (const t of totals) {
    map.set(t.account_id, {
      debit: Number(t.debit ?? 0),
      credit: Number(t.credit ?? 0),
    });
  }
  return map;
}

/** A posted journal line with its entry header flattened onto it. */
export type StatementLine = {
  id: string;
  account_id: string;
  /** Present when the line is explicitly linked to one loan. */
  loan_id?: string | null;
  debit: string;
  credit: string;
  particular: string;
  /** The entry's narration, used when the line has no memo. */
  narration?: string;
  entry_id: string;
  entry_no: string;
  entry_date: string | null;
  created_at?: string | null;
  status: string;
};

/**
 * Posted lines for the given accounts, each carrying its entry number and date.
 *
 * `fetchPostedTotals` cannot serve a statement — it aggregates the detail away. This
 * returns the rows themselves, already ordered by entry date, entry number and line
 * order so the caller can build a running balance without re-sorting.
 *
 * Backed by GET /api/v1/journal-lines/statement/ (see api/aggregates.py).
 */
export async function fetchStatementLines(
  accountIds: string[],
): Promise<StatementLine[]> {
  if (!accountIds.length) return [];
  // One comma-separated param. Repeating `account_ids=` per id would make Django's
  // `query_params.get()` keep only the last value, silently returning one account.
  const query = encodeURIComponent(accountIds.join(","));
  const data = await apiRequest<{ lines: StatementLine[] }>(
    `/v1/journal-lines/statement/?account_ids=${query}`,
  );
  return data?.lines ?? [];
}
