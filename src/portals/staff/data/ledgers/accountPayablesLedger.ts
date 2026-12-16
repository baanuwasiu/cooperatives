// Type definition for a single loan transaction within a ledger entry
export type PayablesTransaction = {
  date: string; // ISO date
  particular: string; // Description of the transaction (e.g., "Loan Disbursement", "Monthly Repayment")
  debit: number; // Amount debited from the loan account (e.g., repayment)
  credit: number; // Amount credited to the loan account (e.g., loan principal disbursement)
  balance: number; // Balance after this specific transaction (outstanding loan amount)
};

export type PayablesLedgerEntry = {
  id: number;
  memberId: string;
  fullName: string;
  accountNumber: string;
  debits: number; // purchases
  credits: number; // recoveries
  balance: number;
  transactions: PayablesTransaction[];
};

export const accountPayablesLedger: PayablesLedgerEntry[] = [
  {
    id: 1,
    memberId: "V-1003",
    fullName: "Global Supplies Ltd.",
    accountNumber: "V-ACCT-01",
    debits: 10000,
    credits: 25000,
    balance: 15000,
    transactions: [
      { date: "2024-01-26", particular: "Supplies delivered", debit: 0, credit: 20000, balance: 20000 },
      { date: "2024-02-18", particular: "Supplies delivered", debit: 0, credit: 5000, balance: 25000 },
      { date: "2024-03-05", particular: "Payment made", debit: 10000, credit: 0, balance: 15000 },
    ],
  },
  {
    id: 2,
    memberId: "V-1010",
    fullName: "Prime Equipment Co.",
    accountNumber: "V-ACCT-02",
    debits: 15000,
    credits: 40000,
    balance: 25000,
    transactions: [
      { date: "2024-02-10", particular: "Services rendered", debit: 0, credit: 15000, balance: 15000 },
      { date: "2024-04-02", particular: "Supplies delivered", debit: 0, credit: 25000, balance: 40000 },
      { date: "2024-04-15", particular: "Payment made", debit: 15000, credit: 0, balance: 25000 },
    ],
  },
  {
    id: 3,
    memberId: "V-1015",
    fullName: "AgriFresh Distributors",
    accountNumber: "V-ACCT-03",
    debits: 8000,
    credits: 35000,
    balance: 27000,
    transactions: [
      { date: "2024-01-15", particular: "Fertilizer supply", debit: 0, credit: 18000, balance: 18000 },
      { date: "2024-03-10", particular: "Seed supply", debit: 0, credit: 17000, balance: 35000 },
      { date: "2024-04-20", particular: "Payment made", debit: 8000, credit: 0, balance: 27000 },
    ],
  },
  {
    id: 4,
    memberId: "V-1022",
    fullName: "Citywide Logistics Ltd.",
    accountNumber: "V-ACCT-04",
    debits: 20000,
    credits: 20000,
    balance: 0,
    transactions: [
      { date: "2024-02-01", particular: "Transport services", debit: 0, credit: 12000, balance: 12000 },
      { date: "2024-03-15", particular: "Warehouse rental", debit: 0, credit: 8000, balance: 20000 },
      { date: "2024-04-30", particular: "Full payment", debit: 20000, credit: 0, balance: 0 },
    ],
  },
  {
    id: 5,
    memberId: "V-1028",
    fullName: "TechPoint Solutions",
    accountNumber: "V-ACCT-05",
    debits: 5000,
    credits: 45000,
    balance: 40000,
    transactions: [
      { date: "2024-01-20", particular: "Software license", debit: 0, credit: 30000, balance: 30000 },
      { date: "2024-03-01", particular: "IT support contract", debit: 0, credit: 15000, balance: 45000 },
      { date: "2024-04-10", particular: "Partial payment", debit: 5000, credit: 0, balance: 40000 },
    ],
  },
  {
    id: 6,
    memberId: "V-1034",
    fullName: "Sunrise Stationery & Print",
    accountNumber: "V-ACCT-06",
    debits: 3500,
    credits: 9500,
    balance: 6000,
    transactions: [
      { date: "2024-02-14", particular: "Office supplies", debit: 0, credit: 4500, balance: 4500 },
      { date: "2024-03-22", particular: "Printing services", debit: 0, credit: 5000, balance: 9500 },
      { date: "2024-04-28", particular: "Payment made", debit: 3500, credit: 0, balance: 6000 },
    ],
  },
  {
    id: 7,
    memberId: "V-1040",
    fullName: "Guardian Security Services",
    accountNumber: "V-ACCT-07",
    debits: 12000,
    credits: 24000,
    balance: 12000,
    transactions: [
      { date: "2024-01-05", particular: "Q1 security contract", debit: 0, credit: 12000, balance: 12000 },
      { date: "2024-04-05", particular: "Q2 security contract", debit: 0, credit: 12000, balance: 24000 },
      { date: "2024-04-25", particular: "Q1 payment", debit: 12000, credit: 0, balance: 12000 },
    ],
  },
];
