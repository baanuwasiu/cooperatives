import { apiRequest } from "@/shared/lib/api";

export type DividendAllocationRow = {
  memberId: string;
  staffId: string;
  memberName: string;
  location: string;
  status: string;
  savingsCredits: string;
  savingsDebits: string;
  netSavings: string;
  loansTaken: string;
  purchasesTaken: string;
  contribution: string;
  sharePct: string;
  earnings: string;
  savingsAccountId: string | null;
  savingsAccountName: string | null;
};

export type DividendTotals = {
  totalSavings: string;
  totalLoans: string;
  totalPurchases: string;
  totalContribution: string;
  shareableProfit: string;
  totalEarnings: string;
};

export type DividendProfitAccount = {
  id: string;
  code: string;
  name: string;
  balance: string;
  periodProfit: string;
};

export type DividendAssessment = {
  periodStart: string;
  periodEnd: string;
  shareableProfit: string;
  suggestedProfit: string;
  rows: DividendAllocationRow[];
  totals: DividendTotals;
  profitAccounts: DividendProfitAccount[];
  proposedDividendAccount: { id: string; code: string; name: string };
};

export type DividendJournalRef = {
  id: string;
  reference: string;
  status: string;
};

export type DividendReversalLine = {
  accountId: string;
  code: string;
  name: string;
  debit: string;
  credit: string;
  particular: string;
  memberId: string | null;
};

export type DividendReversalJournal = {
  kind: "reserve" | "allocation";
  originalReference: string;
  originalDate: string;
  proposedDate: string;
  narration: string;
  lines: DividendReversalLine[];
};

export type DividendReversalPreview = {
  periodId: string;
  label: string;
  canReverse: boolean;
  reason: string | null;
  journals: DividendReversalJournal[];
};

export type DividendPeriod = {
  id: string;
  label: string;
  periodStart: string;
  periodEnd: string;
  shareableProfit: string;
  status: string;
  profitSources: { accountId: string; code: string; name: string; amount: string }[];
  totals: DividendTotals;
  rows?: DividendAllocationRow[];
  reserveJournal: DividendJournalRef | null;
  allocationJournal: DividendJournalRef | null;
  reserveReversalJournal?: DividendJournalRef | null;
  allocationReversalJournal?: DividendJournalRef | null;
  createdAt: string;
};

export async function previewDividend(params: {
  start: string;
  end: string;
  profit: string;
}): Promise<DividendAssessment> {
  const query = new URLSearchParams({
    start: params.start,
    end: params.end,
    profit: params.profit,
  });
  return apiRequest<DividendAssessment>(`/v1/dividends/preview/?${query.toString()}`);
}

export async function reserveDividend(input: {
  label: string;
  periodStart: string;
  periodEnd: string;
  shareableProfit: string;
  profitSources: { accountId: string; amount: string }[];
  approverId: string;
}): Promise<DividendPeriod> {
  return apiRequest<DividendPeriod>("/v1/dividends/reserve/", {
    method: "POST",
    body: input,
  });
}

export async function listDividendPeriods(): Promise<DividendPeriod[]> {
  return apiRequest<DividendPeriod[]>("/v1/dividends/");
}

export async function getDividendPeriod(id: string): Promise<DividendPeriod> {
  return apiRequest<DividendPeriod>(`/v1/dividends/${id}/`);
}

export async function allocateDividend(id: string, approverId: string): Promise<DividendPeriod> {
  return apiRequest<DividendPeriod>(`/v1/dividends/${id}/allocate/`, {
    method: "POST",
    body: { approverId },
  });
}


export async function previewDividendReversal(id: string): Promise<DividendReversalPreview> {
  return apiRequest<DividendReversalPreview>(`/v1/dividends/${id}/reversal-preview/`);
}

export async function reverseDividend(id: string, approverId: string): Promise<DividendPeriod> {
  return apiRequest<DividendPeriod>(`/v1/dividends/${id}/reverse/`, {
    method: "POST",
    body: { approverId },
  });
}
