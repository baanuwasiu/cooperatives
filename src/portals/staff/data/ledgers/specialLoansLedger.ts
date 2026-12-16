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

export const specialLoansLedger: LoanLedgerEntry[] = [
    {
        id: 1,
        memberId: "CMS006",
        fullName: "Chinedu Okafor",
        accountNumber: "LOAN-SPL-001",
        debits: 90000,
        credits: 250000,
        balance: 160000, // 250000 - 90000
        transactions: [
            { date: "2023-05-10", particular: "Loan Disbursement", debit: 0, credit: 250000, balance: 250000 },
            { date: "2023-06-10", particular: "Monthly Repayment", debit: 10000, credit: 0, balance: 240000 },
            { date: "2023-07-10", particular: "Monthly Repayment", debit: 10000, credit: 0, balance: 230000 },
            { date: "2023-08-10", particular: "Monthly Repayment", debit: 10000, credit: 0, balance: 220000 },
            { date: "2023-09-10", particular: "Monthly Repayment", debit: 10000, credit: 0, balance: 210000 },
            { date: "2023-10-10", particular: "Monthly Repayment", debit: 10000, credit: 0, balance: 200000 },
            { date: "2023-11-10", particular: "Monthly Repayment", debit: 10000, credit: 0, balance: 190000 },
            { date: "2023-12-10", particular: "Monthly Repayment", debit: 10000, credit: 0, balance: 180000 },
            { date: "2024-01-10", particular: "Monthly Repayment", debit: 10000, credit: 0, balance: 170000 },
            { date: "2024-02-10", particular: "Monthly Repayment", debit: 10000, credit: 0, balance: 160000 },
        ],
    },
    {
        id: 2,
        memberId: "CMS007",
        fullName: "Blessing Sunday",
        accountNumber: "LOAN-SPL-002",
        debits: 0,
        credits: 150000,
        balance: 150000,
        transactions: [
            { date: "2024-06-01", particular: "Loan Disbursement", debit: 0, credit: 150000, balance: 150000 },
        ],
    },
];