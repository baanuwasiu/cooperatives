export type CreditSaleRequestStatus = "pending" | "approved" | "rejected";
export type RepaymentTrancheSelection = "first" | "second" | "both";

export type PaymentAccount = {
  bankName: string;
  accountName: string;
  accountNumber: string;
};

export type RepaymentTrancheSetting = {
  selection: RepaymentTrancheSelection;
  firstTrancheAmount?: number;
  secondTrancheAmount?: number;
};

export type CreditSaleRequest = {
  id: string;
  memberId: string;
  fullName: string;
  location: string;
  phone: string;
  creditType: string;
  requestedAmount: number;
  approvedAmount?: number;
  purpose: string; // items purchased
  requestDate: string;
  status: CreditSaleRequestStatus;
  repaymentPeriod: number; // months
  repaymentTranches: RepaymentTrancheSetting;
  paymentAccounts: PaymentAccount[];
  remarks?: string;
};

export type CreditMemberBalances = {
  monthlySavings: number;
  targetSavings: number;
  creditSales: number;
};

export const creditMemberBalancesMap: Record<string, CreditMemberBalances> = {
  "CMS005": { monthlySavings: 120000, targetSavings: 80000, creditSales: 6000 },
  "CMS006": { monthlySavings: 95000, targetSavings: 55000, creditSales: 5000 },
  "MEM-1001": { monthlySavings: 245000, targetSavings: 180000, creditSales: 0 },
  "MEM-1045": { monthlySavings: 320000, targetSavings: 150000, creditSales: 12000 },
  "MEM-1078": { monthlySavings: 180000, targetSavings: 90000, creditSales: 0 },
  "MEM-1022": { monthlySavings: 520000, targetSavings: 300000, creditSales: 0 },
  "MEM-1033": { monthlySavings: 280000, targetSavings: 175000, creditSales: 0 },
  "MEM-1060": { monthlySavings: 55000, targetSavings: 30000, creditSales: 0 },
};

export const initialCreditSalesRequests: CreditSaleRequest[] = [
  {
    id: "CS-001",
    memberId: "CMS005",
    fullName: "Blessing Uche",
    location: "Abuja, FCT",
    phone: "08091234567",
    creditType: "default",
    requestedAmount: 45000,
    purpose: "2 bags of rice, 1 carton of groundnut oil",
    requestDate: "2026-03-04",
    status: "pending",
    repaymentPeriod: 3,
    repaymentTranches: { selection: "both", firstTrancheAmount: 7500, secondTrancheAmount: 7500 },
    paymentAccounts: [
      { bankName: "First Bank", accountName: "Uche Groceries", accountNumber: "2034567890" },
    ],
  },
  {
    id: "CS-002",
    memberId: "CMS006",
    fullName: "Sam Eze",
    location: "Lagos, Lagos",
    phone: "08023456789",
    creditType: "default",
    requestedAmount: 72000,
    purpose: "1 generator set, 2 gallons of engine oil",
    requestDate: "2026-03-05",
    status: "pending",
    repaymentPeriod: 6,
    repaymentTranches: { selection: "first", firstTrancheAmount: 12000 },
    paymentAccounts: [
      { bankName: "GTBank", accountName: "Eze Trading Co", accountNumber: "0145678901" },
    ],
  },
  {
    id: "CS-003",
    memberId: "MEM-1001",
    fullName: "Adebayo Ogundimu",
    location: "Abuja, FCT",
    phone: "08034567890",
    creditType: "default",
    requestedAmount: 28000,
    purpose: "5 bags of cement",
    requestDate: "2026-03-06",
    status: "pending",
    repaymentPeriod: 2,
    repaymentTranches: { selection: "both", firstTrancheAmount: 7000, secondTrancheAmount: 7000 },
    paymentAccounts: [
      { bankName: "First Bank", accountName: "Ogundimu Stores Ltd", accountNumber: "2012345678" },
    ],
  },
  {
    id: "CS-004",
    memberId: "MEM-1045",
    fullName: "Chinwe Okafor",
    location: "Lagos, Lagos",
    phone: "08098765432",
    creditType: "default",
    requestedAmount: 95000,
    purpose: "1 deep freezer, assorted provisions",
    requestDate: "2026-03-07",
    status: "pending",
    repaymentPeriod: 6,
    repaymentTranches: { selection: "second", secondTrancheAmount: 15833.33 },
    paymentAccounts: [
      { bankName: "Zenith Bank", accountName: "Okafor Edu Services", accountNumber: "1023456789" },
    ],
  },
  {
    id: "CS-005",
    memberId: "MEM-1078",
    fullName: "Ibrahim Musa",
    location: "Kaduna, Kaduna",
    phone: "07033456789",
    creditType: "default",
    requestedAmount: 35000,
    purpose: "Assorted building materials",
    requestDate: "2026-03-03",
    status: "pending",
    repaymentPeriod: 4,
    repaymentTranches: { selection: "both", firstTrancheAmount: 4375, secondTrancheAmount: 4375 },
    paymentAccounts: [
      { bankName: "UBA", accountName: "Musa Pharma", accountNumber: "3045678901" },
    ],
  },
  {
    id: "CS-006",
    memberId: "MEM-1022",
    fullName: "Ngozi Uche",
    location: "Port Harcourt, Rivers",
    phone: "08023456789",
    creditType: "default",
    requestedAmount: 150000,
    approvedAmount: 150000,
    purpose: "Office furniture set, 2 desktop computers",
    requestDate: "2026-02-20",
    status: "approved",
    repaymentPeriod: 10,
    repaymentTranches: { selection: "both", firstTrancheAmount: 7500, secondTrancheAmount: 7500 },
    paymentAccounts: [
      { bankName: "GTBank", accountName: "Uche Global Ltd", accountNumber: "0190123456" },
    ],
  },
  {
    id: "CS-007",
    memberId: "MEM-1060",
    fullName: "Hassan Abdullahi",
    location: "Kano, Kano",
    phone: "08167890123",
    creditType: "default",
    requestedAmount: 200000,
    purpose: "Industrial sewing machine, fabrics",
    requestDate: "2026-02-15",
    status: "rejected",
    repaymentPeriod: 12,
    repaymentTranches: { selection: "first", firstTrancheAmount: 16666.67 },
    paymentAccounts: [
      { bankName: "First Bank", accountName: "Abdullahi Properties", accountNumber: "2089012345" },
    ],
    remarks: "Insufficient savings balance to support credit purchase.",
  },
  {
    id: "CS-008",
    memberId: "MEM-1033",
    fullName: "Yusuf Balogun",
    location: "Ilorin, Kwara",
    phone: "07098765432",
    creditType: "default",
    requestedAmount: 55000,
    purpose: "3 bags of rice, cooking gas refills",
    requestDate: "2026-03-08",
    status: "pending",
    repaymentPeriod: 3,
    repaymentTranches: { selection: "both", firstTrancheAmount: 9166.67, secondTrancheAmount: 9166.67 },
    paymentAccounts: [
      { bankName: "Wema Bank", accountName: "Balogun Workshop", accountNumber: "7012345678" },
    ],
  },
];

/** Get pending request count per credit type slug */
export function getPendingCreditSalesCountByType(requests: CreditSaleRequest[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const r of requests) {
    if (r.status === "pending") {
      counts[r.creditType] = (counts[r.creditType] || 0) + 1;
    }
  }
  return counts;
}
