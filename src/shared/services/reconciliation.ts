import { apiDownload, apiRequest, apiUpload } from "@/shared/lib/api";

export type ReconciliationStatus = "InProgress" | "Reconciled";

export type ReconciliationSummary = {
  bankOpening: string;
  bankClosing: string;
  cashbookOpening: string;
  cashbookClosing: string;
  statementDifference: string;
  outstandingReceipts: string;
  outstandingPayments: string;
  bankOnlyReceipts: string;
  bankOnlyPayments: string;
  reconciledCashbookBalance: string;
  difference: string;
  bankLineCount: number;
  cashbookLineCount: number;
  unmatchedBankCount: number;
  unmatchedCashbookCount: number;
  matchedGroupCount: number;
  readyToComplete: boolean;
};

export type BankStatementLine = {
  id: string;
  lineNo: number;
  date: string;
  description: string;
  reference: string;
  moneyIn: string;
  moneyOut: string;
  net: string;
  balance: string | null;
  status: "Matched" | "Unmatched" | "JournalPending" | "JournalRejected" | "JournalDraft" | "JournalPosted";
  matchId: string | null;
  journal: { id: string; reference: string; status: string } | null;
};

export type CashbookMatchLine = {
  id: string;
  date: string;
  entryId: string;
  entryNo: string;
  entrySource: string | null;
  narration: string;
  particular: string;
  debit: string;
  credit: string;
  net: string;
  memberStaffId: string | null;
  memberName: string | null;
  matched: boolean;
  matchId: string | null;
};

export type ReconciliationMatch = {
  id: string;
  kind: "Auto" | "Manual" | "BankJournal";
  total: string;
  createdBy: string | null;
  createdAt: string | null;
  bankLineIds: string[];
  cashbookLineIds: string[];
};

export type ReconciliationSuggestion = {
  bankLineId: string;
  cashbookLineId: string;
  amount: string;
  daysDifference: number;
  reason: string;
};

export type ReconciliationMeta = {
  id: string;
  accountId: string;
  accountCode: string;
  accountName: string;
  bankName: string;
  accountNumber: string;
  periodStart: string;
  periodEnd: string;
  openingBalance: string;
  closingBalance: string;
  statementFilename: string;
  status: ReconciliationStatus;
  completedBy: string | null;
  completedAt: string | null;
  reopenedAt: string | null;
  reopenReason: string;
  createdBy: string | null;
  createdAt: string | null;
};

export type ReconciliationDetail = {
  reconciliation: ReconciliationMeta;
  summary: ReconciliationSummary;
  bankLines: BankStatementLine[];
  cashbookLines: CashbookMatchLine[];
  matches: ReconciliationMatch[];
  suggestions: ReconciliationSuggestion[];
};

export type ReconciliationListItem = ReconciliationMeta & { summary: ReconciliationSummary };

export async function listReconciliations(): Promise<ReconciliationListItem[]> {
  return apiRequest<ReconciliationListItem[]>("/v1/reconciliations/");
}

export async function getReconciliation(id: string): Promise<ReconciliationDetail> {
  return apiRequest<ReconciliationDetail>(`/v1/reconciliations/${id}/`);
}

export async function importBankStatement(
  input: {
    bankName: string;
    accountNumber: string;
    periodStart: string;
    periodEnd: string;
    openingBalance: string;
    closingBalance: string;
  },
  file: File,
): Promise<ReconciliationDetail> {
  const form = new FormData();
  form.append("file", file);
  form.append("bankName", input.bankName);
  form.append("accountNumber", input.accountNumber);
  form.append("periodStart", input.periodStart);
  form.append("periodEnd", input.periodEnd);
  form.append("openingBalance", input.openingBalance);
  form.append("closingBalance", input.closingBalance);
  return apiUpload<ReconciliationDetail>("/v1/reconciliations/import/", form);
}

export async function autoMatchReconciliation(id: string): Promise<ReconciliationDetail> {
  return apiRequest<ReconciliationDetail>(`/v1/reconciliations/${id}/auto-match/`, { method: "POST" });
}

export async function matchReconciliation(
  id: string,
  bankLineIds: string[],
  cashbookLineIds: string[],
): Promise<ReconciliationDetail> {
  return apiRequest<ReconciliationDetail>(`/v1/reconciliations/${id}/match/`, {
    method: "POST",
    body: { bankLineIds, cashbookLineIds },
  });
}

export async function undoReconciliationMatch(id: string, matchId: string): Promise<ReconciliationDetail> {
  return apiRequest<ReconciliationDetail>(`/v1/reconciliations/${id}/matches/${matchId}/undo/`, {
    method: "POST",
  });
}

export async function createBankJournal(
  id: string,
  bankLineId: string,
  input: { contraAccountId: string; approverId: string; narration?: string },
): Promise<ReconciliationDetail> {
  return apiRequest<ReconciliationDetail>(`/v1/reconciliations/${id}/bank-lines/${bankLineId}/journal/`, {
    method: "POST",
    body: input,
  });
}

export async function completeReconciliation(id: string): Promise<ReconciliationDetail> {
  return apiRequest<ReconciliationDetail>(`/v1/reconciliations/${id}/complete/`, { method: "POST" });
}

export async function reopenReconciliation(id: string, reason: string): Promise<ReconciliationDetail> {
  return apiRequest<ReconciliationDetail>(`/v1/reconciliations/${id}/reopen/`, {
    method: "POST",
    body: { reason },
  });
}

export async function discardReconciliation(id: string): Promise<void> {
  await apiRequest(`/v1/reconciliations/${id}/`, { method: "DELETE" });
}

export async function downloadReconciliationReport(id: string): Promise<Blob> {
  return apiDownload(`/v1/reconciliations/${id}/report/`);
}

export async function downloadBankStatementTemplate(): Promise<Blob> {
  return apiDownload("/v1/reconciliations/template/");
}
