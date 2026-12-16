import { supabase } from "@/shared/integrations/supabase/client";
import { apiRequest } from "@/shared/lib/api";

export type OffsetRequestStatus = "Pending" | "Approved" | "Rejected" | "Cancelled" | "Fulfilled";

export type OffsetRequestRow = {
  id: string;
  reference: string | null;
  status: OffsetRequestStatus;
  amount: number;
  createdAt: string;
  payload: {
    amount?: number;
    sourceAccountId?: string;
    sourceCode?: string;
    sourceName?: string;
    targetAccountId?: string;
    targetCode?: string;
    targetName?: string;
    memberName?: string;
    staffId?: string;
  };
};

function mapOffset(row: any): OffsetRequestRow {
  return {
    id: row.id,
    reference: row.reference ?? null,
    status: row.status,
    amount: Number(row.amount) || 0,
    createdAt: row.created_at,
    payload: row.payload ?? {},
  };
}

export async function submitOffsetRequest(input: {
  memberId: string;
  submittedBy: string | null;
  amount: number;
  source: { id: string; code: string; name: string };
  target: { id: string; code: string; name: string };
  memberName: string;
  staffId: string;
}): Promise<OffsetRequestRow> {
  const { data, error } = await supabase
    .from("requests")
    .insert({
      kind: "Offset",
      status: "Pending",
      member_id: input.memberId,
      submitted_by: input.submittedBy,
      amount: input.amount,
      payload: {
        amount: input.amount,
        sourceAccountId: input.source.id,
        sourceCode: input.source.code,
        sourceName: input.source.name,
        targetAccountId: input.target.id,
        targetCode: input.target.code,
        targetName: input.target.name,
        memberName: input.memberName,
        staffId: input.staffId,
      },
    } as any)
    .select("*")
    .single();
  if (error) throw error;
  return mapOffset(data);
}

export async function listOffsetRequestsForMember(memberId: string): Promise<OffsetRequestRow[]> {
  const { data, error } = await supabase
    .from("requests")
    .select("*")
    .eq("member_id", memberId)
    .eq("kind", "Offset")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map(mapOffset);
}

export async function listOffsetRequests(): Promise<OffsetRequestRow[]> {
  const { data, error } = await supabase
    .from("requests")
    .select("*")
    .eq("kind", "Offset")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map(mapOffset);
}

export async function approveOffsetRequest(requestId: string, note = ""): Promise<void> {
  await apiRequest(`/v1/requests/${requestId}/approve/`, {
    method: "POST",
    body: { note },
  });
}

export async function rejectOffsetRequest(requestId: string, reason: string): Promise<void> {
  await apiRequest(`/v1/requests/${requestId}/reject/`, {
    method: "POST",
    body: { reason: reason || "Rejected by administrator." },
  });
}


export async function pendingOffsetCount(): Promise<number> {
  const { count } = await supabase
    .from("requests")
    .select("id", { count: "exact", head: true })
    .eq("kind", "Offset")
    .eq("status", "Pending");
  return count ?? 0;
}
