import { supabase } from "@/shared/integrations/supabase/client";

/**
 * Unmatched (suspense) recovery lines — deductions remitted for staff who are
 * not registered members. Amounts sit in the suspense account until the staff
 * is registered and the entry is resolved.
 */
export interface UnmatchedRecovery {
  id: string;
  batchId: string | null;
  batchNo?: string | null;
  periodDate: string | null;
  tranche: string | null;
  staffId: string;
  fullName: string;
  amount: number;
  status: "pending" | "resolved";
  memberId: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

// The table is not in the generated types yet — access it untyped.
const table = () => (supabase as any).from("recovery_unmatched");

function mapRow(r: any): UnmatchedRecovery {
  return {
    id: r.id,
    batchId: r.batch_id ?? null,
    batchNo: r.batch_no ?? null,
    periodDate: r.period_date ?? null,
    tranche: r.tranche ?? null,
    staffId: r.staff_id ?? "",
    fullName: r.full_name ?? "",
    amount: Number(r.amount) || 0,
    status: r.status === "resolved" ? "resolved" : "pending",
    memberId: r.member_id ?? null,
    resolvedAt: r.resolved_at ?? null,
    createdAt: r.created_at,
  };
}

export async function listUnmatchedRecoveries(): Promise<UnmatchedRecovery[]> {
  const { data, error } = await table()
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data || []).map(mapRow);
}

export async function recordUnmatchedRecoveries(
  rows: Array<{
    batchId: string;
    batchNo: string;
    periodDate: string;
    tranche: string;
    staffId: string;
    fullName: string;
    amount: number;
  }>,
): Promise<void> {
  if (!rows.length) return;
  const { error } = await table().insert(
    rows.map((r) => ({
      batch_id: r.batchId,
      batch_no: r.batchNo,
      period_date: r.periodDate,
      tranche: r.tranche,
      staff_id: r.staffId,
      full_name: r.fullName,
      amount: r.amount,
      status: "pending",
    })),
  );
  if (error) throw error;
}

/**
 * Resolve a suspense line once the staff has been registered.
 * Requires an existing member with the same staff ID.
 */
export async function resolveUnmatchedRecovery(id: string, staffId: string): Promise<void> {
  const sid = staffId.replace(/\D/g, "").padStart(4, "0");
  const { data: member, error: mErr } = await supabase
    .from("members")
    .select("id")
    .eq("staff_id", sid)
    .maybeSingle();
  if (mErr) throw mErr;
  if (!member) throw new Error("No member found with this Staff ID yet");

  const { error } = await table()
    .update({ status: "resolved", member_id: member.id, resolved_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw error;
}

/** Filter CSV actuals against known members, returning the unknown staff IDs. */
export async function findUnknownStaffIds(staffIds: string[]): Promise<Set<string>> {
  const norm = Array.from(new Set(staffIds.map((s) => s.replace(/\D/g, "").padStart(4, "0"))));
  if (!norm.length) return new Set();
  const { data, error } = await supabase
    .from("members")
    .select("staff_id")
    .in("staff_id", norm);
  if (error) throw error;
  const known = new Set((data || []).map((m) => m.staff_id));
  return new Set(norm.filter((s) => !known.has(s)));
}
