// Typed contracts the Django REST API must implement.
// This file is the source of truth for the backend serializer shapes.
// Keep it in sync with src/data/* mock shapes during the cutover period.

// ---------- Auth ----------

export type LoginRequest = {
  // 4-digit staff ID for members; admin usernames for staff.
  identifier: string;
  password: string;
};

export type TokenPair = {
  access: string;
  refresh: string;
};

export type AuthenticatedUser = {
  id: string;
  staffId: string;
  fullName: string;
  email: string | null;
  roles: AppRole[];
};

export type AppRole = "admin" | "auditor" | "accountant" | "store" | "shop" | "member";

// ---------- Members ----------

export type MemberStatus = "Active" | "Suspended";

export type MemberDTO = {
  id: string;
  memberId: string; // 4-digit staff ID (formatted, e.g. "0421")
  fullName: string;
  imageUrl: string | null;
  email: string | null;
  telephone: string;
  location: string;
  address: string;
  dob: string; // YYYY-MM-DD
  gender: string;
  registrationDate: string;
  status: MemberStatus;
  nextOfKin: { name: string; relationship: string; phone: string };
  deductionInstructions: {
    tranche1: { enabled: boolean; amount: string };
    tranche2: { enabled: boolean; amount: string };
  };
  balances: {
    monthlySavings: string;
    targetSavings: string;
    outstandingLoans: string;
    creditSales: string;
  };
};

// ---------- Ledgers ----------

export type LedgerCategory = "savings" | "loans" | "credit-sales" | "payables";
export type LedgerType =
  | "monthly"
  | "target"
  | "regular"
  | "special"
  | "ram"
  | "admin"
  | "default";

export type LedgerAccountDTO = {
  id: string;
  memberId: string;
  fullName: string;
  accountNumber: string;
  category: LedgerCategory;
  type: LedgerType;
  debits: string;
  credits: string;
  balance: string;
};

export type LedgerTransactionDTO = {
  id: string;
  accountId: string;
  date: string; // YYYY-MM-DD
  particular: string;
  debit: string;
  credit: string;
  balance: string;
};

// ---------- Pagination ----------

export type Paginated<T> = {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
};
