import { supabase } from "@/shared/integrations/supabase/client";
import { apiRequest } from "@/shared/lib/api";
import { assertRequestOpen } from "@/shared/services/requestAvailability";

// ─── Workflow actions ──────────────────────────────────────────
//
// The review step of every flow now runs on the server. Previously these functions
// set `status` on the requests row and then hand-rolled the consequences in the
// browser: inserting the loan, drafting the journal, creating payout rows, decrementing
// stock. That duplicated the backend services, and — more importantly — the duplicated
// version posted NO journal and moved NO stock, so approving in the UI left the books
// untouched.
//
// Each call below invokes the real service, which posts the journal (or deliberately
// does not, for mandate changes), creates the related records, and enforces the guards:
// sufficient savings, no double approval, cash-has-not-moved, self-approval.
//
// The `actorId` parameters on these functions are now unused — the server acts as the
// authenticated user, which is the only identity it should trust.

type RequestVerb = "approve" | "confirm" | "fulfil" | "reject" | "reverse" | "reset-password" | "guarantor-response";

async function requestAction(
  reqId: string,
  verb: RequestVerb,
  body: Record<string, unknown> = {},
): Promise<any> {
  if (!reqId) throw new Error("This request has no id, so it cannot be actioned.");
  return apiRequest(`/v1/requests/${reqId}/${verb}/`, { method: "POST", body });
}

/** Keep reviewer-note wording consistent with what the server writes. */
function reviewBody(notes?: string): Record<string, unknown> {
  return notes ? { note: notes, reason: notes } : {};
}

// ─── Types ─────────────────────────────────────────────────────

export type RequestStatus = "Pending" | "Approved" | "Rejected" | "Cancelled" | "Fulfilled";
export type RequestKind =
  | "Registration"
  | "Loan"
  | "Withdrawal"
  | "DirectDeposit"
  | "DirectPurchase"
  | "CreditSales"
  | "SavingsRecovery"
  | "Payment"
  | "Journal"
  | "PasswordReset";

// src/services/requests.ts - Update the RegistrationPayload type
export type RegistrationPayload = {
  staffId: string;
  fullName: string;
  surname: string;
  otherNames: string;
  email: string; // Correspondence email
  loginEmail?: string; // {staffId}@cooperative.local (derived, informational)
  password?: string; // Kept in payload until approval creates the auth user, then cleared.
  phone: string;
  gender: "Male" | "Female" | "";
  location: string;
  address?: string;
  dob?: string;
  imageUrl?: string;
  savingsTranche: {
    tranche1: { enabled: boolean; amount: number };
    tranche2: { enabled: boolean; amount: number };
    targetSavings: {
      enabled: boolean;
      targetDate?: string;
      tranche1Amount?: number;
      tranche2Amount?: number;
    };
  };
  nextOfKin: {
    name: string;
    phone: string;
    email: string;
    relationship: string;
  };
  membershipFeePaid: boolean;
  paymentReference?: string;
  remarks?: string;
};

export type RegistrationRequestRow = {
  id: string;
  /** Human-readable ID, e.g. REG-2026-000001. Null only for rows predating it. */
  reference: string | null;
  status: RequestStatus;
  createdAt: string;
  reviewedAt: string | null;
  reviewerNotes: string | null;
  payload: RegistrationPayload;
};

// ─── Mapping ───────────────────────────────────────────────────

function mapRegistration(row: any): RegistrationRequestRow {
  const p = (row.payload ?? {}) as RegistrationPayload;
  return {
    id: row.id,
    reference: row.reference ?? null,
    status: row.status,
    createdAt: row.created_at,
    reviewedAt: row.reviewed_at,
    reviewerNotes: row.reviewer_notes,
    payload: p,
  };
}

// ─── Public API ────────────────────────────────────────────────

export async function listRegistrationRequests(): Promise<RegistrationRequestRow[]> {
  const { data, error } = await supabase
    .from("requests")
    .select("*")
    .eq("kind", "Registration")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map(mapRegistration);
}

/**
 * Submit a membership application.
 *
 * Runs server-side (`submit-registration`) because the form is filled in by a
 * signed-out visitor: a direct insert arrives as `anon` with
 * `submitted_by = null`, which no RLS policy on `requests` can satisfy, and
 * Postgres answers with the bare "new row violates row-level security policy".
 * The function uses the service-role key instead, so `requests` stays closed to
 * anonymous writes.
 */
export async function submitRegistrationRequest(
  payload: RegistrationPayload,
): Promise<RegistrationRequestRow> {
  const { data, error } = await supabase.functions.invoke("submit-registration", {
    body: { payload },
  });

  // functions.invoke reports transport/HTTP failures via `error`; the function's
  // own, more useful message arrives in `data.error`.
  const message = (data as any)?.error;
  if (message) throw new Error(message);
  if (error) {
    throw new Error(
      /failed to fetch|network/i.test(error.message)
        ? "Could not reach the server. Check your connection and try again."
        : error.message,
    );
  }
  if (!(data as any)?.ok) {
    throw new Error("The application was not saved. Please try again or contact the cooperative office.");
  }

  return {
    id: (data as any).id,
    reference: (data as any).reference ?? null,
    status: ((data as any).status ?? "Pending") as RequestStatus,
    createdAt: new Date().toISOString(),
    reviewedAt: null,
    reviewerNotes: null,
    payload,
  };
}

/** Staff ID vetting — returns reason string if unavailable, or null if free. */
export async function staffIdAvailability(staffId: string): Promise<string | null> {
  const [{ data: members }, { data: pendingReqs }] = await Promise.all([
    supabase.from("members").select("id").eq("staff_id", staffId).limit(1),
    supabase
      .from("requests")
      .select("id, payload, status")
      .eq("kind", "Registration")
      .in("status", ["Pending", "Approved"]),
  ]);
  if (members && members.length > 0) {
    return "This Staff ID is already registered as a member.";
  }
  const dup = (pendingReqs ?? []).find(
    (r: any) => (r.payload?.staffId ?? "") === staffId,
  );
  if (dup) return "A registration request for this Staff ID is already pending.";
  return null;
}

export async function setRegistrationFeePaid(
  reqId: string,
  payload: RegistrationPayload,
  paid: boolean,
): Promise<void> {
  const next = { ...payload, membershipFeePaid: paid };
  const { error } = await supabase
    .from("requests")
    .update({ payload: next as any })
    .eq("id", reqId);
  if (error) throw error;
}

export async function rejectRegistrationRequest(
  reqId: string,
  actorId: string,
  reason: string,
): Promise<void> {
  await requestAction(reqId, "reject", { reason: reason || "Rejected by administrator." });
}

/**
 * Approve a registration.
 *
 * The whole flow now runs server-side: create the login (with the password hash stored
 * at submission), create the members row, seed deduction instructions, provision the
 * member's ledger accounts, and draft the registration-fee journal through the shared
 * approval queue. Every one of those steps used to be duplicated here.
 *
 * Returns a warning string when the server reports a recoverable problem (for example
 * a missing preset account), so the UI can still tell the administrator what to fix.
 */
export async function approveRegistrationRequest(
  req: RegistrationRequestRow,
  actorId: string,
  notes?: string,
): Promise<{ provisioningWarning?: string }> {
  const result = await requestAction(req.id, "approve", reviewBody(notes));
  const warnings: string[] = [];
  if (Array.isArray(result?.warnings)) warnings.push(...result.warnings);
  if (result?.provisioning_warning) warnings.push(String(result.provisioning_warning));
  return { provisioningWarning: warnings.filter(Boolean).join(" | ") || undefined };
}

export async function reverseApprovedRegistration(
  requestId: string,
  actorId: string,
  actorName: string,
  reason: string,
  refundConfirmed: boolean,
): Promise<void> {
  await requestAction(requestId, "reverse", {
    reason,
    refund_confirmed: refundConfirmed,
  });
}

export async function pendingRegistrationCount(): Promise<number> {
  const { count, error } = await supabase
    .from("requests")
    .select("id", { count: "exact", head: true })
    .eq("kind", "Registration")
    .eq("status", "Pending");
  if (error) throw error;
  return count ?? 0;
}

// ─── Withdrawals ───────────────────────────────────────────────

export type WithdrawalPayload = {
  staffId: string;
  fullName: string;
  phone: string;
  location: string;
  requestedAmount: number;
  approvedAmount?: number;
  /** Legacy field retained for older requests; new requests omit it. */
  purpose?: string;
  personalAccount: { bankName: string; accountName: string; accountNumber: string };
  adminCharge?: number;
};

export type WithdrawalRequestRow = {
  id: string;
  memberId: string | null;
  status: RequestStatus;
  createdAt: string;
  reviewedAt: string | null;
  reviewerNotes: string | null;
  paymentStatus?: string | null;
  paymentNo?: string | null;
  payload: WithdrawalPayload;
};

function mapWithdrawal(row: any): WithdrawalRequestRow {
  return {
    id: row.id,
    memberId: row.member_id,
    status: row.status,
    createdAt: row.created_at,
    reviewedAt: row.reviewed_at,
    reviewerNotes: row.reviewer_notes,
    paymentStatus: row.payment_status ?? null,
    paymentNo: row.payment_no ?? null,
    payload: (row.payload ?? {}) as WithdrawalPayload,
  };
}

export async function listWithdrawalRequests(): Promise<WithdrawalRequestRow[]> {
  const { data, error } = await supabase
    .from("requests")
    .select("*")
    .eq("kind", "Withdrawal")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map(mapWithdrawal);
}

/** Member-scoped history: the server identifies the member from the session. */
export async function listMyWithdrawalRequests(): Promise<WithdrawalRequestRow[]> {
  const rows = await apiRequest<any[]>("/v1/requests/withdrawal-history/");
  return (rows ?? []).map(mapWithdrawal);
}

export async function submitWithdrawalRequest(
  memberId: string | null,
  submittedBy: string | null,
  payload: WithdrawalPayload,
): Promise<WithdrawalRequestRow> {
  await assertRequestOpen("withdrawal");
  const { data, error } = await supabase
    .from("requests")
    .insert({
      kind: "Withdrawal",
      status: "Pending",
      member_id: memberId,
      submitted_by: submittedBy,
      amount: payload.requestedAmount,
      payload: payload as any,
    })
    .select("*")
    .single();
  if (error) throw error;
  return mapWithdrawal(data);
}

export async function updateWithdrawalAmount(
  reqId: string,
  payload: WithdrawalPayload,
  newAmount: number,
): Promise<void> {
  const adminCharge = Math.round((100 + newAmount * 0.001) * 100) / 100;
  const next = {
    ...payload,
    requestedAmount: newAmount,
    approvedAmount: undefined,
    adminCharge,
  };
  const { error } = await supabase
    .from("requests")
    .update({ amount: newAmount, payload: next as any })
    .eq("id", reqId);
  if (error) throw error;
}

/**
 * Approve a withdrawal.
 *
 * The server posts Dr savings / Cr Cash Book / Cr Other Income for the charge, and
 * queues the payout row — the two jobs this function used to do in the browser, minus
 * the journal it never posted.
 */
export async function approveWithdrawalRequest(
  req: WithdrawalRequestRow,
  actorId: string,
  notes?: string,
): Promise<void> {
  await requestAction(req.id, "approve", reviewBody(notes));
}

export async function rejectWithdrawalRequest(
  reqId: string,
  actorId: string,
  reason: string,
): Promise<void> {
  await requestAction(reqId, "reject", { reason: reason || "Rejected by administrator." });
}

export async function pendingWithdrawalCount(): Promise<number> {
  const { count, error } = await supabase
    .from("requests")
    .select("id", { count: "exact", head: true })
    .eq("kind", "Withdrawal")
    .eq("status", "Pending");
  if (error) throw error;
  return count ?? 0;
}

// ─── Direct Deposits ───────────────────────────────────────────

export type DirectDepositPayload = {
  staffId: string;
  fullName: string;
  phone: string;
  location: string;
  depositDate: string;
  amount: number;
  purpose: string;
  depositTo: "monthly-savings" | "special-deposit";
  bankReference: string;
  bankName: string;
};

export type DirectDepositRow = {
  id: string;
  memberId: string | null;
  status: RequestStatus;
  createdAt: string;
  reviewedAt: string | null;
  reviewerNotes: string | null;
  payload: DirectDepositPayload;
};

function mapDirectDeposit(row: any): DirectDepositRow {
  return {
    id: row.id,
    memberId: row.member_id,
    status: row.status,
    createdAt: row.created_at,
    reviewedAt: row.reviewed_at,
    reviewerNotes: row.reviewer_notes,
    payload: (row.payload ?? {}) as DirectDepositPayload,
  };
}

export async function listDirectDepositRequests(): Promise<DirectDepositRow[]> {
  const { data, error } = await supabase
    .from("requests")
    .select("*")
    .eq("kind", "DirectDeposit")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map(mapDirectDeposit);
}

export async function submitDirectDepositRequest(
  memberId: string | null,
  submittedBy: string | null,
  payload: DirectDepositPayload,
): Promise<DirectDepositRow> {
  await assertRequestOpen("direct-deposit");
  const { data, error } = await supabase
    .from("requests")
    .insert({
      kind: "DirectDeposit",
      status: "Pending",
      member_id: memberId,
      submitted_by: submittedBy,
      amount: payload.amount,
      payload: payload as any,
    })
    .select("*")
    .single();
  if (error) throw error;
  return mapDirectDeposit(data);
}

/** Confirm a deposit: marks as Fulfilled (verified). */
/**
 * Confirm a deposit.
 *
 * The server posts Dr Cash Book / Cr monthly savings. The "pass the necessary journal
 * entry" note is gone because there is no longer a journal to pass by hand.
 */
export async function confirmDirectDepositRequest(
  reqId: string,
  actorId: string,
  remarks: string,
  approverId: string,
): Promise<void> {
  await requestAction(reqId, "confirm", { ...reviewBody(remarks), approver_id: approverId });
}

export async function rejectDirectDepositRequest(
  reqId: string,
  actorId: string,
  remarks: string,
): Promise<void> {
  await requestAction(reqId, "reject", { reason: remarks || "Deposit could not be verified." });
}

export async function pendingDirectDepositCount(): Promise<number> {
  const { count, error } = await supabase
    .from("requests")
    .select("id", { count: "exact", head: true })
    .eq("kind", "DirectDeposit")
    .eq("status", "Pending");
  if (error) throw error;
  return count ?? 0;
}

// ─── Savings Recovery ──────────────────────────────────────────

export type RecoverySettingsPayload = {
  monthlySavings: { tranche1: number; tranche2: number };
  monthlyTranches?: Array<{ label: string; day: number; amount: number }>;
  targetSavings: { enabled: boolean; amount?: number; tranche1?: number; tranche2?: number; targetDate?: string };
  loanObligations: Array<{ type: string; tranche1: number; tranche2: number }>;
  creditObligations: Array<{ type: string; tranche1: number; tranche2: number }>;
};

export type SavingsRecoveryPayload = {
  staffId: string;
  fullName: string;
  phone: string;
  targetTranche: "first" | "second";
  currentSettings: RecoverySettingsPayload;
  proposedSettings: RecoverySettingsPayload;
};

export type SavingsRecoveryRow = {
  id: string;
  memberId: string | null;
  status: RequestStatus;
  createdAt: string;
  reviewedAt: string | null;
  reviewerNotes: string | null;
  payload: SavingsRecoveryPayload;
};

function mapSavingsRecovery(row: any): SavingsRecoveryRow {
  return {
    id: row.id,
    memberId: row.member_id,
    status: row.status,
    createdAt: row.created_at,
    reviewedAt: row.reviewed_at,
    reviewerNotes: row.reviewer_notes,
    payload: (row.payload ?? {}) as SavingsRecoveryPayload,
  };
}

export async function listSavingsRecoveryRequests(): Promise<SavingsRecoveryRow[]> {
  const { data, error } = await supabase
    .from("requests")
    .select("*")
    .eq("kind", "SavingsRecovery")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map(mapSavingsRecovery);
}

export async function submitSavingsRecoveryRequest(
  memberId: string | null,
  submittedBy: string | null,
  payload: SavingsRecoveryPayload,
): Promise<SavingsRecoveryRow> {
  await assertRequestOpen("savings-recovery");
  const { data, error } = await supabase
    .from("requests")
    .insert({
      kind: "SavingsRecovery",
      status: "Pending",
      member_id: memberId,
      submitted_by: submittedBy,
      payload: payload as any,
    })
    .select("*")
    .single();
  if (error) throw error;
  return mapSavingsRecovery(data);
}

/**
 * Approve a savings-recovery (deduction-mandate change).
 *
 * The server replaces the member's deduction instructions and updates
 * `member.monthly_savings`, in one transaction. It posts no journal — a mandate change
 * moves no money — and it refuses a mandate that zeroes both tranches.
 */
export async function approveSavingsRecoveryRequest(
  req: SavingsRecoveryRow,
  actorId: string,
  remarks: string,
): Promise<void> {
  await requestAction(req.id, "approve", reviewBody(remarks));
}

export async function rejectSavingsRecoveryRequest(
  reqId: string,
  actorId: string,
  remarks: string,
): Promise<void> {
  await requestAction(reqId, "reject", { reason: remarks || "Rejected by administrator." });
}

export async function pendingSavingsRecoveryCount(): Promise<number> {
  const { count, error } = await supabase
    .from("requests")
    .select("id", { count: "exact", head: true })
    .eq("kind", "SavingsRecovery")
    .eq("status", "Pending");
  if (error) throw error;
  return count ?? 0;
}


// ─── Loans ─────────────────────────────────────────────────────

/** LoanType.code from settings. Dynamic: products are configuration, not an enum. */
export type LoanCategory = string;

export type LoanPayee = {
  accountName: string;
  bank: string;
  accountNumber: string;
  amount: number;
};

export type LoanGuarantorPayload = {
  staffId: string;
  memberId: string | null; // members.id (UUID) if matched
  fullName: string;
  phone: string;
  acceptanceStatus: "accepted" | "pending" | "declined" | "auto-approved";
  respondedAt?: string;
  autoApproved?: boolean;
  autoApprovedAt?: string;
  autoApprovedBy?: string;
};

export type LoanPayload = {
  category: LoanCategory;
  staffId: string;
  fullName: string;
  phone: string;
  location: string;
  description: string;
  amount: number;
  partPayAmount?: number;
  profitRate: number;
  totalAmount: number;
  durationMonths: number;
  monthlyRecovery: number;
  recoveryStartMonth?: string;
  trancheSelection: "both" | "tranche1" | "tranche2";
  firstTrancheAmount?: number;
  secondTrancheAmount?: number;
  salaryTranches?: { label: string; day: number; amount: number }[];
  guarantor: LoanGuarantorPayload;
  payees: LoanPayee[];
  remarks?: string;
};

export type LoanRequestRow = {
  id: string;
  memberId: string | null;
  status: RequestStatus;
  amount: number | null;
  createdAt: string;
  reviewedAt: string | null;
  reviewerNotes: string | null;
  payload: LoanPayload;
};

function mapLoan(row: any): LoanRequestRow {
  return {
    id: row.id,
    memberId: row.member_id,
    status: row.status,
    amount: row.amount,
    createdAt: row.created_at,
    reviewedAt: row.reviewed_at,
    reviewerNotes: row.reviewer_notes,
    payload: (row.payload ?? {}) as LoanPayload,
  };
}

const CATEGORY_SLUG_TO_ENUM: Record<string, LoanCategory> = {
  regular: "Regular",
  regular_loans: "Regular",
  special: "Special",
  special_loans: "Special",
  ram: "Ram",
  ram_loans: "Ram",
  admin: "Administrator",
  admin_loans: "Administrator",
  administrator: "Administrator",
};

export function loanCategoryFromSlug(slug: string | undefined): LoanCategory | null {
  if (!slug) return null;
  return CATEGORY_SLUG_TO_ENUM[slug.toLowerCase()] ?? null;
}

export async function listLoanRequests(category?: LoanCategory): Promise<LoanRequestRow[]> {
  let q = supabase
    .from("requests")
    .select("*")
    .eq("kind", "Loan")
    .order("created_at", { ascending: false });
  const { data, error } = await q;
  if (error) throw error;
  const rows = (data ?? []).map(mapLoan);
  return category ? rows.filter((r) => r.payload?.category === category) : rows;
}

export async function listLoanRequestsForMember(memberId: string): Promise<LoanRequestRow[]> {
  const { data, error } = await supabase
    .from("requests")
    .select("*")
    .eq("kind", "Loan")
    .eq("member_id", memberId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map(mapLoan);
}

/** Pending loan requests where the given member is named as guarantor. */
export async function listGuarantorRequestsForMember(memberId: string): Promise<LoanRequestRow[]> {
  // Fetch all pending loan requests and filter client-side by payload.guarantor.memberId.
  const { data, error } = await supabase
    .from("requests")
    .select("*")
    .eq("kind", "Loan")
    .eq("status", "Pending")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? [])
    .map(mapLoan)
    .filter((r) => r.payload?.guarantor?.memberId === memberId);
}

export async function submitLoanRequest(
  memberId: string | null,
  submittedBy: string | null,
  payload: LoanPayload,
): Promise<LoanRequestRow> {
  await assertRequestOpen("loan");
  const { data, error } = await supabase
    .from("requests")
    .insert({
      kind: "Loan",
      status: "Pending",
      member_id: memberId,
      submitted_by: submittedBy,
      amount: payload.amount,
      payload: payload as any,
    })
    .select("*")
    .single();
  if (error) throw error;
  return mapLoan(data);
}

export async function updateLoanRequestTerms(
  reqId: string,
  payload: LoanPayload,
  newAmount: number,
  newDuration: number,
  payees?: LoanPayee[],
  profitRate?: number,
  firstTrancheAmount?: number,
  secondTrancheAmount?: number,
  salaryTranches?: { label: string; day: number; amount: number }[],
): Promise<void> {
  const partPay = Number(payload.partPayAmount) || 0;
  const principal = newAmount - partPay;
  if (principal <= 0) {
    throw new Error("The requested amount must be greater than the savings part-payment.");
  }
  if (payees) {
    const payeeTotal = payees.reduce((sum, payee) => sum + (Number(payee.amount) || 0), 0);
    if (payeeTotal > principal) {
      throw new Error("Payee amounts cannot exceed the net loan disbursement.");
    }
  }
  const rate = profitRate ?? payload.profitRate;
  const totalAmount = Math.round(principal * (1 + rate) * 100) / 100;
  const monthlyRecovery = newDuration > 0 ? Math.round((totalAmount / newDuration) * 100) / 100 : payload.monthlyRecovery;
  const next: LoanPayload = {
    ...payload,
    amount: newAmount,
    durationMonths: newDuration,
    profitRate: rate,
    totalAmount,
    monthlyRecovery,
    ...(payees ? { payees } : {}),
    ...(firstTrancheAmount != null ? { firstTrancheAmount } : {}),
    ...(secondTrancheAmount != null ? { secondTrancheAmount } : {}),
    ...(salaryTranches ? { salaryTranches } : {}),
  };
  const { error } = await supabase
    .from("requests")
    .update({ amount: newAmount, payload: next as any })
    .eq("id", reqId);
  if (error) throw error;
}

/** Member-guarantor response to a pending loan request. */
export async function respondToGuarantorRequest(
  req: LoanRequestRow,
  response: "accepted" | "declined",
): Promise<void> {
  await requestAction(req.id, "guarantor-response", { response });
}

/**
 * Approve a loan.
 *
 * The server creates the Loan and its guarantor, posts
 * Dr member loan / Cr Payment Holding / Cr Profits on Loans through the shared approval
 * queue, and queues one payout row per payee. The browser version did all of that minus
 * the journal, so approvals never reached the ledger.
 */
export async function approveLoanRequest(
  req: LoanRequestRow,
  actorId: string,
  notes?: string,
  guarantorOverride = false,
): Promise<void> {
  if (!req.memberId) throw new Error("Loan request is not linked to a member.");
  await requestAction(req.id, "approve", {
    ...reviewBody(notes),
    guarantor_override: guarantorOverride,
  });
}

export async function rejectLoanRequest(
  reqId: string,
  actorId: string,
  reason: string,
): Promise<void> {
  await requestAction(reqId, "reject", { reason: reason || "Rejected by administrator." });
}
export async function pendingLoanCountsBySlug(): Promise<Record<string, number>> {
  const { data, error } = await supabase
    .from("requests")
    .select("payload")
    .eq("kind", "Loan")
    .eq("status", "Pending");
  if (error) throw error;
  // Keys must be the nav slugs, which are `regular`, `special`, `ram`, `administrator`.
  // "admin" here previously never matched the "Administrator Loans" item, so that badge
  // was permanently zero while the other three worked.
  const counts: Record<string, number> = {
    regular: 0, special: 0, ram: 0, administrator: 0,
  };
  for (const r of data ?? []) {
    const cat = ((r as any).payload?.category as LoanCategory | undefined);
    if (cat === "Regular") counts.regular++;
    else if (cat === "Special") counts.special++;
    else if (cat === "Ram") counts.ram++;
    else if (cat === "Administrator" || (cat as string) === "Admin") counts.administrator++;
  }
  // Navigation slugs are the configured type_slug values, which are the
  // ledger_type names (regular_loans, special_loans, ram_loans).
  counts.regular_loans = counts.regular;
  counts.special_loans = counts.special;
  counts.ram_loans = counts.ram;
  counts.admin_loans = counts.administrator;
  return counts;
}

// ─── Active loans listing ──────────────────────────────────────

export type ActiveLoanRow = {
  id: string;
  loanNo: string;
  memberId: string;
  /** LoanType.code from the settings (e.g. "Regular"). */
  categoryCode: string;
  /** LoanType.label from the settings (e.g. "Regular Loan"). */
  categoryLabel: string;
  /** Ledger type the account lives under (e.g. "regular_loans"). */
  ledgerType: string;
  principal: number;
  profit: number;
  totalRepayable: number;
  profitRate: number;
  tenorMonths: number;
  monthlyRepayment: number;
  balance: number;
  status: "Pending" | "Active" | "Settled" | "Cancelled";
  approvedAt: string | null;
  disbursedAt: string | null;
  createdAt: string;
};

function mapActiveLoan(row: any): ActiveLoanRow {
  return {
    id: row.id,
    loanNo: row.loan_no,
    memberId: row.member_id,
    categoryCode: row.category_code ?? "",
    categoryLabel: row.category_label ?? "",
    ledgerType: row.ledger_type ?? "",
    principal: Number(row.principal),
    profit: Number(row.profit ?? 0),
    totalRepayable: Number(row.total_repayable ?? 0),
    profitRate: Number(row.profit_rate),
    tenorMonths: row.tenor_months,
    monthlyRepayment: Number(row.monthly_repayment),
    balance: Number(row.balance),
    status: row.status,
    approvedAt: row.approved_at,
    disbursedAt: row.disbursed_at,
    createdAt: row.created_at,
  };
}

export async function listActiveLoansForMember(memberId: string): Promise<ActiveLoanRow[]> {
  const { data, error } = await supabase
    .from("loans")
    .select("*")
    .eq("member_id", memberId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map(mapActiveLoan);
}

// ─── Credit Sales ──────────────────────────────────────────────

export type CreditSalesItemPayload = {
  productId: string | null;
  productName: string;
  sku?: string;
  quantity: number;
  unitPrice: number;
  totalAmount: number;
};

export type CreditSalesPayload = {
  creditType: string;
  staffId: string;
  fullName: string;
  phone: string;
  location: string;
  requestedAmount: number;
  approvedAmount?: number;
  purpose: string;
  items?: CreditSalesItemPayload[];
  repaymentPeriod: number;
  repaymentTranches: {
    selection: "first" | "second" | "both" | "none";
    firstTrancheAmount?: number;
    secondTrancheAmount?: number;
  };
  paymentAccounts: { bankName: string; accountName: string; accountNumber: string }[];
  fulfilled?: boolean;
  fulfilledBy?: string;
  fulfilledAt?: string;
  pickupCode?: string;
  remarks?: string;
};

export type CreditSalesRow = {
  id: string;
  memberId: string | null;
  status: RequestStatus;
  amount: number | null;
  createdAt: string;
  reviewedAt: string | null;
  reviewerNotes: string | null;
  reference: string;
  payload: CreditSalesPayload;
};

function mapCreditSales(row: any): CreditSalesRow {
  const payload = { ...(row.payload ?? {}) } as CreditSalesPayload;
  // Older member submissions stored "default"; the staff queue is keyed by the
  // ledger type slug "credit-sales", so normalise both forms.
  if (!payload.creditType || payload.creditType === "default") {
    payload.creditType = "credit-sales";
  }
  return {
    id: row.id,
    memberId: row.member_id,
    status: row.status,
    amount: row.amount,
    createdAt: row.created_at,
    reviewedAt: row.reviewed_at,
    reviewerNotes: row.reviewer_notes,
    reference: row.reference ?? "",
    payload,
  };
}

export async function listCreditSalesRequests(creditType?: string): Promise<CreditSalesRow[]> {
  const { data, error } = await supabase
    .from("requests")
    .select("*")
    .eq("kind", "CreditSales")
    .order("created_at", { ascending: false });
  if (error) throw error;
  const rows = (data ?? []).map(mapCreditSales);
  return creditType ? rows.filter((r) => r.payload?.creditType === creditType) : rows;
}

export async function listCreditSalesRequestsForMember(memberId: string): Promise<CreditSalesRow[]> {
  const { data, error } = await supabase
    .from("requests")
    .select("*")
    .eq("kind", "CreditSales")
    .eq("member_id", memberId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map(mapCreditSales);
}

export async function submitCreditSalesRequest(
  memberId: string | null,
  submittedBy: string | null,
  payload: CreditSalesPayload,
): Promise<CreditSalesRow> {
  await assertRequestOpen("credit-sales");
  const { data, error } = await supabase
    .from("requests")
    .insert({
      kind: "CreditSales",
      status: "Pending",
      member_id: memberId,
      submitted_by: submittedBy,
      amount: payload.requestedAmount,
      payload: payload as any,
    })
    .select("*")
    .single();
  if (error) throw error;
  return mapCreditSales(data);
}

export async function updateCreditSalesTerms(
  reqId: string,
  payload: CreditSalesPayload,
  newAmount: number,
  newPeriod: number,
): Promise<void> {
  const origAmount = payload.requestedAmount || 1;
  const origPeriod = payload.repaymentPeriod || 1;
  const t = payload.repaymentTranches;
  const origMonthly = origPeriod > 0 ? origAmount / origPeriod : origAmount;
  const firstRatio = origMonthly > 0 ? (t?.firstTrancheAmount ?? 0) / origMonthly : 0;
  const secondRatio = origMonthly > 0 ? (t?.secondTrancheAmount ?? 0) / origMonthly : 0;
  const newMonthly = newPeriod > 0 ? newAmount / newPeriod : newAmount;
  const next: CreditSalesPayload = {
    ...payload,
    requestedAmount: newAmount,
    repaymentPeriod: newPeriod,
    repaymentTranches: {
      selection: t?.selection ?? "both",
      firstTrancheAmount: t?.selection === "second" ? undefined : Math.round(newMonthly * firstRatio * 100) / 100,
      secondTrancheAmount: t?.selection === "first" ? undefined : Math.round(newMonthly * secondRatio * 100) / 100,
    },
  };
  const { error } = await supabase
    .from("requests")
    .update({ amount: newAmount, payload: next as any })
    .eq("id", reqId);
  if (error) throw error;
}

/**
 * Approve a credit sale.
 *
 * The server records the approved amount and locks the item list. It deliberately posts
 * NO journal here: a credit sale is recognised at handover, when the goods leave and
 * stock is decremented. Posting at approval is what produced the legacy's ghost
 * inventory — inventory credited while the goods were still on the shelf.
 */
export async function approveCreditSalesRequest(
  req: CreditSalesRow,
  actorId: string,
  notes?: string,
): Promise<void> {
  if (!req.memberId) throw new Error("Purchase request is not linked to a member.");
  await requestAction(req.id, "approve", reviewBody(notes));
}
/**
 * Hand over a credit sale: stock leaves and the journal posts, atomically.
 *
 * The server decrements stock with a conditional UPDATE (so two concurrent handovers
 * cannot oversell), posts Dr member credit-sales / Cr Inventory / Cr Sales Profit, then
 * closes the request. Either everything happens or nothing does, so the manual stock
 * restore this function used to do on failure is gone.
 */
export async function fulfillCreditSalesRequest(
  req: CreditSalesRow,
  actorName: string,
): Promise<void> {
  await requestAction(req.id, "fulfil");
}
export async function reverseCreditSalesRequest(
  requestId: string,
  reason: string,
): Promise<void> {
  await requestAction(requestId, "reverse", { reason });
}

export async function rejectCreditSalesRequest(
  reqId: string,
  actorId: string,
  reason: string,
): Promise<void> {
  await requestAction(reqId, "reject", { reason: reason || "Rejected by administrator." });
}
export async function pendingCreditSalesCountsBySlug(): Promise<Record<string, number>> {
  const { data, error } = await supabase
    .from("requests")
    .select("payload")
    .eq("kind", "CreditSales")
    .eq("status", "Pending");
  if (error) throw error;
  const counts: Record<string, number> = {};
  for (const r of data ?? []) {
    const slug = ((r as any).payload?.creditType as string | undefined) || "credit-sales";
    counts[slug] = (counts[slug] ?? 0) + 1;
  }
  return counts;
}

// ─── Direct Purchases ──────────────────────────────────────────

export type DirectPurchaseItemPayload = {
  productId: string | null;
  productName: string;
  sku?: string;
  quantity: number;
  unitPrice: number;
  totalAmount: number;
};

export type DirectPurchasePayload = {
  approvalNumber?: string;
  requesterName: string;
  email: string;
  phone: string;
  items: DirectPurchaseItemPayload[];
  totalAmount: number;
  paymentConfirmed: boolean;
  paymentConfirmedBy?: string;
  paymentConfirmedAt?: string;
  fulfilled: boolean;
  fulfilledBy?: string;
  fulfilledAt?: string;
  reservationHours?: number;
  paymentDueAt?: string;
  expiredAt?: string;
  paymentEvidenceUrl?: string;
  paymentEvidenceAt?: string;
  paymentReference?: string;
  paymentPayerBank?: string;
  paymentPayerName?: string;
  paymentDate?: string;
  paymentDetailsSubmittedAt?: string;
  remarks?: string;
};

export type DirectPurchaseRow = {
  id: string;
  status: RequestStatus;
  amount: number | null;
  createdAt: string;
  reviewedAt: string | null;
  reviewerNotes: string | null;
  reference: string;
  payload: DirectPurchasePayload;
};

function mapDirectPurchase(row: any): DirectPurchaseRow {
  return {
    id: row.id,
    reference: row.reference,
    status: row.status,
    amount: row.amount,
    createdAt: row.created_at,
    reviewedAt: row.reviewed_at,
    reviewerNotes: row.reviewer_notes,
    payload: (row.payload ?? {}) as DirectPurchasePayload,
  };
}

export async function listDirectPurchaseRequests(): Promise<DirectPurchaseRow[]> {
  const { data, error } = await supabase
    .from("requests")
    .select("*")
    .eq("kind", "DirectPurchase")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map(mapDirectPurchase);
}

export async function submitDirectPurchaseRequest(
  payload: DirectPurchasePayload,
): Promise<DirectPurchaseRow> {
  await assertRequestOpen("direct-purchase");
  const row = await apiRequest<any>("/v1/shop/orders/", {
    method: "POST",
    body: payload,
  });
  return mapDirectPurchase(row);
}

export async function submitDirectPurchasePaymentDetails(
  code: string,
  details: { paymentReference: string; payerBank: string; payerName: string; paymentDate: string },
): Promise<DirectPurchaseRow> {
  const row = await apiRequest<any>(
    `/v1/shop/orders/${encodeURIComponent(code.trim())}/payment-evidence/`,
    { method: "POST", body: details },
  );
  return mapDirectPurchase(row);
}

/** Public tracking by approval number, order id, or reference. */
export async function findDirectPurchaseByApprovalNumber(
  approvalNumber: string,
): Promise<DirectPurchaseRow | null> {
  try {
    const row = await apiRequest<any>(
      `/v1/shop/orders/${encodeURIComponent(approvalNumber.trim())}/`,
    );
    return mapDirectPurchase(row);
  } catch (e: any) {
    if (e?.status === 404) return null;
    throw e;
  }
}

async function nextApprovalNumber(): Promise<string> {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const ymd = `${y}${m}${d}`;
  const start = new Date(y, now.getMonth(), now.getDate()).toISOString();
  const end = new Date(y, now.getMonth(), now.getDate() + 1).toISOString();
  const { data, error } = await supabase
    .from("requests")
    .select("payload")
    .eq("kind", "DirectPurchase")
    .gte("created_at", start)
    .lt("created_at", end);
  if (error) throw error;
  let max = 0;
  for (const r of data ?? []) {
    const num = (r as any).payload?.approvalNumber as string | undefined;
    if (num && num.startsWith(`APR-${ymd}-`)) {
      const n = parseInt(num.split("-").pop() || "0", 10);
      if (!isNaN(n) && n > max) max = n;
    }
  }
  return `APR-${ymd}-${String(max + 1).padStart(3, "0")}`;
}

export async function approveDirectPurchaseRequest(
  req: DirectPurchaseRow,
  actorId: string,
): Promise<string> {
  const result = await requestAction(req.id, "approve");
  return String(result?.approval_number ?? req.payload.approvalNumber ?? "");
}
export async function rejectDirectPurchaseRequest(
  req: DirectPurchaseRow,
  actorId: string,
  reason: string,
): Promise<void> {
  await requestAction(req.id, "reject", { reason: reason || "Rejected by administrator." });
}
/**
 * Confirm payment for a shop order.
 *
 * This is the cash sale's accounting event: the server posts
 * Dr Cash Book / Cr Inventory / Cr Sales Profit and releases stock in one transaction.
 * Handing the goods over afterwards posts nothing.
 */
export async function confirmDirectPurchasePayment(
  req: DirectPurchaseRow,
  actorId: string,
  actorName: string,
): Promise<void> {
  await requestAction(req.id, "confirm", { note: `Payment confirmed by ${actorName}.` });
}
/**
 * Hand the goods over. Logistics only — the sale was posted at payment confirmation, so
 * this posts nothing and touches no stock.
 */
export async function fulfillDirectPurchaseRequest(
  req: DirectPurchaseRow,
  actorId: string,
  actorName: string,
): Promise<void> {
  await requestAction(req.id, "fulfil", { note: `Items handed over by ${actorName}.` });
}
export async function pendingDirectPurchaseCount(): Promise<number> {
  const { count, error } = await supabase
    .from("requests")
    .select("id", { count: "exact", head: true })
    .eq("kind", "DirectPurchase")
    .eq("status", "Pending");
  if (error) throw error;
  return count ?? 0;
}


// ─── Payment Approval Requests ─────────────────────────────────

export type PaymentRequestKind = "vendor-expense" | "cash-advance" | "software";

export type PaymentComment = {
  id: string;
  userId: string;
  userName: string;
  date: string;
  text: string;
  action?: "approved" | "rejected" | "redirected" | "comment";
};

export type PaymentRequestPayload = {
  type: PaymentRequestKind;
  description: string;
  amount: number;
  paymentDate?: string;
  paymentMethod: string;
  reference?: string;
  bankName: string;
  accountName: string;
  accountNumber: string;
  // Vendor/Expense
  vendorId?: string;
  vendorName?: string;
  expenseAccountCode?: string;
  expenseAccountName?: string;
  // Cash advance
  payeeUserId?: string;
  payeeName?: string;
  // Workflow
  createdBy: string;        // auth user id
  createdByName: string;
  verifierId: string;       // auth user id assigned to verify
  verifierName: string;
  paymentTypeId?: string;
  comments?: PaymentComment[];
};

export type PaymentRequestRow = {
  id: string;
  reference?: string;
  status: RequestStatus;
  amount: number | null;
  createdAt: string;
  reviewedAt: string | null;
  reviewerNotes: string | null;
  payload: PaymentRequestPayload;
};

function mapPaymentRequest(row: any): PaymentRequestRow {
  return {
    id: row.id,
    reference: row.reference,
    status: row.status,
    amount: row.amount,
    createdAt: row.created_at,
    reviewedAt: row.reviewed_at,
    reviewerNotes: row.reviewer_notes,
    payload: (row.payload ?? {}) as PaymentRequestPayload,
  };
}

export async function listPaymentRequests(): Promise<PaymentRequestRow[]> {
  const { data, error } = await supabase
    .from("requests")
    .select("*")
    .eq("kind", "Payment")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map(mapPaymentRequest);
}

export async function submitPaymentRequest(
  submittedBy: string | null,
  payload: PaymentRequestPayload,
): Promise<PaymentRequestRow> {
  const { data, error } = await supabase
    .from("requests")
    .insert({
      kind: "Payment",
      status: "Pending",
      member_id: null,
      submitted_by: submittedBy,
      amount: payload.amount,
      payload: { ...payload, comments: payload.comments ?? [] } as any,
    })
    .select("*")
    .single();
  if (error) throw error;
  return mapPaymentRequest(data);
}

/**
 * Approve a payment request.
 *
 * The server validates that the expense account resolves, creates the Pending payout
 * row, and appends the approval comment to the payload. It posts no journal yet — the
 * payment clears when it is marked paid (see `payments.markPaymentsPaid`).
 */
export async function approvePaymentRequest(
  req: PaymentRequestRow,
  actorId: string,
  actorName: string,
  note?: string,
): Promise<void> {
  await requestAction(req.id, "approve", reviewBody(note));
}
export async function rejectPaymentRequest(
  req: PaymentRequestRow,
  actorId: string,
  actorName: string,
  reason: string,
): Promise<void> {
  await requestAction(req.id, "reject", { reason: reason || "Rejected by administrator." });
}
/**
 * Reassign the verifying administrator.
 *
 * No financial effect, so this stays a payload edit plus an audit comment. The
 * destination path is `/v1/requests/{id}/redirect/`.
 */
export async function redirectPaymentRequest(
  req: PaymentRequestRow,
  actorId: string,
  actorName: string,
  newVerifierId: string,
  newVerifierName: string,
  note?: string,
): Promise<void> {
  await apiRequest(`/v1/requests/${req.id}/redirect/`, {
    method: "POST",
    body: { verifier_id: newVerifierId, note: note || `Redirected to ${newVerifierName}.` },
  });
}
export async function pendingMembershipExitCount(verifierUserId: string): Promise<number> {
  if (!verifierUserId) return 0;
  const { data, error } = await supabase
    .from("requests")
    .select("payload")
    .eq("kind", "Payment")
    .eq("status", "Pending");
  if (error) throw error;
  return (data ?? []).filter((r: any) =>
    String(r.payload?.type ?? "").toLowerCase() === "membership-exit" &&
    String(r.payload?.verifierId ?? "") === String(verifierUserId)
  ).length;
}

export async function deletePaymentRequest(reqId: string): Promise<void> {
  const { error } = await supabase.from("requests").delete().eq("id", reqId);
  if (error) throw error;
}

/** Count of pending payment requests assigned to a given verifier. */
export async function pendingPaymentRequestCount(verifierUserId: string): Promise<number> {
  if (!verifierUserId) return 0;
  const { data, error } = await supabase
    .from("requests")
    .select("payload")
    .eq("kind", "Payment")
    .eq("status", "Pending");
  if (error) throw error;
  // Compare as text: the verifier is chosen from a Select (string) while `user.id` is a
  // number, so a strict === never matched and the payments badge was always zero.
  return (data ?? []).filter(
    (r: any) => String(r.payload?.verifierId ?? "") === String(verifierUserId),
  ).length;
}

// ─── Password Reset Requests ───────────────────────────────────

export type PasswordResetPayload = {
  staffId: string;
  fullName: string;
  phone: string;
  requestedAt: string;
  source?: string;
};

export type PasswordResetRequestRow = {
  id: string;
  memberId: string | null;
  status: RequestStatus;
  createdAt: string;
  reviewedAt: string | null;
  reviewerNotes: string | null;
  payload: PasswordResetPayload;
};

export async function listPasswordResetRequests(): Promise<PasswordResetRequestRow[]> {
  const { data, error } = await supabase
    .from("requests")
    .select("*")
    .eq("kind", "PasswordReset" as any)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((row: any) => ({
    id: row.id,
    memberId: row.member_id,
    status: row.status,
    createdAt: row.created_at,
    reviewedAt: row.reviewed_at,
    reviewerNotes: row.reviewer_notes,
    payload: (row.payload ?? {}) as PasswordResetPayload,
  }));
}

export async function pendingPasswordResetCount(): Promise<number> {
  const { count, error } = await supabase
    .from("requests")
    .select("id", { count: "exact", head: true })
    .eq("kind", "PasswordReset" as any)
    .eq("status", "Pending");
  if (error) throw error;
  return count ?? 0;
}

export async function ensurePasswordResetRequest(
  memberId: string,
  payload: PasswordResetPayload,
): Promise<string> {
  const { data: existing, error: findError } = await supabase
    .from("requests")
    .select("id")
    .eq("member_id", memberId)
    .eq("kind", "PasswordReset" as any)
    .eq("status", "Pending")
    .limit(1)
    .maybeSingle();
  if (findError) throw findError;
  if (existing?.id) return existing.id as string;

  const { data, error } = await supabase
    .from("requests")
    .insert({
      kind: "PasswordReset",
      status: "Pending",
      member_id: memberId,
      submitted_by: null,
      payload,
    } as any)
    .select("id")
    .single();
  if (error) throw error;
  return data.id as string;
}

export async function resetPasswordForRequest(reqId: string, newPassword: string): Promise<void> {
  await apiRequest(`/v1/requests/${reqId}/reset_password/`, {
    method: "POST",
    body: { new_password: newPassword },
  });
}

export async function rejectPasswordResetRequest(reqId: string, reason: string): Promise<void> {
  await requestAction(reqId, "reject", { reason: reason || "Reset request rejected." });
}