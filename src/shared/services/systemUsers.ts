import { supabase } from "@/shared/integrations/supabase/client";

export type AppRole =
  | "super_admin" | "admin" | "accountant" | "auditor" | "store_keeper"
  | "external_auditor";

export const APP_ROLES: { value: AppRole; label: string }[] = [
  { value: "super_admin",      label: "Super Admin" },
  { value: "admin",            label: "Administrator" },
  { value: "accountant",       label: "Accountant" },
  { value: "auditor",          label: "Auditor (Internal)" },
  { value: "store_keeper",     label: "Store Keeper" },
  { value: "external_auditor", label: "External Auditor" },
];

export const ROLE_LABEL: Record<AppRole, string> = APP_ROLES.reduce(
  (acc, r) => ({ ...acc, [r.value]: r.label }),
  {} as Record<AppRole, string>,
);

export type SystemUserRow = {
  /** user_roles.id */
  id: string;
  /** auth user id */
  userId: string;
  role: AppRole;
  grantedAt: string;
  /** linked member info (if user is a member) */
  memberId: string | null;     // members.id (uuid)
  staffId: string | null;      // members.staff_id (4-digit)
  firstName: string;
  lastName: string;
  email: string;
  status: "Active" | "Suspended" | "Closed";
};

function splitName(other_names: string | null, surname: string | null) {
  const first = (other_names ?? "").split(" ")[0] || "User";
  const last = surname ?? "";
  return { firstName: first, lastName: last };
}

const STAFF_ROLE_VALUES = APP_ROLES.map((r) => r.value);
// The developer Super Admin is not managed from this screen.
const MANAGEABLE_STAFF_ROLE_VALUES = STAFF_ROLE_VALUES.filter((role) => role !== "super_admin");

/**
 * Staff role assignments only.
 *
 * This screen manages staff. Every member also holds a `member` role (granted at
 * registration), so listing all role rows put ordinary members in a table headed "Staff
 * ID / Role" — and their role label was blank, because `member` is deliberately not one of
 * the staff roles. Filtering at the query keeps the table to what it claims to show.
 */
export async function listSystemUsers(): Promise<SystemUserRow[]> {
  const { data: roles, error } = await supabase
    .from("user_roles")
    .select("id, user_id, role, granted_at, user_email, username, user_first_name, user_last_name")
    .in("role", MANAGEABLE_STAFF_ROLE_VALUES)
    .order("granted_at", { ascending: false });
  if (error) throw error;
  if (!roles || roles.length === 0) return [];

  const uids = Array.from(new Set(roles.map((r: any) => r.user_id)));
  const { data: members } = await supabase
    .from("members")
    .select("id, user_id, staff_id, surname, other_names, email, status")
    .in("user_id", uids);

  const byUid = new Map<string, any>();
  (members ?? []).forEach((m: any) => byUid.set(m.user_id, m));

  return roles.map((r: any) => {
    const m = byUid.get(r.user_id);
    const { firstName: memberFirstName, lastName: memberLastName } = splitName(
      m?.other_names ?? null,
      m?.surname ?? null,
    );
    return {
      id: r.id,
      userId: r.user_id,
      role: r.role as AppRole,
      grantedAt: r.granted_at,
      memberId: m?.id ?? null,
      staffId: m?.staff_id ?? null,
      firstName: m ? memberFirstName : (r.user_first_name || r.username || "User"),
      lastName: m ? memberLastName : (r.user_last_name ?? ""),
      email: m?.email ?? r.user_email ?? r.username ?? "—",
      status: (m?.status as SystemUserRow["status"]) ?? "Active",
    };
  });
}

/** Members that have a linked auth user_id but no assigned role yet. */
export async function listAssignableMembers(): Promise<
  { memberId: string; staffId: string; fullName: string; email: string; userId: string }[]
> {
  const { data: members, error } = await supabase
    .from("members")
    .select("id, user_id, staff_id, surname, other_names, email, status")
    .not("user_id", "is", null)
    .eq("status", "Active");
  if (error) throw error;

  const uids = (members ?? []).map((m: any) => m.user_id);
  if (uids.length === 0) return [];

  const { data: roles } = await supabase
    .from("user_roles")
    .select("user_id")
    .in("user_id", uids);
  // Only a STAFF role disqualifies someone. Every member holds a `member` role from
  // registration, so treating any role as "taken" hid every candidate and the picker
  // was always empty.
  const taken = new Set(
    (roles ?? [])
      .filter((r: any) => STAFF_ROLE_VALUES.includes(r.role))
      .map((r: any) => r.user_id),
  );

  return (members ?? [])
    .filter((m: any) => !taken.has(m.user_id))
    .map((m: any) => ({
      memberId: m.id,
      staffId: m.staff_id,
      fullName: `${m.other_names ?? ""} ${m.surname ?? ""}`.trim(),
      email: m.email ?? "—",
      userId: m.user_id,
    }));
}

export async function assignRole(userId: string, role: AppRole): Promise<void> {
  const { error } = await supabase
    .from("user_roles")
    // Record the grant time; the table shows it and nothing else fills it in.
    .insert({ user_id: userId, role, granted_at: new Date().toISOString() } as any);
  if (error) throw error;
}

/** Create a read-only External Auditor with temporary credentials. Administrator or Super Admin. */
export async function createExternalAuditor(input: {
  fullName: string;
  email: string;
  password: string;
  expiresAt: string; // ISO date
}): Promise<{ email: string; password: string; expiresAt: string }> {
  const { data, error } = await supabase.functions.invoke("create-external-auditor", {
    body: input,
  });
  if (error) throw error;
  if ((data as any)?.error) throw new Error((data as any).error);
  return data as any;
}

export async function revokeRole(roleRowId: string): Promise<void> {
  const { error } = await supabase.from("user_roles").delete().eq("id", roleRowId);
  if (error) throw error;
}

export async function setMemberStatus(
  memberId: string,
  status: "Active" | "Suspended" | "Closed",
): Promise<void> {
  const { error } = await supabase.from("members").update({ status }).eq("id", memberId);
  if (error) throw error;
}

export async function sendPasswordResetEmail(email: string): Promise<void> {
  const redirectTo = `${window.location.origin}/staff/forgot-password`;
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
  if (error) throw error;
}
