export type LoanRequestStatus = "pending" | "approved" | "rejected";
export type GuarantorAcceptanceStatus = "accepted" | "pending" | "declined";
export type RepaymentTrancheSelection = "first" | "second" | "both";

export type PaymentAccount = {
  bankName: string;
  accountName: string;
  accountNumber: string;
};

export type RepaymentTrancheSetting = {
  selection: RepaymentTrancheSelection;
  firstTrancheAmount?: number;  // amount deducted from 1st salary payment
  secondTrancheAmount?: number; // amount deducted from 2nd salary payment
};

export type LoanRequest = {
  id: string;
  memberId: string;
  fullName: string;
  location: string;
  phone: string;
  loanType: string;
  requestedAmount: number;
  approvedAmount?: number;
  purpose: string;
  requestDate: string;
  status: LoanRequestStatus;
  guarantor: {
    name: string;
    memberId: string;
    phone: string;
    acceptanceStatus: GuarantorAcceptanceStatus;
  };
  repaymentPeriod: number; // months
  repaymentTranches: RepaymentTrancheSetting;
  paymentAccounts: PaymentAccount[];
  remarks?: string;
};

export type MemberBalances = {
  monthlySavings: number;
  targetSavings: number;
  regularLoan: number;
  specialLoan: number;
  ramLoan: number;
};

/** Mock member balances keyed by memberId */
export const memberBalancesMap: Record<string, MemberBalances> = {
  "MEM-1001": { monthlySavings: 245000, targetSavings: 180000, regularLoan: 0, specialLoan: 0, ramLoan: 0 },
  "MEM-1045": { monthlySavings: 320000, targetSavings: 150000, regularLoan: 75000, specialLoan: 0, ramLoan: 0 },
  "MEM-1078": { monthlySavings: 180000, targetSavings: 90000, regularLoan: 0, specialLoan: 0, ramLoan: 0 },
  "MEM-1090": { monthlySavings: 195000, targetSavings: 120000, regularLoan: 0, specialLoan: 0, ramLoan: 0 },
  "MEM-1015": { monthlySavings: 410000, targetSavings: 250000, regularLoan: 0, specialLoan: 0, ramLoan: 0 },
  "MEM-1060": { monthlySavings: 55000, targetSavings: 30000, regularLoan: 0, specialLoan: 0, ramLoan: 0 },
  "MEM-1022": { monthlySavings: 520000, targetSavings: 300000, regularLoan: 0, specialLoan: 120000, ramLoan: 0 },
  "MEM-1033": { monthlySavings: 280000, targetSavings: 175000, regularLoan: 0, specialLoan: 0, ramLoan: 0 },
  "MEM-1055": { monthlySavings: 450000, targetSavings: 220000, regularLoan: 0, specialLoan: 85000, ramLoan: 0 },
  "MEM-1010": { monthlySavings: 350000, targetSavings: 200000, regularLoan: 0, specialLoan: 0, ramLoan: 0 },
  "MEM-1005": { monthlySavings: 210000, targetSavings: 140000, regularLoan: 0, specialLoan: 0, ramLoan: 45000 },
  "MEM-1042": { monthlySavings: 160000, targetSavings: 95000, regularLoan: 0, specialLoan: 0, ramLoan: 0 },
  "MEM-1068": { monthlySavings: 275000, targetSavings: 130000, regularLoan: 0, specialLoan: 0, ramLoan: 0 },
  "MEM-1080": { monthlySavings: 45000, targetSavings: 20000, regularLoan: 0, specialLoan: 0, ramLoan: 0 },
};

export const initialLoanRequests: LoanRequest[] = [
  // Regular Loans
  {
    id: "LR-001",
    memberId: "MEM-1001",
    fullName: "Adebayo Ogundimu",
    location: "Abuja, FCT",
    phone: "08034567890",
    loanType: "regular",
    requestedAmount: 150000,
    purpose: "Home renovation and furnishing",
    requestDate: "2026-03-05",
    status: "pending",
    guarantor: { name: "Funke Adeyemi", memberId: "MEM-1023", phone: "08012345678", acceptanceStatus: "accepted" },
    repaymentPeriod: 12,
    repaymentTranches: { selection: "both", firstTrancheAmount: 6250, secondTrancheAmount: 6250 },
    paymentAccounts: [
      { bankName: "First Bank", accountName: "Ogundimu Stores Ltd", accountNumber: "2012345678" },
    ],
  },
  {
    id: "LR-002",
    memberId: "MEM-1045",
    fullName: "Chinwe Okafor",
    location: "Lagos, Lagos",
    phone: "08098765432",
    loanType: "regular",
    requestedAmount: 200000,
    purpose: "Children's school fees",
    requestDate: "2026-03-06",
    status: "pending",
    guarantor: { name: "Emeka Nwankwo", memberId: "MEM-1012", phone: "08098765432", acceptanceStatus: "accepted" },
    repaymentPeriod: 6,
    repaymentTranches: { selection: "first", firstTrancheAmount: 33333.33 },
    paymentAccounts: [
      { bankName: "Zenith Bank", accountName: "Okafor Edu Services", accountNumber: "1023456789" },
      { bankName: "GTBank", accountName: "C. Okafor Trading", accountNumber: "0198765432" },
    ],
  },
  {
    id: "LR-003",
    memberId: "MEM-1078",
    fullName: "Ibrahim Musa",
    location: "Kaduna, Kaduna",
    phone: "07033456789",
    loanType: "regular",
    requestedAmount: 100000,
    purpose: "Medical expenses",
    requestDate: "2026-03-07",
    status: "pending",
    guarantor: { name: "Aisha Bello", memberId: "MEM-1034", phone: "07033456789", acceptanceStatus: "pending" },
    repaymentPeriod: 10,
    repaymentTranches: { selection: "second", secondTrancheAmount: 10000 },
    paymentAccounts: [
      { bankName: "UBA", accountName: "Musa Pharma", accountNumber: "3045678901" },
    ],
  },
  {
    id: "LR-004",
    memberId: "MEM-1090",
    fullName: "Oluwaseun Bakare",
    location: "Ibadan, Oyo",
    phone: "08145678901",
    loanType: "regular",
    requestedAmount: 75000,
    purpose: "Business working capital",
    requestDate: "2026-03-08",
    status: "pending",
    guarantor: { name: "Tunde Ajayi", memberId: "MEM-1056", phone: "08145678901", acceptanceStatus: "accepted" },
    repaymentPeriod: 8,
    repaymentTranches: { selection: "both", firstTrancheAmount: 5000, secondTrancheAmount: 4375 },
    paymentAccounts: [
      { bankName: "Access Bank", accountName: "Bakare Ventures", accountNumber: "0156789012" },
      { bankName: "Stanbic IBTC", accountName: "Seun B. Enterprises", accountNumber: "0267890123" },
    ],
  },
  {
    id: "LR-005",
    memberId: "MEM-1015",
    fullName: "Grace Eze",
    location: "Enugu, Enugu",
    phone: "09012345678",
    loanType: "regular",
    requestedAmount: 180000,
    approvedAmount: 180000,
    purpose: "Vehicle purchase",
    requestDate: "2026-02-20",
    status: "approved",
    guarantor: { name: "Peter Okoh", memberId: "MEM-1044", phone: "09012345678", acceptanceStatus: "accepted" },
    repaymentPeriod: 12,
    repaymentTranches: { selection: "both", firstTrancheAmount: 7500, secondTrancheAmount: 7500 },
    paymentAccounts: [
      { bankName: "Fidelity Bank", accountName: "Grace Eze Motors", accountNumber: "5078901234" },
    ],
  },
  {
    id: "LR-006",
    memberId: "MEM-1060",
    fullName: "Hassan Abdullahi",
    location: "Kano, Kano",
    phone: "08167890123",
    loanType: "regular",
    requestedAmount: 500000,
    purpose: "Land acquisition",
    requestDate: "2026-02-18",
    status: "rejected",
    guarantor: { name: "Sule Garba", memberId: "MEM-1077", phone: "08167890123", acceptanceStatus: "accepted" },
    repaymentPeriod: 24,
    repaymentTranches: { selection: "first", firstTrancheAmount: 20833.33 },
    paymentAccounts: [
      { bankName: "First Bank", accountName: "Abdullahi Properties", accountNumber: "2089012345" },
    ],
    remarks: "Insufficient savings to support repayment.",
  },

  // Special Loans
  {
    id: "LS-001",
    memberId: "MEM-1022",
    fullName: "Ngozi Uche",
    location: "Port Harcourt, Rivers",
    phone: "08023456789",
    loanType: "special",
    requestedAmount: 500000,
    purpose: "Business expansion — new branch",
    requestDate: "2026-03-04",
    status: "pending",
    guarantor: { name: "Chidi Nnaji", memberId: "MEM-1008", phone: "08023456789", acceptanceStatus: "accepted" },
    repaymentPeriod: 18,
    repaymentTranches: { selection: "both", firstTrancheAmount: 13889, secondTrancheAmount: 13889 },
    paymentAccounts: [
      { bankName: "GTBank", accountName: "Uche Global Ltd", accountNumber: "0190123456" },
      { bankName: "Zenith Bank", accountName: "Ngozi Uche Int'l", accountNumber: "1001234567" },
    ],
  },
  {
    id: "LS-002",
    memberId: "MEM-1033",
    fullName: "Yusuf Balogun",
    location: "Ilorin, Kwara",
    phone: "07098765432",
    loanType: "special",
    requestedAmount: 350000,
    purpose: "Equipment purchase for workshop",
    requestDate: "2026-03-06",
    status: "pending",
    guarantor: { name: "Akin Oladipo", memberId: "MEM-1019", phone: "07098765432", acceptanceStatus: "pending" },
    repaymentPeriod: 12,
    repaymentTranches: { selection: "second", secondTrancheAmount: 29166.67 },
    paymentAccounts: [
      { bankName: "Wema Bank", accountName: "Balogun Workshop", accountNumber: "7012345678" },
    ],
  },
  {
    id: "LS-003",
    memberId: "MEM-1055",
    fullName: "Fatima Mohammed",
    location: "Maiduguri, Borno",
    phone: "08134567890",
    loanType: "special",
    requestedAmount: 400000,
    purpose: "Import consignment financing",
    requestDate: "2026-03-07",
    status: "pending",
    guarantor: { name: "Halima Sani", memberId: "MEM-1041", phone: "08134567890", acceptanceStatus: "accepted" },
    repaymentPeriod: 6,
    repaymentTranches: { selection: "both", firstTrancheAmount: 33333.33, secondTrancheAmount: 33333.33 },
    paymentAccounts: [
      { bankName: "UBA", accountName: "Mohammed Imports", accountNumber: "3023456789" },
    ],
  },
  {
    id: "LS-004",
    memberId: "MEM-1010",
    fullName: "Chioma Adekunle",
    location: "Benin City, Edo",
    phone: "09023456789",
    loanType: "special",
    requestedAmount: 600000,
    approvedAmount: 500000,
    purpose: "Restaurant startup",
    requestDate: "2026-02-25",
    status: "approved",
    guarantor: { name: "Kemi Obaseki", memberId: "MEM-1063", phone: "09023456789", acceptanceStatus: "accepted" },
    repaymentPeriod: 24,
    repaymentTranches: { selection: "both", firstTrancheAmount: 12500, secondTrancheAmount: 12500 },
    paymentAccounts: [
      { bankName: "Access Bank", accountName: "Adekunle Foods", accountNumber: "0134567890" },
    ],
    remarks: "Amount reduced from ₦600,000 to ₦500,000 per policy.",
  },

  // Ram Loans
  {
    id: "LRM-001",
    memberId: "MEM-1005",
    fullName: "Musa Abubakar",
    location: "Sokoto, Sokoto",
    phone: "08056789012",
    loanType: "ram",
    requestedAmount: 80000,
    purpose: "Sallah ram purchase",
    requestDate: "2026-03-03",
    status: "pending",
    guarantor: { name: "Isa Danladi", memberId: "MEM-1029", phone: "08056789012", acceptanceStatus: "accepted" },
    repaymentPeriod: 3,
    repaymentTranches: { selection: "first", firstTrancheAmount: 26666.67 },
    paymentAccounts: [
      { bankName: "Jaiz Bank", accountName: "Abubakar Livestock", accountNumber: "8045678901" },
    ],
  },
  {
    id: "LRM-002",
    memberId: "MEM-1042",
    fullName: "Kehinde Oladele",
    location: "Abeokuta, Ogun",
    phone: "07045678901",
    loanType: "ram",
    requestedAmount: 60000,
    purpose: "Festive ram purchase",
    requestDate: "2026-03-05",
    status: "pending",
    guarantor: { name: "Taiwo Oladele", memberId: "MEM-1043", phone: "07045678901", acceptanceStatus: "accepted" },
    repaymentPeriod: 3,
    repaymentTranches: { selection: "both", firstTrancheAmount: 10000, secondTrancheAmount: 10000 },
    paymentAccounts: [
      { bankName: "Sterling Bank", accountName: "Oladele Brothers", accountNumber: "6056789012" },
    ],
  },
  {
    id: "LRM-003",
    memberId: "MEM-1068",
    fullName: "Amina Suleiman",
    location: "Jos, Plateau",
    phone: "08178901234",
    loanType: "ram",
    requestedAmount: 95000,
    purpose: "Ram and provisions for celebration",
    requestDate: "2026-03-07",
    status: "pending",
    guarantor: { name: "Zainab Aliyu", memberId: "MEM-1071", phone: "08178901234", acceptanceStatus: "pending" },
    repaymentPeriod: 4,
    repaymentTranches: { selection: "second", secondTrancheAmount: 23750 },
    paymentAccounts: [
      { bankName: "Unity Bank", accountName: "Suleiman Trading", accountNumber: "9067890123" },
      { bankName: "Polaris Bank", accountName: "Amina S. Ventures", accountNumber: "4078901234" },
    ],
  },
  {
    id: "LRM-004",
    memberId: "MEM-1080",
    fullName: "Tochukwu Igwe",
    location: "Owerri, Imo",
    phone: "09034567890",
    loanType: "ram",
    requestedAmount: 120000,
    purpose: "Ram purchase",
    requestDate: "2026-02-28",
    status: "rejected",
    guarantor: { name: "Obinna Eze", memberId: "MEM-1082", phone: "09034567890", acceptanceStatus: "accepted" },
    repaymentPeriod: 3,
    repaymentTranches: { selection: "both", firstTrancheAmount: 20000, secondTrancheAmount: 20000 },
    paymentAccounts: [
      { bankName: "Keystone Bank", accountName: "Igwe Agro", accountNumber: "1089012345" },
    ],
    remarks: "Applicant does not meet minimum savings requirement.",
  },
];

/** Get pending request count per loan type slug */
export function getPendingCountByType(requests: LoanRequest[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const r of requests) {
    if (r.status === "pending") {
      counts[r.loanType] = (counts[r.loanType] || 0) + 1;
    }
  }
  return counts;
}

/** Get the loan balance field key for a given loan type slug */
export function getLoanBalanceKey(loanType: string): keyof MemberBalances | null {
  const map: Record<string, keyof MemberBalances> = {
    regular: "regularLoan",
    special: "specialLoan",
    ram: "ramLoan",
  };
  return map[loanType] ?? null;
}
