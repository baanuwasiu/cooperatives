import { apiRequest } from "@/shared/lib/api";

export type MembershipExitAccount = {
  id: string;
  code: string;
  name: string;
  balance: string;
};

export type MembershipExitPreview = {
  member_id: string;
  member_name: string;
  staff_id: string;
  status: string;
  savings: MembershipExitAccount[];
  obligations: MembershipExitAccount[];
  savings_total: string;
  obligations_total: string;
  payout: string;
  eligible: boolean;
  shortfall: string;
};

export async function previewMembershipExit(memberId: string): Promise<MembershipExitPreview> {
  return apiRequest<MembershipExitPreview>(`/v1/members/${memberId}/membership-exit/`);
}

export async function requestMembershipExit(
  memberId: string,
  note: string,
  verifierId: string,
): Promise<{ ok: boolean; request_id: string; reference: string; amount: string; status: string }> {
  return apiRequest(`/v1/members/${memberId}/membership-exit/`, {
    method: "POST",
    body: { note, verifier_id: verifierId },
  });
}
