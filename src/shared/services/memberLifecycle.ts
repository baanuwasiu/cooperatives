import { supabase } from "@/shared/integrations/supabase/client";
import { logActivity } from "@/shared/services/activityLog";
import { fetchPostedTotals, totalsByAccount } from "@/shared/services/postedTotals";

export type MemberRemovalPrecheck = {
  canRemove: boolean;
  reasons: string[];
  nonZeroAccounts: { code: string; name: string; balance: number }[];
  activeLoans: number;
  pendingRequests: number;
  journalLines: number;
};

/** Checks that a member has no outstanding balances, loans, or pending requests. */
export async function precheckMemberRemoval(memberId: string): Promise<MemberRemovalPrecheck> {
  const reasons: string[] = [];
  const nonZeroAccounts: { code: string; name: string; balance: number }[] = [];

  // 1. Member-owned accounts + posted journal totals
  const { data: accounts, error: acctErr } = await supabase
    .from("accounts")
    .select("id, code, name, opening_balance")
    .eq("member_id", memberId);
  if (acctErr) throw acctErr;

  // One aggregate for all the member's accounts, rather than a join query per account.
  // The previous version issued N round trips (one per account) AND relied on an
  // embedded join the adapter cannot express.
  const accountRows = (accounts ?? []) as any[];
  const totals = await fetchPostedTotals(accountRows.map((a) => a.id));
  const byAccount = totalsByAccount(totals);

  for (const a of accountRows) {
    const sums = byAccount.get(a.id) ?? { debit: 0, credit: 0 };
    const balance = Number(a.opening_balance || 0) + (sums.debit - sums.credit);
    if (Math.abs(balance) > 0.005) {
      nonZeroAccounts.push({ code: a.code, name: a.name, balance });
    }
  }
  if (nonZeroAccounts.length) {
    reasons.push(`${nonZeroAccounts.length} ledger account(s) still carry a balance.`);
  }

  // Any journal history is permanent audit evidence. A zero balance is not enough
  // to delete a member because a new application could then reuse the identity.
  const journalQueries = [
    supabase
      .from("journal_lines")
      .select("*", { count: "exact", head: true })
      .eq("member_id", memberId),
    accountRows.length
      ? supabase
          .from("journal_lines")
          .select("*", { count: "exact", head: true })
          .in("account_id", accountRows.map((a) => a.id))
      : Promise.resolve({ count: 0 }),
  ];
  const journalResults = await Promise.all(journalQueries);
  const journalLines = (journalResults[0]?.count ?? 0) + (journalResults[1]?.count ?? 0);
  if (journalLines > 0) {
    reasons.push(`${journalLines} journal line(s) exist for this member and must be retained for audit.`);
  }

  // 2. Active loans
  const { count: activeLoansCount } = await supabase
    .from("loans")
    .select("*", { count: "exact", head: true })
    .eq("member_id", memberId)
    .eq("status", "Active");
  const activeLoans = activeLoansCount ?? 0;
  if (activeLoans > 0) reasons.push(`${activeLoans} active loan(s) on record.`);

  // 3. Pending requests
  const { count: pendingReqCount } = await supabase
    .from("requests")
    .select("*", { count: "exact", head: true })
    .eq("member_id", memberId)
    .eq("status", "Pending");
  const pendingRequests = pendingReqCount ?? 0;
  if (pendingRequests > 0) reasons.push(`${pendingRequests} pending request(s) awaiting review.`);

  return {
    canRemove: reasons.length === 0,
    reasons,
    nonZeroAccounts,
    activeLoans,
    pendingRequests,
    journalLines,
  };
}

/**
 * Deletes all traces of a member. Caller must have run precheckMemberRemoval() first.
 * Order matters — child rows first, member row last, then auth user via edge function.
 */
export async function removeMemberCompletely(memberId: string): Promise<void> {
  // Load minimal member info for logging + auth user id
  const { data: member } = await supabase
    .from("members").select("id, staff_id, surname, other_names, user_id")
    .eq("id", memberId).maybeSingle();

  // Delete child rows scoped by member
  await supabase.from("deduction_instructions").delete().eq("member_id", memberId);
  await supabase.from("member_opening_balances").delete().eq("member_id", memberId);
  await supabase.from("loan_guarantors").delete().eq("guarantor_member_id", memberId);

  // Cancel any pending requests submitted by / for this member
  await supabase.from("requests").delete().eq("member_id", memberId);

  // Member-owned accounts (safe to delete only if precheck passed — no journal_lines exist)
  const { data: accts } = await supabase.from("accounts").select("id").eq("member_id", memberId);
  const acctIds = (accts ?? []).map((a: any) => a.id);
  if (acctIds.length) {
    await supabase.from("accounts").delete().in("id", acctIds);
  }

  // Finally, delete the member row itself
  const { error: memErr } = await supabase.from("members").delete().eq("id", memberId);
  if (memErr) throw memErr;

  // Delete auth user via edge function (best-effort)
  if (member?.user_id) {
    try {
      await supabase.functions.invoke("delete-member-auth-user", {
        body: { authUserId: member.user_id },
      });
    } catch (e) {
      // eslint-disable-next-line no-console
      console.warn("auth user delete failed", (e as Error).message);
    }
  }

  await logActivity({
    action: "member.remove",
    entityType: "member",
    entityId: memberId,
    summary: `Removed member ${member?.staff_id ?? ""} ${((member?.other_names ?? "") + " " + (member?.surname ?? "")).trim()}`.trim(),
    metadata: { staff_id: member?.staff_id },
  });
}
