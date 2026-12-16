// One loan's statement.
//
// A member can hold several loans of the same type, and those loans share one
// member loan account. The backend links each loan-account line to a specific
// loan, so this service asks for `?loan_id=` rather than the whole account.
//
// THREE CASES
//   posted lines exist          -> a normal statement
//   linked lines, none posted   -> the loan journal is awaiting approval
//   no linked lines at all      -> one brought-forward row for the opening/current
//                                  balance; imported loans are normal statements
//
// The last case is important: a balance that came from an opening journal must
// not disappear from the member's screen just because no loan-level detail exists.

import { apiRequest } from "@/shared/lib/api";
import type { StatementRow } from "@/shared/services/memberStatement";
import type { StatementLine } from "@/shared/services/postedTotals";

export type LoanDetail = {
  id: string;
  loan_no: string;
  category_code: string;
  category_label: string;
  ledger_type: string;
  principal: string;
  profit_rate: string;
  profit: string;
  total_repayable: string;
  tenor_months: number;
  monthly_repayment: string;
  balance: string;
  status: string;
  approved_at: string | null;
  created_at: string;
};

type LoanStatementResponse = {
  lines: StatementLine[];
  line_count: number;
  loan_id?: string;
  linked_line_count?: number;
  pending_line_count?: number;
};

export type LoanStatement = {
  loan: LoanDetail;
  rows: StatementRow[];
  postedCount: number;
  linkedCount: number;
  pendingCount: number;
  /** No line has ever been linked to this loan, but it carries a balance. */
  legacy: boolean;
  broughtForward: number | null;
};

function toRow(line: StatementLine): StatementRow {
  return {
    id: line.id,
    date: line.entry_date ?? "",
    description: line.particular || line.narration || line.entry_no,
    reference: line.entry_no,
    createdAt: line.created_at ?? line.entry_date ?? "",
    // Member loan accounts are debit-normal: a debit increases what is owed,
    // a credit (repayment) reduces it.
    amount: Number(line.debit) - Number(line.credit),
  };
}

export async function fetchLoanDetail(loanId: string): Promise<LoanDetail> {
  return apiRequest<LoanDetail>(`/v1/loans/${encodeURIComponent(loanId)}/`);
}

export async function fetchLoanStatement(loanId: string): Promise<LoanStatement> {
  const [loan, statement] = await Promise.all([
    fetchLoanDetail(loanId),
    apiRequest<LoanStatementResponse>(
      `/v1/journal-lines/statement/?loan_id=${encodeURIComponent(loanId)}`,
    ),
  ]);

  const rows = statement.lines
    .map(toRow)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const postedCount = statement.lines.length;
  const linkedCount = statement.linked_line_count ?? postedCount;
  const pendingCount =
    statement.pending_line_count ?? Math.max(0, linkedCount - postedCount);
  const balance = Number(loan.balance) || 0;

  const legacy = linkedCount === 0 && balance !== 0;
  if (legacy) {
    rows.push({
      id: `opening-balance-${loan.id}`,
      date: loan.approved_at ?? loan.created_at ?? "",
      description: "Opening balance",
      reference: loan.loan_no,
      createdAt: loan.approved_at ?? loan.created_at ?? "",
      amount: balance,
    });
  }

  return {
    loan,
    rows,
    postedCount,
    linkedCount,
    pendingCount,
    legacy,
    broughtForward: legacy ? balance : null,
  };
}
