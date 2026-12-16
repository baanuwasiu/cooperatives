
export type TargetSavingsEntry = {
  id: number;
  memberId: string;
  fullName: string;
  accountNumber: string;
  debits: number;
  credits: number;
  balance: number;
  transactions: TargetSavingsTransaction[];
};

export type TargetSavingsTransaction = {
  date: string;
  particular: string;
  debit: number;
  credit: number;
  balance: number;
};

export const targetSavingsLedger: TargetSavingsEntry[] = [
  {
    id: 1,
    memberId: "CMS003",
    fullName: "Joy Musa",
    accountNumber: "2002001",
    debits: 0,
    credits: 15000,
    balance: 15000,
    transactions: [
      { date: "2024-03-15", particular: "Setup Target", debit: 0, credit: 10000, balance: 10000 },
      { date: "2024-04-11", particular: "Monthly Credit", debit: 0, credit: 5000, balance: 15000 },
    ],
  },
  {
    id: 2,
    memberId: "CMS004",
    fullName: "Emma Okafor",
    accountNumber: "2002002",
    debits: 3500,
    credits: 19000,
    balance: 15500,
    transactions: [
      { date: "2024-03-17", particular: "Setup Target", debit: 0, credit: 9000, balance: 9000 },
      { date: "2024-04-05", particular: "Monthly Credit", debit: 0, credit: 10000, balance: 19000 },
      { date: "2024-04-17", particular: "Withdrawal", debit: 3500, credit: 0, balance: 15500 },
    ],
  },
];
