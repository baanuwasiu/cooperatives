import { supabase } from "@/shared/integrations/supabase/client";

export type StaffUser = {
  userId: string;
  /** Member staff ID (e.g. "1234"). Null for accounts with no member record. */
  staffId: string | null;
  firstName: string;
  lastName: string;
  role: string;
};

/**
 * Lists all users with an admin/accountant/super_admin role,
 * joined to their member profile for display names.
 */
export async function listAdminUsers(): Promise<StaffUser[]> {
  const { data: roles, error } = await supabase
    .from("user_roles")
    .select("user_id, role")
    .in("role", ["super_admin", "admin", "accountant"]);
  if (error) throw error;
  if (!roles || roles.length === 0) return [];

  const uids = Array.from(new Set(roles.map((r: any) => r.user_id)));
  const { data: members } = await supabase
    .from("members")
    .select("user_id, surname, other_names, staff_id")
    .in("user_id", uids);

  const byUid = new Map<string, { surname: string; other_names: string; staff_id?: string }>();
  (members || []).forEach((m: any) => byUid.set(m.user_id, m));

  const rank: Record<string, number> = { super_admin: 0, admin: 1, accountant: 2 };
  const byUser = new Map<string, any>();
  for (const role of roles) {
    const existing = byUser.get(role.user_id);
    if (!existing || (rank[role.role] ?? 99) < (rank[existing.role] ?? 99)) {
      byUser.set(role.user_id, role);
    }
  }

  return Array.from(byUser.values()).map((r: any) => {
    const m = byUid.get(r.user_id);
    const first = m?.other_names?.split(" ")[0] ?? "Administrator";
    return {
      userId: String(r.user_id),
      staffId: m?.staff_id != null ? String(m.staff_id) : null,
      firstName: first,
      lastName: m?.surname ?? "",
      role: r.role,
    };
  });
}

export async function getPendingJournalCount(userId: string): Promise<number> {
  if (!userId) return 0;
  const { count } = await supabase
    .from("journal_entries")
    .select("id", { count: "exact", head: true })
    .eq("assigned_to", userId)
    .eq("status", "PendingApproval");
  return count ?? 0;
}
