
export interface RecoverySettings {
  monthlySavings: { tranche1: number; tranche2: number };
  targetSavings: { enabled: boolean; amount?: number; targetDate?: string };
  loanObligations: Array<{ type: string; tranche1: number; tranche2: number }>;
  creditObligations: Array<{ type: string; tranche1: number; tranche2: number }>;
}

export interface SavingsRecoveryRequest {
  id: string;
  memberId: string;
  staffId: string;
  fullName: string;
  phone: string;
  requestDate: string;
  status: "pending" | "approved" | "rejected";
  remarks: string;
  targetTranche: "first" | "second";
  currentSettings: RecoverySettings;
  proposedSettings: RecoverySettings;
}

export const initialSavingsRecoveryRequests: SavingsRecoveryRequest[] = [
  {
    id: "SRR-001",
    memberId: "MEM-101",
    staffId: "0421",
    fullName: "Adebayo Ogunleye",
    phone: "08012345678",
    requestDate: "2026-02-25",
    status: "pending",
    remarks: "",
    targetTranche: "first",
    currentSettings: {
      monthlySavings: { tranche1: 15000, tranche2: 15000 },
      targetSavings: { enabled: true, amount: 5000, targetDate: "2026-12-31" },
      loanObligations: [
        { type: "Regular Loan", tranche1: 8000, tranche2: 8000 },
      ],
      creditObligations: [
        { type: "Credit Sales", tranche1: 3000, tranche2: 3000 },
      ],
    },
    proposedSettings: {
      monthlySavings: { tranche1: 20000, tranche2: 15000 },
      targetSavings: { enabled: true, amount: 8000, targetDate: "2026-12-31" },
      loanObligations: [
        { type: "Regular Loan", tranche1: 10000, tranche2: 8000 },
      ],
      creditObligations: [
        { type: "Credit Sales", tranche1: 3000, tranche2: 3000 },
      ],
    },
  },
  {
    id: "SRR-002",
    memberId: "MEM-204",
    staffId: "1387",
    fullName: "Chidinma Eze",
    phone: "08098765432",
    requestDate: "2026-02-26",
    status: "pending",
    remarks: "",
    targetTranche: "second",
    currentSettings: {
      monthlySavings: { tranche1: 10000, tranche2: 10000 },
      targetSavings: { enabled: false },
      loanObligations: [
        { type: "Special Loan", tranche1: 5000, tranche2: 5000 },
        { type: "RAM Loan", tranche1: 2000, tranche2: 2000 },
      ],
      creditObligations: [],
    },
    proposedSettings: {
      monthlySavings: { tranche1: 10000, tranche2: 15000 },
      targetSavings: { enabled: true, amount: 3000, targetDate: "2027-06-30" },
      loanObligations: [
        { type: "Special Loan", tranche1: 5000, tranche2: 7000 },
        { type: "RAM Loan", tranche1: 2000, tranche2: 2000 },
      ],
      creditObligations: [],
    },
  },
  {
    id: "SRR-003",
    memberId: "MEM-310",
    staffId: "0756",
    fullName: "Fatima Bello",
    phone: "07033445566",
    requestDate: "2026-02-20",
    status: "approved",
    remarks: "Approved — changes effective from March 1st tranche.",
    targetTranche: "first",
    currentSettings: {
      monthlySavings: { tranche1: 20000, tranche2: 20000 },
      targetSavings: { enabled: true, amount: 10000, targetDate: "2026-06-30" },
      loanObligations: [],
      creditObligations: [
        { type: "Credit Sales", tranche1: 5000, tranche2: 5000 },
      ],
    },
    proposedSettings: {
      monthlySavings: { tranche1: 25000, tranche2: 25000 },
      targetSavings: { enabled: true, amount: 10000, targetDate: "2026-06-30" },
      loanObligations: [],
      creditObligations: [
        { type: "Credit Sales", tranche1: 5000, tranche2: 5000 },
      ],
    },
  },
  {
    id: "SRR-004",
    memberId: "MEM-415",
    staffId: "2190",
    fullName: "Ibrahim Yusuf",
    phone: "08155667788",
    requestDate: "2026-02-22",
    status: "rejected",
    remarks: "Request submitted too late — past the deadline for 2nd tranche recovery.",
    targetTranche: "second",
    currentSettings: {
      monthlySavings: { tranche1: 12000, tranche2: 12000 },
      targetSavings: { enabled: false },
      loanObligations: [
        { type: "Administrator Loan", tranche1: 6000, tranche2: 6000 },
      ],
      creditObligations: [
        { type: "Credit Sales", tranche1: 2000, tranche2: 2000 },
      ],
    },
    proposedSettings: {
      monthlySavings: { tranche1: 12000, tranche2: 8000 },
      targetSavings: { enabled: false },
      loanObligations: [
        { type: "Administrator Loan", tranche1: 4000, tranche2: 4000 },
      ],
      creditObligations: [
        { type: "Credit Sales", tranche1: 2000, tranche2: 1500 },
      ],
    },
  },
  {
    id: "SRR-005",
    memberId: "MEM-522",
    staffId: "3045",
    fullName: "Grace Nwosu",
    phone: "09011223344",
    requestDate: "2026-03-01",
    status: "pending",
    remarks: "",
    targetTranche: "first",
    currentSettings: {
      monthlySavings: { tranche1: 18000, tranche2: 18000 },
      targetSavings: { enabled: true, amount: 7000, targetDate: "2027-01-31" },
      loanObligations: [
        { type: "Regular Loan", tranche1: 10000, tranche2: 10000 },
        { type: "Special Loan", tranche1: 4000, tranche2: 4000 },
      ],
      creditObligations: [
        { type: "Credit Sales", tranche1: 3500, tranche2: 3500 },
      ],
    },
    proposedSettings: {
      monthlySavings: { tranche1: 22000, tranche2: 18000 },
      targetSavings: { enabled: true, amount: 10000, targetDate: "2027-01-31" },
      loanObligations: [
        { type: "Regular Loan", tranche1: 12000, tranche2: 10000 },
        { type: "Special Loan", tranche1: 4000, tranche2: 4000 },
      ],
      creditObligations: [
        { type: "Credit Sales", tranche1: 3500, tranche2: 3500 },
      ],
    },
  },
];

export function getPendingSavingsRecoveryCount(): number {
  return initialSavingsRecoveryRequests.filter((r) => r.status === "pending").length;
}
