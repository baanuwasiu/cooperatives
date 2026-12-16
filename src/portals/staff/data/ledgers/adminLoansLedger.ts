// Type definition for a single loan transaction within a ledger entry
export type AdminLoanTransaction = {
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
    transactions: AdminLoanTransaction[]; // List of individual loan transactions
};

export const adminLoansLedger: LoanLedgerEntry[] = [
    {
        id: 1,
        memberId: "CMS010", // Assuming this member ID belongs to an administrator
        fullName: "Admin User One",
        accountNumber: "LOAN-ADM-001",
        debits: 120000,
        credits: 500000,
        balance: 380000, // 500000 - 120000
        transactions: [
            { date: "2023-01-01", particular: "Loan Disbursement", debit: 0, credit: 500000, balance: 500000 },
            { date: "2023-02-01", particular: "Monthly Repayment", debit: 10000, credit: 0, balance: 490000 },
            { date: "2023-03-01", particular: "Monthly Repayment", debit: 10000, credit: 0, balance: 480000 },
            { date: "2023-04-01", particular: "Monthly Repayment", debit: 10000, credit: 0, balance: 470000 },
            { date: "2023-05-01", particular: "Monthly Repayment", debit: 10000, credit: 0, balance: 460000 },
            { date: "2023-06-01", particular: "Monthly Repayment", debit: 10000, credit: 0, balance: 450000 },
            { date: "2023-07-01", particular: "Monthly Repayment", debit: 10000, credit: 0, balance: 440000 },
            { date: "2023-08-01", particular: "Monthly Repayment", debit: 10000, credit: 0, balance: 430000 },
            { date: "2023-09-01", particular: "Monthly Repayment", debit: 10000, credit: 0, balance: 420000 },
            { date: "2023-10-01", particular: "Monthly Repayment", debit: 10000, credit: 0, balance: 410000 },
            { date: "2023-11-01", particular: "Monthly Repayment", debit: 10000, credit: 0, balance: 400000 },
            { date: "2023-12-01", particular: "Monthly Repayment", debit: 10000, credit: 0, balance: 390000 },
            { date: "2024-01-01", particular: "Monthly Repayment", debit: 10000, credit: 0, balance: 380000 },
        ],
    },
    {
        id: 2,
        memberId: "CMS010", // Same administrator, demonstrating multiple active loans
        fullName: "Admin User One",
        accountNumber: "LOAN-ADM-002",
        debits: 0,
        credits: 200000,
        balance: 200000,
        transactions: [
            { date: "2024-05-15", particular: "Loan Disbursement", debit: 0, credit: 200000, balance: 200000 },
        ],
    },
    {
        id: 3,
        memberId: "CMS011", // Another administrator
        fullName: "Admin User Two",
        accountNumber: "LOAN-ADM-003",
        debits: 300000,
        credits: 300000,
        balance: 0,
        transactions: [
            { date: "2022-03-01", particular: "Loan Disbursement", debit: 0, credit: 300000, balance: 300000 },
            // ... (many more repayments)
            { date: "2024-02-28", particular: "Final Repayment", debit: 10000, credit: 0, balance: 0 },
        ],
    },
];