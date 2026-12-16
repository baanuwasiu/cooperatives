import { supabase } from "@/shared/integrations/supabase/client";
import { apiRequest } from "@/shared/lib/api";
import type { PaymentRequestRow } from "./requests";

export type PaymentStatus = "Pending" | "Approved" | "Paid" | "Reversed" | "Rejected";
export type PaymentSourceType = "loan" | "withdrawal" | "bill-payment" | "membership-exit" | "software";

export type PaymentRow = {
  id: string;
  paymentNo: string;
  voucherNo: string;
  payeeType: string;
  memberId: string | null;
  memberStaffId: string | null;
  supplierId: string | null;
  payeeName: string;
  bankName: string;
  bankAccountNo: string;
  bankAccountName: string;
  amount: number;
  purpose: string;
  status: PaymentStatus;
  requestId: string | null;
  requestReference: string | null;
  journalEntryNo: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  paymentDate: string | null;
  paidAt: string | null;
  reversedBy: string | null;
  reversedAt: string | null;
  schoolFeesIncluded: boolean;
  createdAt: string;
  // Derived
  sourceType: PaymentSourceType;
  sourceId: string;
  description: string;
  batchRef: string;
};

function mapPayment(row: any): PaymentRow {
  const purpose: string = row.purpose ?? "";
  // Derive sourceType from payee_type (supplier => bill-payment, otherwise infer from purpose prefix)
  let sourceType: PaymentSourceType = "bill-payment";
  if (row.payee_type === "software") {
    sourceType = "software";
  } else if (row.payee_type === "member") {
    const lowerPurpose = purpose.toLowerCase();
    sourceType = lowerPurpose.includes("membership exit")
      ? "membership-exit"
      : lowerPurpose.startsWith("withdrawal")
        ? "withdrawal"
        : "loan";
  }
  // Batch ref from paid_at date (YYYYMMDD) — used for grouping reprints
  const batchRef = row.batch_ref
    || (row.paid_at
      ? `PAY-${new Date(row.paid_at).toISOString().slice(0, 10).replace(/-/g, "")}`
      : row.payment_no);
  return {
    id: row.id,
    paymentNo: row.payment_no,
    voucherNo: row.voucher_no ?? `PV-${row.payment_no}`,
    payeeType: row.payee_type,
    memberId: row.member_id,
    memberStaffId: row.member_staff_id ?? null,
    supplierId: row.supplier_id,
    payeeName: row.payee_name,
    bankName: row.bank_name ?? "",
    bankAccountNo: row.bank_account_no ?? "",
    bankAccountName: row.bank_account_name ?? "",
    amount: Number(row.amount),
    purpose,
    status: row.status,
    requestId: row.request_id,
    requestReference: row.request_reference ?? null,
    journalEntryNo: row.journal_entry_no ?? null,
    approvedBy: row.approved_by,
    approvedAt: row.approved_at,
    paymentDate: row.payment_date ?? null,
    paidAt: row.paid_at,
    reversedBy: row.reversed_by,
    reversedAt: row.reversed_at,
    schoolFeesIncluded: !!row.school_fees_included,
    createdAt: row.created_at,
    sourceType,
    sourceId: row.request_id ?? row.payment_no,
    description: purpose,
    batchRef,
  };
}

function newPaymentNo(prefix = "PAY") {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 5).toUpperCase();
  return `${prefix}-${ts}-${rand}`;
}

export async function listPendingPayments(): Promise<PaymentRow[]> {
  const { data, error } = await supabase
    .from("payments")
    .select("*")
    .eq("status", "Pending")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map(mapPayment);
}

export async function listPastPayments(): Promise<PaymentRow[]> {
  const { data, error } = await supabase
    .from("payments")
    .select("*")
    .in("status", ["Paid", "Reversed"])
    .order("paid_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map(mapPayment);
}

/**
 * Create a payments row from an approved payment request. Called inside the
 * approve flow so disbursements automatically appear in Pending Payments.
 */
export async function createPaymentFromRequest(
  req: PaymentRequestRow,
  approverId: string,
): Promise<PaymentRow> {
  const p = req.payload;
  const payeeType = p.type === "cash-advance"
    ? "staff"
    : p.type === "software" ? "software" : "supplier";
  const payeeName = p.type === "cash-advance"
    ? (p.payeeName ?? "")
    : p.type === "software"
      ? (p.vendorName ?? p.accountName ?? "")
      : (p.vendorName ?? p.accountName ?? "");

  const { data, error } = await supabase
    .from("payments")
    .insert({
      payment_no: newPaymentNo(),
      payee_type: payeeType,
      supplier_id: p.vendorId ?? null,
      payee_name: payeeName,
      bank_name: p.bankName ?? null,
      bank_account_no: p.accountNumber ?? null,
      bank_account_name: p.accountName ?? null,
      amount: p.amount,
      purpose: p.description,
      status: "Pending",
      request_id: req.id,
      approved_by: approverId || null,
      approved_at: new Date().toISOString(),
    })
    .select("*")
    .single();
  if (error) throw error;
  return mapPayment(data);
}

/**
 * Create a payments row for an approved loan request (per payee for split disbursement).
 */
export async function createPaymentsForLoan(
  req: import("./requests").LoanRequestRow,
  approverId: string,
): Promise<PaymentRow[]> {
  const p = req.payload;
  if (!p.payees || p.payees.length === 0) return [];
  const rows = p.payees.map((payee, idx) => ({
    payment_no: newPaymentNo("LN"),
    payee_type: "member",
    member_id: req.memberId,
    payee_name: payee.accountName || p.fullName,
    bank_name: payee.bank ?? null,
    bank_account_no: payee.accountNumber ?? null,
    bank_account_name: payee.accountName ?? null,
    amount: payee.amount,
    purpose: `Loan disbursement (${p.category}) — ${p.description || ""}${p.payees.length > 1 ? ` [split ${idx + 1}/${p.payees.length}]` : ""}`.trim(),
    status: "Pending" as const,
    request_id: req.id,
    approved_by: approverId || null,
    approved_at: new Date().toISOString(),
  }));
  const { data, error } = await supabase.from("payments").insert(rows).select("*");
  if (error) throw error;
  return (data ?? []).map(mapPayment);
}

/**
 * Create a payments row for an approved withdrawal request (net of admin charge).
 */
export async function createPaymentForWithdrawal(
  req: import("./requests").WithdrawalRequestRow,
  approverId: string,
): Promise<PaymentRow> {
  const p = req.payload;
  const gross = p.approvedAmount ?? p.requestedAmount;
  const net = Math.max(0, gross - (p.adminCharge ?? 0));
  const { data, error } = await supabase
    .from("payments")
    .insert({
      payment_no: newPaymentNo("WD"),
      payee_type: "member",
      member_id: req.memberId,
      payee_name: p.personalAccount?.accountName || p.fullName,
      bank_name: p.personalAccount?.bankName ?? null,
      bank_account_no: p.personalAccount?.accountNumber ?? null,
      bank_account_name: p.personalAccount?.accountName ?? null,
      amount: net,
      purpose: `Withdrawal — ${p.purpose || ""}`.trim(),
      status: "Pending",
      request_id: req.id,
      approved_by: approverId || null,
      approved_at: new Date().toISOString(),
    })
    .select("*")
    .single();
  if (error) throw error;
  return mapPayment(data);
}

export async function markPaymentsPaid(
  _ids: string[],
  _actorId?: string,
  schoolFeesIncluded = false,
): Promise<void> {
  if (_ids.length === 0) return;
  // The server posts the clearing journals, groups split payouts by request and
  // auto-approves those journals. A PATCH here was the "Method PATCH not allowed"
  // failure seen after Download & Process.
  await apiRequest("/v1/payments/mark_paid/", {
    method: "POST",
    body: { ids: _ids, school_fees_included: schoolFeesIncluded },
  });
}

/**
 * Reverse a paid payment through the server action. The server also reverses its
 * clearing journal when one is posted, so the cash and liability movement unwind.
 */
export async function reversePayment(
  id: string,
  _reverserId: string,
  reason: string,
  approverId?: string,
): Promise<void> {
  await apiRequest(`/v1/payments/${encodeURIComponent(id)}/reverse/`, {
    method: "POST",
    body: { reason, approver_id: approverId },
  });
}

export async function pendingPaymentCount(): Promise<number> {
  const { count, error } = await supabase
    .from("payments")
    .select("id", { count: "exact", head: true })
    .eq("status", "Pending");
  if (error) throw error;
  return count ?? 0;
}
