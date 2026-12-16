import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  ReactNode,
} from "react";
import { supabase } from "@/shared/integrations/supabase/client";

export type AppRole =
  | "super_admin"
  | "admin"
  | "accountant"
  | "auditor"
  | "external_auditor"
  | "store_keeper"
  | "member";

export type MemberRow = {
  id: string;
  staff_id: string;
  surname: string;
  other_names: string;
  email: string | null;
  status: string;
  user_id: string | null;
  is_seeded?: boolean;
  photo_url?: string | null;
};

/** Session/User shapes compatible with what the rest of the app reads. */
export type AuthUser = {
  id: string;
  email: string | null;
  username: string;
  user_metadata: { full_name?: string };
};

export type AuthSession = { user: AuthUser };

type AuthContextType = {
  session: AuthSession | null;
  user: AuthUser | null;
  member: MemberRow | null;
  roles: AppRole[];
  loading: boolean;
  isAuthenticated: boolean;
  isStaff: boolean;
  isAuditor: boolean;
  /** True when the signed-in user holds the External Auditor role. */
  isExternalAuditor: boolean;
  /**
   * Re-read /auth/me/ so components holding `member` pick up edits.
   * The header avatar reads `member`, which is loaded once at sign-in — without
   * this, a saved profile photo would not appear there until the next login.
   */
  refreshMember: () => Promise<void>;
  signInWithStaffId: (
    staffId: string,
    password: string,
  ) => Promise<{ success: boolean; error?: string }>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const STAFF_ROLES: AppRole[] = ["super_admin", "admin", "accountant", "auditor", "store_keeper"];
const AUDITOR_ROLES: AppRole[] = ["auditor", "external_auditor"];

/**
 * One round trip, not two.
 *
 * The Supabase version resolved a Staff ID to an email through the
 * `resolve-staff-email` edge function and then signed in. Django's
 * `/api/auth/login/` accepts `staff_id` directly, so the identity lookup and the
 * credential check are the same request — and `/api/auth/me/` returns the member and
 * roles alongside the user, replacing the separate `members` + `user_roles` queries.
 *
 * The self-heal relink (a member row whose `user_id` was still null) is gone from the
 * client on purpose: linking a login to a member record is now the backend's job,
 * since only the server can do it without a racy read-then-write.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [member, setMember] = useState<MemberRow | null>(null);
  const [roles, setRoles] = useState<AppRole[]>([]);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async () => {
    const { data, error } = await supabase.auth.getMe();

    if (error || !data?.user) {
      setSession(null);
      setUser(null);
      setMember(null);
      setRoles([]);
      return;
    }

    setUser(data.user);
    setSession({ user: data.user });
    setMember(data.member ?? null);
    setRoles((data.roles ?? []) as AppRole[]);
  }, []);

  useEffect(() => {
    let cancelled = false;

    // Register the listener first so a sign-in during the initial load is not missed.
    const { data: sub } = supabase.auth.onAuthStateChange(() => {
      void loadProfile();
    });

    void loadProfile().finally(() => {
      if (!cancelled) setLoading(false);
    });

    return () => {
      cancelled = true;
      sub?.subscription?.unsubscribe?.();
    };
  }, [loadProfile]);

  const signInWithStaffId = useCallback(
    async (staffId: string, password: string) => {
      const { error } = await supabase.auth.signInWithStaffId({ staffId, password });

      if (error) {
        // The backend distinguishes an unknown Staff ID from a bad password only by
        // the message; the UI shows one wording for both so the form cannot be used
        // to enumerate valid Staff IDs.
        const detail =
          (error as any)?.data?.detail ??
          (error as any)?.data?.error ??
          (error as any)?.message ??
          "";
        return {
          success: false,
          error: /closed|reactivat/i.test(String(detail))
            ? "This membership is closed. Reactivate your account to continue."
            : "Invalid Staff ID or password. Please try again.",
        };
      }

      setLoading(true);
      try {
        await loadProfile();
        return { success: true };
      } finally {
        setLoading(false);
      }
    },
    [loadProfile],
  );

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setSession(null);
    setUser(null);
    setMember(null);
    setRoles([]);
  }, []);

  const hasAuditorRole = roles.some((r) => AUDITOR_ROLES.includes(r));
  const hasWriteRole = roles.some((r) =>
    ["super_admin", "admin", "accountant", "store_keeper"].includes(r),
  );
  const isAuditor = hasAuditorRole && !hasWriteRole;
  const isExternalAuditor = roles.includes("external_auditor");
  const isStaff = roles.some((r) => STAFF_ROLES.includes(r)) && !isAuditor;

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        member,
        roles,
        loading,
        isAuthenticated: !!session,
        isStaff,
        isAuditor,
        isExternalAuditor,
        signInWithStaffId,
        signOut,
        refreshMember: loadProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
