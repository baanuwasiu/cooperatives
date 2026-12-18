
export type MemberAccount = {
  /** members.id (UUID) — what the ledger keys on. `memberId` is the staff ID. */
  id: string;
  memberId: string;
  password: string;
  fullName: string;
  imageUrl: string;
  email: string;
  telephone: string;
  location: string;
  address: string;
  dob: string;
  gender: string;
  registrationDate: string;
  status: "Active" | "Suspended";
  nextOfKin: { name: string; relationship: string; phone: string };
  deductionInstructions: {
    tranche1: { enabled: boolean; amount: number };
    tranche2: { enabled: boolean; amount: number };
  };
  balances: {
    monthlySavings: number;
    targetSavings: number;
    outstandingLoans: number;
    creditSales: number;
  };
};

export type MemberTransaction = {
  id: string;
  date: string;
  description: string;
  debit: number;
  credit: number;
  balance: number;
  account: "monthly-savings" | "target-savings" | "loan" | "credit-sales";
};

export type MemberLoanRecord = {
  id: string;
  type: "Regular" | "Special" | "Ram";
  principal: number;
  balance: number;
  monthlyRepayment: number;
  tenure: number;
  monthsRemaining: number;
  startDate: string;
  status: "Active" | "Completed";
};

export type MemberLoanApplication = {
  id: string;
  type: "Regular" | "Special" | "Ram";
  amount: number;
  purpose: string;
  status: "Pending" | "Approved" | "Rejected";
  dateApplied: string;
  guarantorId?: string;
  guarantorStatus?: "Pending" | "Accepted" | "Declined";
};

export type GuarantorRequest = {
  id: string;
  loanApplicationId: string;
  requesterId: string;
  guarantorId: string;
  loanType: string;
  loanAmount: number;
  loanPurpose: string;
  status: "Pending" | "Accepted" | "Declined";
  dateRequested: string;
};

export type MemberWithdrawalRequest = {
  id: string;
  amount: number;
  purpose: string;
  bankName: string;
  accountNumber: string;
  status: "Pending" | "Approved" | "Rejected" | "Disbursed";
  dateRequested: string;
};

export const memberAccounts: MemberAccount[] = [
  {
    memberId: "CMS001",
    id: "",
    password: "1234",
    fullName: "Aisha Bello",
    imageUrl: "https://randomuser.me/api/portraits/women/10.jpg",
    email: "aisha@cooperative.ng",
    telephone: "08011223344",
    location: "Lagos",
    address: "19 Admiralty Rd, Lekki Phase 1, Lagos",
    dob: "1992-04-21",
    gender: "Female",
    registrationDate: "2023-07-12",
    status: "Active",
    nextOfKin: { name: "Bello Kabir", relationship: "Brother", phone: "08032224455" },
    deductionInstructions: {
      tranche1: { enabled: true, amount: 25000 },
      tranche2: { enabled: true, amount: 25000 },
    },
    balances: {
      monthlySavings: 485000,
      targetSavings: 150000,
      outstandingLoans: 320000,
      creditSales: 45000,
    },
  },
  {
    memberId: "CMS002",
    id: "",
    password: "1234",
    fullName: "John Doe",
    imageUrl: "https://randomuser.me/api/portraits/men/5.jpg",
    email: "john@cooperative.ng",
    telephone: "08034561278",
    location: "Abuja",
    address: "101 Maitama St, Abuja",
    dob: "1988-11-09",
    gender: "Male",
    registrationDate: "2022-09-03",
    status: "Active",
    nextOfKin: { name: "Jane Doe", relationship: "Spouse", phone: "08098765432" },
    deductionInstructions: {
      tranche1: { enabled: true, amount: 30000 },
      tranche2: { enabled: false, amount: 0 },
    },
    balances: {
      monthlySavings: 720000,
      targetSavings: 200000,
      outstandingLoans: 150000,
      creditSales: 0,
    },
  },
  {
    memberId: "CMS003",
    id: "",
    password: "1234",
    fullName: "Mary Omondi",
    imageUrl: "https://randomuser.me/api/portraits/women/68.jpg",
    email: "mary@cooperative.ng",
    telephone: "08055667788",
    location: "Port Harcourt",
    address: "7 Aba Rd, Port Harcourt",
    dob: "1995-02-14",
    gender: "Female",
    registrationDate: "2024-01-15",
    status: "Active",
    nextOfKin: { name: "Peter Omondi", relationship: "Father", phone: "08044556677" },
    deductionInstructions: {
      tranche1: { enabled: true, amount: 20000 },
      tranche2: { enabled: true, amount: 15000 },
    },
    balances: {
      monthlySavings: 175000,
      targetSavings: 60000,
      outstandingLoans: 0,
      creditSales: 18000,
    },
  },
];

export const memberTransactions: Record<string, MemberTransaction[]> = {
  CMS001: [
    { id: "t1", date: "2025-03-15", description: "Tranche 1 Savings", debit: 0, credit: 25000, balance: 485000, account: "monthly-savings" },
    { id: "t2", date: "2025-03-01", description: "Tranche 2 Savings", debit: 0, credit: 25000, balance: 460000, account: "monthly-savings" },
    { id: "t3", date: "2025-02-15", description: "Tranche 1 Savings", debit: 0, credit: 25000, balance: 435000, account: "monthly-savings" },
    { id: "t4", date: "2025-02-01", description: "Tranche 2 Savings", debit: 0, credit: 25000, balance: 410000, account: "monthly-savings" },
    { id: "t5", date: "2025-01-15", description: "Tranche 1 Savings", debit: 0, credit: 25000, balance: 385000, account: "monthly-savings" },
    { id: "t6", date: "2025-01-01", description: "Withdrawal", debit: 50000, credit: 0, balance: 360000, account: "monthly-savings" },
    { id: "t7", date: "2025-03-15", description: "Target Savings Deposit", debit: 0, credit: 15000, balance: 150000, account: "target-savings" },
    { id: "t8", date: "2025-02-15", description: "Target Savings Deposit", debit: 0, credit: 15000, balance: 135000, account: "target-savings" },
    { id: "t9", date: "2025-03-15", description: "Regular Loan Repayment", debit: 18000, credit: 0, balance: 320000, account: "loan" },
    { id: "t10", date: "2025-02-15", description: "Regular Loan Repayment", debit: 18000, credit: 0, balance: 338000, account: "loan" },
    { id: "t11", date: "2025-01-15", description: "Loan Disbursement", debit: 0, credit: 500000, balance: 356000, account: "loan" },
    { id: "t12", date: "2025-03-01", description: "Rice (50kg)", debit: 0, credit: 45000, balance: 45000, account: "credit-sales" },
  ],
  CMS002: [
    { id: "t20", date: "2025-03-15", description: "Tranche 1 Savings", debit: 0, credit: 30000, balance: 720000, account: "monthly-savings" },
    { id: "t21", date: "2025-02-15", description: "Tranche 1 Savings", debit: 0, credit: 30000, balance: 690000, account: "monthly-savings" },
    { id: "t22", date: "2025-01-15", description: "Tranche 1 Savings", debit: 0, credit: 30000, balance: 660000, account: "monthly-savings" },
    { id: "t23", date: "2025-03-15", description: "Target Savings Deposit", debit: 0, credit: 20000, balance: 200000, account: "target-savings" },
    { id: "t24", date: "2025-02-15", description: "Target Savings Deposit", debit: 0, credit: 20000, balance: 180000, account: "target-savings" },
    { id: "t25", date: "2025-03-15", description: "Special Loan Repayment", debit: 25000, credit: 0, balance: 150000, account: "loan" },
    { id: "t26", date: "2025-02-15", description: "Special Loan Repayment", debit: 25000, credit: 0, balance: 175000, account: "loan" },
  ],
  CMS003: [
    { id: "t30", date: "2025-03-15", description: "Tranche 1 Savings", debit: 0, credit: 20000, balance: 175000, account: "monthly-savings" },
    { id: "t31", date: "2025-03-01", description: "Tranche 2 Savings", debit: 0, credit: 15000, balance: 155000, account: "monthly-savings" },
    { id: "t32", date: "2025-02-15", description: "Tranche 1 Savings", debit: 0, credit: 20000, balance: 140000, account: "monthly-savings" },
    { id: "t33", date: "2025-03-15", description: "Target Savings Deposit", debit: 0, credit: 10000, balance: 60000, account: "target-savings" },
    { id: "t34", date: "2025-02-15", description: "Target Savings Deposit", debit: 0, credit: 10000, balance: 50000, account: "target-savings" },
    { id: "t35", date: "2025-02-20", description: "Cooking Oil (25L)", debit: 0, credit: 18000, balance: 18000, account: "credit-sales" },
  ],
};

export const memberLoans: Record<string, MemberLoanRecord[]> = {
  CMS001: [
    {
      id: "l1",
      type: "Regular",
      principal: 500000,
      balance: 320000,
      monthlyRepayment: 18000,
      tenure: 36,
      monthsRemaining: 18,
      startDate: "2024-01-15",
      status: "Active",
    },
  ],
  CMS002: [
    {
      id: "l2",
      type: "Special",
      principal: 300000,
      balance: 150000,
      monthlyRepayment: 25000,
      tenure: 12,
      monthsRemaining: 6,
      startDate: "2024-09-15",
      status: "Active",
    },
  ],
  CMS003: [],
};

export const memberLoanApplications: Record<string, MemberLoanApplication[]> = {
  CMS001: [],
  CMS002: [
    {
      id: "la1",
      type: "Regular",
      amount: 200000,
      purpose: "School fees",
      status: "Pending",
      dateApplied: "2025-03-10",
      guarantorId: "CMS001",
      guarantorStatus: "Pending",
    },
  ],
  CMS003: [
    {
      id: "la2",
      type: "Ram",
      amount: 150000,
      purpose: "Festival expenses",
      status: "Approved",
      dateApplied: "2025-02-28",
    },
  ],
};

export let memberGuarantorRequests: GuarantorRequest[] = [
  {
    id: "gr1",
    loanApplicationId: "la1",
    requesterId: "CMS002",
    guarantorId: "CMS001",
    loanType: "Regular",
    loanAmount: 200000,
    loanPurpose: "School fees",
    status: "Pending",
    dateRequested: "2025-03-10",
  },
];

export const memberWithdrawalRequests: Record<string, MemberWithdrawalRequest[]> = {
  CMS001: [
    {
      id: "w1",
      amount: 50000,
      purpose: "Emergency medical",
      bankName: "GTBank",
      accountNumber: "0123456789",
      status: "Disbursed",
      dateRequested: "2024-12-20",
    },
  ],
  CMS002: [],
  CMS003: [
    {
      id: "w2",
      amount: 30000,
      purpose: "Home repairs",
      bankName: "Access Bank",
      accountNumber: "9876543210",
      status: "Pending",
      dateRequested: "2025-03-12",
    },
  ],
};

export const memberPurchaseObligations = {
  "0001": [
    {
      id: "PO001",
      type: "Credit Purchase",
      totalAmount: 75200,
      balance: 75200,
      monthlyRepayment: 25067, // 75200 / 3
      monthsRemaining: 3,
      startDate: "2024-03-20",
      status: "Active",
      items: [
        { productId: 1, name: "Premium Rice 50kg", quantity: 2, price: 28750 },
        { productId: 3, name: "NPK Fertilizer 50kg", quantity: 1, price: 17700 }
      ]
    }
  ],
  "0002": []
};

// Member purchase applications (pending)
export const memberPurchaseApplications = {
  "0001": [],
  "0002": []
};
