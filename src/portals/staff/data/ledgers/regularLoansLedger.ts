// Type definition for a single loan transaction within a ledger entry
export type LoanTransaction = {
  date: string; // ISO date
  particular: string; // Description of the transaction (e.g., "Loan Disbursement", "Monthly Repayment")
  debit: number; // Amount debited from the loan account (e.g., repayment)
  credit: number; // Amount credited to the loan account (e.g., loan principal disbursement)
  balance: number; // Balance after this specific transaction (outstanding loan amount)
};

// Type definition for a single member's loan ledger entry
export type LoanLedgerEntry = {
  id: number;
  memberId: string;
  fullName: string;
  accountNumber: string; // Represents the specific Loan ID for this member
  debits: number;   // Total sum of all 'debit' entries (repayments)
  credits: number;  // Total sum of all 'credit' entries (loan disbursements)
  balance: number;  // Current outstanding loan balance (total credits - total debits)
  transactions: LoanTransaction[]; // List of individual loan transactions
};

export const regularLoansLedger: LoanLedgerEntry[] = [
  {
    id: 1,
    memberId: "CMS003",
    fullName: "Grace Ezenwa",
    accountNumber: "LOAN-REG-001",
    debits: 40000,
    credits: 100000,
    balance: 60000, // 100000 - 40000
    transactions: [
      { date: "2023-08-01", particular: "Loan Disbursement", debit: 0, credit: 100000, balance: 100000 },
      { date: "2023-09-01", particular: "Monthly Repayment", debit: 10000, credit: 0, balance: 90000 },
      { date: "2023-10-01", particular: "Monthly Repayment", debit: 10000, credit: 0, balance: 80000 },
      { date: "2023-11-01", particular: "Monthly Repayment", debit: 10000, credit: 0, balance: 70000 },
      { date: "2023-12-01", particular: "Monthly Repayment", debit: 10000, credit: 0, balance: 60000 },
    ],
  },
  {
    id: 2,
    memberId: "CMS004",
    fullName: "David Adebayo",
    accountNumber: "LOAN-REG-002",
    debits: 50000,
    credits: 50000,
    balance: 0, // 50000 - 50000
    transactions: [
      { date: "2023-01-15", particular: "Loan Disbursement", debit: 0, credit: 50000, balance: 50000 },
      { date: "2023-02-15", particular: "Monthly Repayment", debit: 10000, credit: 0, balance: 40000 },
      { date: "2023-03-15", particular: "Monthly Repayment", debit: 10000, credit: 0, balance: 30000 },
      { date: "2023-04-15", particular: "Monthly Repayment", debit: 10000, credit: 0, balance: 20000 },
      { date: "2023-05-15", particular: "Monthly Repayment", debit: 10000, credit: 0, balance: 10000 },
      { date: "2023-06-15", particular: "Final Repayment", debit: 10000, credit: 0, balance: 0 },
    ],
  },
];