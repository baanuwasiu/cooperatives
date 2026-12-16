export type DirectDepositRequest = {
  id: string;
  memberId: string;
  staffId: string;
  fullName: string;
  phone: string;
  location: string;
  depositDate: string;
  amount: number;
  purpose: string;
  depositTo: "monthly-savings" | "special-deposit";
  bankReference: string;
  bankName: string;
  requestDate: string;
  status: "pending" | "confirmed" | "rejected";
  remarks: string;
};

export const initialDirectDepositRequests: DirectDepositRequest[] = [
  {
    id: "DD-001",
    memberId: "MEM-001",
    staffId: "0421",
    fullName: "Chinedu Okeke",
    phone: "08012345678",
    location: "Lagos",
    depositDate: "2026-03-05",
    amount: 150000,
    purpose: "Loan repayment — Regular Loan balance discharge",
    depositTo: "monthly-savings",
    bankReference: "TRF/2026/030512345",
    bankName: "First Bank of Nigeria",
    requestDate: "2026-03-06",
    status: "pending",
    remarks: "",
  },
  {
    id: "DD-002",
    memberId: "MEM-003",
    staffId: "0210",
    fullName: "Emeka Nwankwo",
    phone: "08045678901",
    location: "Port Harcourt",
    depositDate: "2026-03-01",
    amount: 75000,
    purpose: "Special deposit for end-of-year dividend qualification",
    depositTo: "special-deposit",
    bankReference: "TRF/2026/030178901",
    bankName: "Zenith Bank",
    requestDate: "2026-03-02",
    status: "pending",
    remarks: "",
  },
  {
    id: "DD-003",
    memberId: "MEM-005",
    staffId: "0155",
    fullName: "Musa Abdullahi",
    phone: "08089012345",
    location: "Kano",
    depositDate: "2026-02-28",
    amount: 200000,
    purpose: "Credit sales obligation — full settlement of CS-005",
    depositTo: "monthly-savings",
    bankReference: "TRF/2026/022845678",
    bankName: "UBA",
    requestDate: "2026-02-28",
    status: "confirmed",
    remarks: "Deposit verified. Journal passed: DR Bank, CR Member Savings.",
  },
  {
    id: "DD-004",
    memberId: "MEM-002",
    staffId: "0533",
    fullName: "Fatima Yusuf",
    phone: "08023456789",
    location: "Abuja",
    depositDate: "2026-02-20",
    amount: 50000,
    purpose: "Top-up monthly savings ahead of target date",
    depositTo: "monthly-savings",
    bankReference: "TRF/2026/022067890",
    bankName: "GTBank",
    requestDate: "2026-02-21",
    status: "pending",
    remarks: "",
  },
  {
    id: "DD-005",
    memberId: "MEM-004",
    staffId: "0789",
    fullName: "Blessing Adeyemi",
    phone: "08067890123",
    location: "Ibadan",
    depositDate: "2026-02-15",
    amount: 100000,
    purpose: "Special deposit contribution",
    depositTo: "special-deposit",
    bankReference: "TRF/2026/021512345",
    bankName: "Access Bank",
    requestDate: "2026-02-16",
    status: "rejected",
    remarks: "Bank reference could not be verified. Please provide a valid transfer receipt.",
  },
  {
    id: "DD-006",
    memberId: "MEM-001",
    staffId: "0421",
    fullName: "Chinedu Okeke",
    phone: "08012345678",
    location: "Lagos",
    depositDate: "2026-03-08",
    amount: 300000,
    purpose: "Partial loan repayment — Special Loan",
    depositTo: "monthly-savings",
    bankReference: "TRF/2026/030898765",
    bankName: "First Bank of Nigeria",
    requestDate: "2026-03-08",
    status: "pending",
    remarks: "",
  },
];

export function getPendingDirectDepositCount(
  requests: DirectDepositRequest[] = initialDirectDepositRequests
): number {
  return requests.filter((r) => r.status === "pending").length;
}
