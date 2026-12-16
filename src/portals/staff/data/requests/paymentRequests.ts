export type PaymentRequestType = "vendor-expense" | "cash-advance" | "software";

export type PaymentRequestStatus = "pending-verification" | "verified" | "rejected";

export type PaymentRequest = {
  id: string;
  type: PaymentRequestType;
  // Common fields
  description: string;
  amount: number;
  paymentMethod: string;
  reference: string;
  bankName: string;
  accountName: string;
  accountNumber: string;
  // Vendor/Expense specific
  vendorId?: string;
  vendorName?: string;
  expenseAccountCode?: string;
  expenseAccountName?: string;
  // Cash Advance specific
  payeeUserId?: string;
  payeeName?: string;
  // Workflow
  createdBy: string;
  createdByName: string;
  verifierId: string;
  verifierName: string;
  status: PaymentRequestStatus;
  createdDate: string;
  verifiedDate?: string;
};

export const initialPaymentRequests: PaymentRequest[] = [
  {
    id: "PR-001",
    type: "vendor-expense",
    description: "Office supplies for Q1 2026",
    amount: 35000,
    paymentMethod: "bank-transfer",
    reference: "INV-2026-0045",
    bankName: "First Bank",
    accountName: "Global Supplies Ltd.",
    accountNumber: "2011234567",
    vendorId: "V-1003",
    vendorName: "Global Supplies Ltd.",
    createdBy: "USR-001",
    createdByName: "Aisha Bello",
    verifierId: "USR-005",
    verifierName: "Damilola Adesanya",
    status: "pending-verification",
    createdDate: "2026-03-10",
  },
  {
    id: "PR-002",
    type: "cash-advance",
    description: "Travel advance for conference attendance",
    amount: 150000,
    paymentMethod: "bank-transfer",
    reference: "",
    bankName: "GTBank",
    accountName: "Damilola Adesanya",
    accountNumber: "0234567890",
    payeeUserId: "USR-005",
    payeeName: "Damilola Adesanya",
    createdBy: "USR-001",
    createdByName: "Aisha Bello",
    verifierId: "USR-010",
    verifierName: "George Mensah",
    status: "pending-verification",
    createdDate: "2026-03-11",
  },
  {
    id: "PR-003",
    type: "vendor-expense",
    description: "IT support and software license renewal",
    amount: 85000,
    paymentMethod: "bank-transfer",
    reference: "TPS-2026-112",
    bankName: "Access Bank",
    accountName: "TechPoint Solutions Ltd.",
    accountNumber: "0098765432",
    vendorId: "V-1028",
    vendorName: "TechPoint Solutions",
    createdBy: "USR-005",
    createdByName: "Damilola Adesanya",
    verifierId: "USR-001",
    verifierName: "Aisha Bello",
    status: "verified",
    createdDate: "2026-03-08",
    verifiedDate: "2026-03-09",
  },
  {
    id: "PR-004",
    type: "cash-advance",
    description: "Petty cash replenishment for office",
    amount: 50000,
    paymentMethod: "cash",
    reference: "",
    bankName: "Zenith Bank",
    accountName: "George Mensah",
    accountNumber: "1098765432",
    payeeUserId: "USR-010",
    payeeName: "George Mensah",
    createdBy: "USR-005",
    createdByName: "Damilola Adesanya",
    verifierId: "USR-001",
    verifierName: "Aisha Bello",
    status: "pending-verification",
    createdDate: "2026-03-12",
  },
];

export function getPendingPaymentRequestCount(userId?: string): number {
  return initialPaymentRequests.filter(
    (r) => r.status === "pending-verification" && (!userId || r.verifierId === userId)
  ).length;
}
