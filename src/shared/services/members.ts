import { supabase } from "@/shared/integrations/supabase/client";
import { apiRequest } from "@/shared/lib/api";

export type MemberRow = {
  id: string;
  user_id: string | null;
  staff_id: string;
  surname: string;
  other_names: string;
  full_name: string;
  gender: "Male" | "Female" | null;
  phone: string | null;
  /** Correspondence email — different from the login/auth email. */
  email: string | null;
  department: string | null;
  designation: string | null;
  date_employed: string | null;
  date_joined: string;
  bank_name: string | null;
  bank_account_no: string | null;
  bank_account_name: string | null;
  monthly_savings: number;
  target_savings_tranche1?: number | null;
  target_savings_tranche2?: number | null;
  target_savings_date?: string | null;
  status: "Active" | "Suspended" | "Closed" | "Pending" | "Migrated";
  notes: string | null;
  address: string | null;
  location: string | null;
  dob: string | null;
  photo_url: string | null;
  next_of_kin_name: string | null;
  next_of_kin_relationship: string | null;
  next_of_kin_phone: string | null;
  created_at: string;
  updated_at: string;
};

function mapRow(r: any): MemberRow {
  const composed = `${r.surname ?? ""} ${r.other_names ?? ""}`.trim();
  return {
    ...r,
    date_joined: r.date_joined ?? r.created_at ?? "",
    full_name: composed || `Staff #${r.staff_id ?? "—"}`,
  };
}

export type GuarantorCandidate = {
  id: string;
  staff_id: string;
  surname: string;
  other_names: string;
  phone: string;
  location: string;
};

/** Minimal active-member directory for the guarantor picker. */
export async function listGuarantorCandidates(): Promise<GuarantorCandidate[]> {
  return apiRequest<GuarantorCandidate[]>("/v1/members/guarantor-candidates/");
}

export async function listMembers(): Promise<MemberRow[]> {
  const { data, error } = await supabase
    .from("members")
    .select("*")
    .order("staff_id", { ascending: true });
  if (error) throw error;
  return (data ?? []).map(mapRow);
}

export async function getMember(id: string): Promise<MemberRow | null> {
  const { data, error } = await supabase
    .from("members")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data ? mapRow(data) : null;
}

export async function getMemberByStaffId(staffId: string): Promise<MemberRow | null> {
  const { data, error } = await supabase
    .from("members")
    .select("*")
    .eq("staff_id", staffId)
    .maybeSingle();
  if (error) throw error;
  return data ? mapRow(data) : null;
}

export type NewMemberInput = {
  staff_id: string;
  surname: string;
  other_names: string;
  gender?: "Male" | "Female" | null;
  phone?: string | null;
  email?: string | null;
  department?: string | null;
  designation?: string | null;
  date_employed?: string | null;
  bank_name?: string | null;
  bank_account_no?: string | null;
  bank_account_name?: string | null;
  monthly_savings?: number;
  notes?: string | null;
  address?: string | null;
  location?: string | null;
  dob?: string | null;
  photo_url?: string | null;
  next_of_kin_name?: string | null;
  next_of_kin_relationship?: string | null;
  next_of_kin_phone?: string | null;
};


export async function createMember(input: NewMemberInput): Promise<MemberRow> {
  const { data, error } = await supabase
    .from("members")
    .insert(input as any)

    .select("*")
    .single();
  if (error) throw error;
  return mapRow(data);
}

export async function updateMemberStatus(
  id: string,
  status: "Active" | "Suspended" | "Closed" | "Pending" | "Migrated",
): Promise<void> {
  const { error } = await supabase
    .from("members")
    .update({ status })
    .eq("id", id);
  if (error) throw error;
}

export async function updateMember(
  id: string,
  patch: Partial<NewMemberInput>,
): Promise<MemberRow> {
  // Strip immutable / auth-linked columns so a stray field on client state
  // cannot trip the members WITH CHECK policy (user_id = auth.uid()).
  const IMMUTABLE = new Set([
    "id", "user_id", "staff_id", "status", "created_at", "updated_at",
    "date_joined", "is_seeded", "full_name",
  ]);
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(patch)) {
    if (!IMMUTABLE.has(k)) clean[k] = v;
  }
  const { data, error } = await supabase
    .from("members")
    .update(clean as any)
    .eq("id", id)
    .select("*")
    .single();
  if (error) {
    if ((error as any).code === "42501" || /row-level security/i.test(error.message)) {
      throw new Error(
        "Your account isn't linked to this member record. Please sign out and sign in again, or contact an administrator.",
      );
    }
    throw error;
  }
  return mapRow(data);
}

/**
 * Self-heal helper: when a member logs in but their members.user_id is null,
 * this RPC (server-side, SECURITY DEFINER) will link the row using the
 * authenticated user's email. Silently no-ops if already linked.
 */
export async function linkMemberToAuthUser(memberId: string): Promise<void> {
  const { error } = await (supabase.rpc as any)("link_member_to_auth_user", {
    p_member_id: memberId,
  });
  if (error) {
    // Don't crash the app if the RPC hasn't been deployed yet; log and continue.
    // eslint-disable-next-line no-console
    console.warn("link_member_to_auth_user failed", error.message);
  }
}

export type DeductionInstruction = {
  tranche: string;
  enabled: boolean;
  amount: number;
};

export async function getDeductionInstructions(memberId: string): Promise<DeductionInstruction[]> {
  const { data, error } = await supabase
    .from("deduction_instructions")
    .select("tranche, enabled, amount")
    .eq("member_id", memberId);
  if (error) throw error;
  return ((data ?? []) as any[]).map((row) => ({
    tranche: row.tranche,
    enabled: !!row.enabled,
    amount: Number(row.amount) || 0,
  })) as DeductionInstruction[];
}
