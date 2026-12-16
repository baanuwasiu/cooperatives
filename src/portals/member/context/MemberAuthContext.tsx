// Member-portal identity and balances.
//
// WAS A MOCK
//   This used to resolve the signed-in user against `memberAccounts` — a hardcoded array in
//   `src/data/members/memberPortalData.ts` — and fall back to an object whose balances were
//   all zero. So the portal showed nothing about a real member: the dashboard, savings,
//   loans and withdrawals pages all read `member.balances`, which came from that fixture
//   rather than from the ledger. Posting an opening-balance journal changed the admin
//   reports and left the member's own screen unchanged.
//
// NOW LIVE
//   Identity comes from `/auth/me/` (already in AuthContext), the member row from
//   `/v1/members/{id}/`, the balances from `getMemberAccountBalances` (posted journal lines
//   plus opening balances, signed by each account's normal side) and the standing mandate
//   from `deduction_instructions`.
//
//   The hook keeps the old `MemberAccount` shape so no page had to change, but every field
//   is now real. `refresh()` re-reads, which the pages can call after an action that moves
//   money.

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/shared/AuthContext";
import type { MemberAccount } from "@/portals/member/data/memberPortalData";
import { getDeductionInstructions, getMember } from "@/shared/services/members";
import { getMemberAccountBalances } from "@/shared/services/memberAccounts";

export type { MemberAccount };

const EMPTY_BALANCES = {
  monthlySavings: 0,
  targetSavings: 0,
  outstandingLoans: 0,
  creditSales: 0,
};

function emptyAccount(id: string, memberId: string, fullName: string): MemberAccount {
  return {
    id,
    memberId,
    password: "",
    fullName,
    imageUrl: "",
    email: "",
    telephone: "",
    location: "",
    address: "",
    dob: "",
    gender: "",
    registrationDate: "",
    status: "Active",
    nextOfKin: { name: "", relationship: "", phone: "" },
    deductionInstructions: {
      tranche1: { enabled: false, amount: 0 },
      tranche2: { enabled: false, amount: 0 },
    },
    balances: { ...EMPTY_BALANCES },
  };
}

/** Assemble the account shape the member pages expect, from live data. */
async function loadAccount(member: {
  id: string;
  staff_id: string;
  surname?: string;
  other_names?: string;
}): Promise<MemberAccount> {
  const [row, balances, instructions] = await Promise.all([
    getMember(member.id).catch(() => null),
    getMemberAccountBalances(member.id).catch(() => null),
    getDeductionInstructions(member.id).catch(() => []),
  ]);

  const fullName =
    `${row?.other_names ?? member.other_names ?? ""} ${row?.surname ?? member.surname ?? ""}`.trim();

  const account = emptyAccount(row?.id ?? member.id, row?.staff_id ?? member.staff_id, fullName);

  if (row) {
    account.fullName = fullName || account.fullName;
    account.imageUrl = row.photo_url ?? "";
    account.email = row.email ?? "";
    account.telephone = row.phone ?? "";
    account.location = row.location ?? "";
    account.address = row.address ?? "";
    account.dob = row.dob ?? "";
    account.gender = row.gender ?? "";
    account.registrationDate = row.date_joined ?? "";
    account.status = row.status === "Suspended" ? "Suspended" : "Active";
    account.nextOfKin = {
      name: row.next_of_kin_name ?? "",
      relationship: row.next_of_kin_relationship ?? "",
      phone: row.next_of_kin_phone ?? "",
    };
  }

  const t1 = instructions.find((d) => d.tranche === "Tranche1");
  const t2 = instructions.find((d) => d.tranche === "Tranche2");
  account.deductionInstructions = {
    tranche1: { enabled: !!t1?.enabled, amount: Number(t1?.amount ?? 0) },
    tranche2: { enabled: !!t2?.enabled, amount: Number(t2?.amount ?? 0) },
  };

  if (balances) {
    account.balances = {
      monthlySavings: balances.totals.monthlySavings,
      targetSavings: balances.totals.targetSavings,
      outstandingLoans: balances.totals.outstandingLoans,
      creditSales: balances.totals.creditSales,
    };
  }

  return account;
}

export function MemberAuthProvider({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

export function useMemberAuth() {
  const { member, loading: authLoading, isAuthenticated, signInWithStaffId, signOut } = useAuth();
  const [account, setAccount] = useState<MemberAccount | null>(null);
  const [loading, setLoading] = useState(false);

  const memberId = member?.id;
  const staffId = member?.staff_id;
  const surname = member?.surname;
  const otherNames = member?.other_names;

  const load = useCallback(async () => {
    if (!memberId || !staffId) {
      setAccount(null);
      return;
    }
    setLoading(true);
    try {
      setAccount(await loadAccount({ id: memberId, staff_id: staffId, surname, other_names: otherNames }));
    } catch {
      // A failed load must not blank the portal; fall back to identity plus zeros.
      setAccount(emptyAccount(memberId ?? "", staffId, `${otherNames ?? ""} ${surname ?? ""}`.trim()));
    } finally {
      setLoading(false);
    }
  }, [memberId, staffId, surname, otherNames]);

  useEffect(() => {
    void load();
  }, [load]);

  const login = async (memberIdInput: string, password: string) => {
    try {
      return await signInWithStaffId(memberIdInput, password);
    } catch (error) {
      console.error("Login error in MemberAuth:", error);
      return {
        success: false,
        error: "An unexpected error occurred. Please try again.",
      };
    }
  };

  const logout = () => {
    void signOut();
  };

  // A signed-in member must never look signed-out while the balances are still loading.
  //
  // `MembersLayout` bounces to the landing page when `!isAuthenticated || !member`, so an
  // account that starts as null after sign-in made a correct login redirect straight back
  // to the login screen — with no error, because nothing had failed. This fallback is
  // derived synchronously from the session, so identity is present immediately and only
  // the figures arrive a moment later.
  const fallback =
    memberId && staffId
      ? emptyAccount(memberId, staffId, `${otherNames ?? ""} ${surname ?? ""}`.trim())
      : null;

  return {
    member: account ?? fallback,
    // True while the session is being restored OR the account is being assembled; pages
    // that gate on this avoid flashing zeros before the balances arrive.
    loading: authLoading || loading,
    isAuthenticated,
    login,
    logout,
    refresh: load,
  };
}
