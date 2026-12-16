import { memberBalancesMap, MemberBalances } from "./loanRequests";

export type WithdrawalRequestStatus = "pending" | "approved" | "rejected";

export type PersonalAccount = {
  bankName: string;
  accountName: string;
  accountNumber: string;
};

export type WithdrawalRequest = {
  id: string;
  memberId: string;
  staffId: string;
  fullName: string;
  phone: string;
  location: string;
  withdrawalSource: "monthly";
  requestedAmount: number;
  approvedAmount?: number;
  purpose: string;
  requestDate: string;
  status: WithdrawalRequestStatus;
  remarks?: string;
  personalAccount: PersonalAccount;
};

export type ObligationsSummary = {
  regularLoan: number;
  specialLoan: number;
  ramLoan: number;
  creditSales: number;
  totalObligations: number;
  monthlySavings: number;
  targetSavings: number;
  totalSavings: number;
  availableAfterObligations: number;
};

/** Credit sales balances keyed by memberId (mock) */
const creditSalesBalancesMap: Record<string, number> = {
  "MEM-1001": 0,
  "MEM-1045": 35000,
  "MEM-1078": 0,
  "MEM-1090": 12000,
  "MEM-1015": 0,
  "MEM-1060": 8000,
  "MEM-1022": 45000,
  "MEM-1033": 0,
  "MEM-1055": 20000,
  "MEM-1010": 0,
  "MEM-1005": 15000,
  "MEM-1042": 0,
  "MEM-1068": 0,
  "MEM-1080": 5000,
};

export function getMemberObligationsSummary(memberId: string): ObligationsSummary {
  const balances: MemberBalances = memberBalancesMap[memberId] ?? {
    monthlySavings: 0, targetSavings: 0, regularLoan: 0, specialLoan: 0, ramLoan: 0,
  };
  const creditSales = creditSalesBalancesMap[memberId] ?? 0;
  const totalObligations = balances.regularLoan + balances.specialLoan + balances.ramLoan + creditSales;
  const totalSavings = balances.monthlySavings + balances.targetSavings;

  return {
    regularLoan: balances.regularLoan,
    specialLoan: balances.specialLoan,
    ramLoan: balances.ramLoan,
    creditSales,
    totalObligations,
    monthlySavings: balances.monthlySavings,
    targetSavings: balances.targetSavings,
    totalSavings,
    availableAfterObligations: totalSavings - totalObligations,
  };
}

export const initialWithdrawalRequests: WithdrawalRequest[] = [
  {
    id: "WR-001",
    memberId: "MEM-1001",
    staffId: "4501",
    fullName: "Adebayo Ogundimu",
    phone: "08034567890",
    location: "Abuja, FCT",
    withdrawalSource: "monthly",
    requestedAmount: 100000,
    purpose: "Emergency medical bills",
    requestDate: "2026-03-06",
    status: "pending",
    personalAccount: { bankName: "First Bank", accountName: "Adebayo Ogundimu", accountNumber: "2012345678" },
  },
  {
    id: "WR-002",
    memberId: "MEM-1045",
    staffId: "4545",
    fullName: "Chinwe Okafor",
    phone: "08098765432",
    location: "Lagos, Lagos",
    withdrawalSource: "monthly",
    requestedAmount: 150000,
    purpose: "Children's school fees payment",
    requestDate: "2026-03-05",
    status: "pending",
    personalAccount: { bankName: "Zenith Bank", accountName: "Chinwe Okafor", accountNumber: "1023456789" },
  },
  {
    id: "WR-003",
    memberId: "MEM-1022",
    staffId: "4522",
    fullName: "Ngozi Uche",
    phone: "08023456789",
    location: "Port Harcourt, Rivers",
    withdrawalSource: "monthly",
    requestedAmount: 300000,
    purpose: "House rent renewal",
    requestDate: "2026-03-04",
    status: "pending",
    personalAccount: { bankName: "GTBank", accountName: "Ngozi Uche", accountNumber: "0190123456" },
  },
  {
    id: "WR-004",
    memberId: "MEM-1015",
    staffId: "4515",
    fullName: "Grace Eze",
    phone: "09012345678",
    location: "Enugu, Enugu",
    withdrawalSource: "monthly",
    requestedAmount: 200000,
    approvedAmount: 200000,
    purpose: "Vehicle repairs",
    requestDate: "2026-02-20",
    status: "approved",
    personalAccount: { bankName: "Fidelity Bank", accountName: "Grace Eze", accountNumber: "5078901234" },
  },
  {
    id: "WR-005",
    memberId: "MEM-1060",
    staffId: "4560",
    fullName: "Hassan Abdullahi",
    phone: "08167890123",
    location: "Kano, Kano",
    withdrawalSource: "monthly",
    requestedAmount: 50000,
    purpose: "Family support",
    requestDate: "2026-02-18",
    status: "rejected",
    remarks: "Requested amount exceeds available savings after obligations.",
    personalAccount: { bankName: "First Bank", accountName: "Hassan Abdullahi", accountNumber: "2089012345" },
  },
  {
    id: "WR-006",
    memberId: "MEM-1005",
    staffId: "4505",
    fullName: "Musa Abubakar",
    phone: "08056789012",
    location: "Sokoto, Sokoto",
    withdrawalSource: "monthly",
    requestedAmount: 80000,
    purpose: "Travel expenses",
    requestDate: "2026-03-07",
    status: "pending",
    personalAccount: { bankName: "Jaiz Bank", accountName: "Musa Abubakar", accountNumber: "8045678901" },
  },
];

export function getPendingWithdrawalCount(): number {
  return initialWithdrawalRequests.filter((r) => r.status === "pending").length;
}
