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

export const ramLoansLedger: LoanLedgerEntry[] = [
    {
        id: 1,
        memberId: "CMS008",
        fullName: "Aisha Mohammed",
        accountNumber: "LOAN-RAM-001",
        debits: 40000,
        credits: 80000,
        balance: 40000, // 80000 - 40000
        transactions: [
            { date: "2023-09-01", particular: "Loan Disbursement", debit: 0, credit: 80000, balance: 80000 },
            { date: "2023-10-01", particular: "Monthly Repayment", debit: 10000, credit: 0, balance: 70000 },
            { date: "2023-11-01", particular: "Monthly Repayment", debit: 10000, credit: 0, balance: 60000 },
            { date: "2023-12-01", particular: "Monthly Repayment", debit: 10000, credit: 0, balance: 50000 },
            { date: "2024-01-01", particular: "Monthly Repayment", debit: 10000, credit: 0, balance: 40000 },
        ],
    },
    {
        id: 2,
        memberId: "CMS009",
        fullName: "Kunle Bello",
        accountNumber: "LOAN-RAM-002",
        debits: 70000,
        credits: 70000,
        balance: 0, // 70000 - 70000
        transactions: [
            { date: "2023-07-01", particular: "Loan Disbursement", debit: 0, credit: 70000, balance: 70000 },
            { date: "2023-08-01", particular: "Monthly Repayment", debit: 7000, credit: 0, balance: 63000 },
            { date: "2023-09-01", particular: "Monthly Repayment", debit: 7000, credit: 0, balance: 56000 },
            { date: "2023-10-01", particular: "Monthly Repayment", debit: 7000, credit: 0, balance: 49000 },
            { date: "2023-11-01", particular: "Monthly Repayment", debit: 7000, credit: 0, balance: 42000 },
            { date: "2023-12-01", particular: "Monthly Repayment", debit: 7000, credit: 0, balance: 35000 },
            { date: "2024-01-01", particular: "Monthly Repayment", debit: 7000, credit: 0, balance: 28000 },
            { date: "2024-02-01", particular: "Monthly Repayment", debit: 7000, credit: 0, balance: 21000 },
            { date: "2024-03-01", particular: "Monthly Repayment", debit: 7000, credit: 0, balance: 14000 },
            { date: "2024-04-01", particular: "Monthly Repayment", debit: 7000, credit: 0, balance: 7000 },
            { date: "2024-05-01", particular: "Final Repayment", debit: 7000, credit: 0, balance: 0 },
        ],
    },
];