
export type MonthlySavingsEntry = {
  id: number;
  memberId: string;
  fullName: string;
  accountNumber: string;
  debits: number;
  credits: number;
  balance: number;
  transactions: MonthlySavingsTransaction[];
};

export type MonthlySavingsTransaction = {
  date: string; // ISO date
  particular: string;
  debit: number;
  credit: number;
  balance: number;
};

export const monthlySavingsLedger: MonthlySavingsEntry[] = [
  {
    id: 1,
    memberId: "CMS001",
    fullName: "Mary Obi",
    accountNumber: "1001001",
    debits: 3000,
    credits: 40000,
    balance: 37000,
    transactions: [
      { date: "2024-03-10", particular: "Opening Balance", debit: 0, credit: 30000, balance: 30000 },
      { date: "2024-04-11", particular: "Monthly Credit", debit: 0, credit: 10000, balance: 40000 },
      { date: "2024-04-15", particular: "Withdrawal", debit: 3000, credit: 0, balance: 37000 },
    ],
  },
  {
    id: 2,
    memberId: "CMS002",
    fullName: "John Okoye",
    accountNumber: "1001002",
    debits: 5000,
    credits: 32000,
    balance: 27000,
    transactions: [
      { date: "2024-02-05", particular: "Opening Balance", debit: 0, credit: 20000, balance: 20000 },
      { date: "2024-03-10", particular: "Monthly Credit", debit: 0, credit: 12000, balance: 32000 },
      { date: "2024-03-28", particular: "Withdrawal", debit: 5000, credit: 0, balance: 27000 },
    ],
  },
];
