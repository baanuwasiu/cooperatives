// Type definition for a single loan transaction within a ledger entry
export type SalesTransaction = {
  date: string; // ISO date
  particular: string; // Description of the transaction (e.g., "Loan Disbursement", "Monthly Repayment")
  debit: number; // Amount debited from the loan account (e.g., repayment)
  credit: number; // Amount credited to the loan account (e.g., loan principal disbursement)
  balance: number; // Balance after this specific transaction (outstanding loan amount)
};

export type SalesLedgerEntry = {
  id: number;
  memberId: string;
  fullName: string;
  accountNumber: string;
  debits: number; // purchases
  credits: number; // recoveries
  balance: number;
  transactions: SalesTransaction[];
};

export const creditSalesLedger: SalesLedgerEntry[] = [
  {
    id: 1,
    memberId: "CMS005",
    fullName: "Blessing Uche",
    accountNumber: "3003001",
    debits: 18000,
    credits: 12000,
    balance: 6000,
    transactions: [
      { date: "2024-02-10", particular: "Commodity Purchase", debit: 15000, credit: 0, balance: 15000 },
      { date: "2024-03-12", particular: "Commodity Purchase", debit: 3000, credit: 0, balance: 18000 },
      { date: "2024-04-01", particular: "Recovery", debit: 0, credit: 12000, balance: 6000 },
    ],
  },
  {
    id: 2,
    memberId: "CMS006",
    fullName: "Sam Eze",
    accountNumber: "3003002",
    debits: 10000,
    credits: 5000,
    balance: 5000,
    transactions: [
      { date: "2024-03-01", particular: "Commodity Purchase", debit: 10000, credit: 0, balance: 10000 },
      { date: "2024-03-21", particular: "Recovery", debit: 0, credit: 5000, balance: 5000 },
    ],
  },
];
