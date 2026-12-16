export type JournalEntryStatus = "draft" | "pending-approval" | "approved" | "rejected" | "posted";

export type JournalComment = {
  id: string;
  userId: string;
  userName: string;
  date: string;
  text: string;
  action?: "created" | "submitted" | "approved" | "rejected" | "redirected" | "posted" | "rolled-back" | "deleted";
};

export type JournalEntryLine = {
  accountCode: string;
  accountName: string;
  debit: number;
  credit: number;
  memo?: string;
};

export type JournalEntry = {
  id: string;
  date: string;
  reference: string;
  description: string;
  lines: JournalEntryLine[];
  status: JournalEntryStatus;
  createdBy: string;
  createdByName: string;
  assignedTo?: string;
  assignedToName?: string;
  approvedBy?: string;
  approvedByName?: string;
  createdDate: string;
  approvedDate?: string;
  totalDebit: number;
  totalCredit: number;
  notes?: string;
  comments: JournalComment[];
  /** Backend origin, e.g. "goods-receipt"; used to block unsafe deletes. */
  source?: string;
  rolledBack?: boolean;
  rollbackRef?: string;
  originalRef?: string;
};

const STORAGE_KEY = "journal-entries";

function getDefaultEntries(): JournalEntry[] {
  return [
    {
      id: "JE-001",
      date: "2025-03-01",
      reference: "JE-2025-001",
      description: "Monthly savings allocation to member savings accounts",
      lines: [
        { accountCode: "110001", accountName: "Current Account", debit: 0, credit: 320000, memo: "March savings batch" },
        { accountCode: "210001", accountName: "Member Monthly Savings", debit: 320000, credit: 0, memo: "March savings batch" },
      ],
      status: "posted",
      createdBy: "USR-001",
      createdByName: "Aisha Bello",
      approvedBy: "USR-005",
      approvedByName: "Damilola Adesanya",
      assignedTo: "USR-005",
      assignedToName: "Damilola Adesanya",
      createdDate: "2025-03-01",
      approvedDate: "2025-03-01",
      totalDebit: 320000,
      totalCredit: 320000,
      comments: [
        { id: "c1", userId: "USR-001", userName: "Aisha Bello", date: "2025-03-01", text: "Created and submitted for approval.", action: "created" },
        { id: "c2", userId: "USR-005", userName: "Damilola Adesanya", date: "2025-03-01", text: "Verified and approved.", action: "approved" },
        { id: "c3", userId: "USR-005", userName: "Damilola Adesanya", date: "2025-03-01", text: "Posted to accounts.", action: "posted" },
      ],
    },
    {
      id: "JE-002",
      date: "2025-03-05",
      reference: "JE-2025-002",
      description: "Loan disbursement — Regular Loan to Member CMS012",
      lines: [
        { accountCode: "120001", accountName: "Regular Loans Receivable", debit: 150000, credit: 0, memo: "Loan #LN-045" },
        { accountCode: "110001", accountName: "Current Account", debit: 0, credit: 150000, memo: "Loan #LN-045 disbursement" },
      ],
      status: "posted",
      createdBy: "USR-002",
      createdByName: "Bayo Ogunleye",
      approvedBy: "USR-001",
      approvedByName: "Aisha Bello",
      assignedTo: "USR-001",
      assignedToName: "Aisha Bello",
      createdDate: "2025-03-05",
      approvedDate: "2025-03-05",
      totalDebit: 150000,
      totalCredit: 150000,
      comments: [
        { id: "c4", userId: "USR-002", userName: "Bayo Ogunleye", date: "2025-03-05", text: "Submitted loan disbursement entry.", action: "submitted" },
        { id: "c5", userId: "USR-001", userName: "Aisha Bello", date: "2025-03-05", text: "Approved.", action: "approved" },
      ],
    },
    {
      id: "JE-003",
      date: "2025-03-10",
      reference: "JE-2025-003",
      description: "Office supplies and utilities payment",
      lines: [
        { accountCode: "510001", accountName: "Office Supplies", debit: 25000, credit: 0 },
        { accountCode: "510002", accountName: "Utilities Expense", debit: 18000, credit: 0 },
        { accountCode: "110001", accountName: "Current Account", debit: 0, credit: 43000, memo: "March expenses" },
      ],
      status: "approved",
      createdBy: "USR-002",
      createdByName: "Bayo Ogunleye",
      approvedBy: "USR-005",
      approvedByName: "Damilola Adesanya",
      assignedTo: "USR-005",
      assignedToName: "Damilola Adesanya",
      createdDate: "2025-03-10",
      approvedDate: "2025-03-10",
      totalDebit: 43000,
      totalCredit: 43000,
      comments: [
        { id: "c6", userId: "USR-002", userName: "Bayo Ogunleye", date: "2025-03-10", text: "Submitted for approval.", action: "submitted" },
        { id: "c7", userId: "USR-005", userName: "Damilola Adesanya", date: "2025-03-10", text: "Looks good. Approved.", action: "approved" },
      ],
    },
    {
      id: "JE-004",
      date: "2025-03-12",
      reference: "JE-2025-004",
      description: "Cash advance for procurement — George Mensah",
      lines: [
        { accountCode: "130001", accountName: "Cash Advance — Staff", debit: 75000, credit: 0, memo: "Procurement trip" },
        { accountCode: "110001", accountName: "Current Account", debit: 0, credit: 75000 },
      ],
      status: "pending-approval",
      createdBy: "USR-007",
      createdByName: "Emeka Okonkwo",
      assignedTo: "USR-001",
      assignedToName: "Aisha Bello",
      createdDate: "2025-03-12",
      totalDebit: 75000,
      totalCredit: 75000,
      comments: [
        { id: "c8", userId: "USR-007", userName: "Emeka Okonkwo", date: "2025-03-12", text: "Submitted cash advance journal for approval.", action: "submitted" },
      ],
    },
    {
      id: "JE-005",
      date: "2025-03-14",
      reference: "JE-2025-005",
      description: "Dividend allocation for Q1 2025",
      lines: [
        { accountCode: "310001", accountName: "Retained Earnings", debit: 200000, credit: 0 },
        { accountCode: "310002", accountName: "Dividends Payable", debit: 0, credit: 200000 },
      ],
      status: "draft",
      createdBy: "USR-001",
      createdByName: "Aisha Bello",
      createdDate: "2025-03-14",
      totalDebit: 200000,
      totalCredit: 200000,
      comments: [
        { id: "c9", userId: "USR-001", userName: "Aisha Bello", date: "2025-03-14", text: "Created as draft.", action: "created" },
      ],
    },
    {
      id: "JE-006",
      date: "2025-03-08",
      reference: "JE-2025-006",
      description: "Credit sales reversal — Member CMS008 returned goods",
      lines: [
        { accountCode: "410001", accountName: "Sales Revenue", debit: 35000, credit: 0, memo: "Return ref #CS-112" },
        { accountCode: "120003", accountName: "Credit Sales Receivable", debit: 0, credit: 35000, memo: "Return ref #CS-112" },
      ],
      status: "rejected",
      createdBy: "USR-002",
      createdByName: "Bayo Ogunleye",
      assignedTo: "USR-005",
      assignedToName: "Damilola Adesanya",
      createdDate: "2025-03-08",
      totalDebit: 35000,
      totalCredit: 35000,
      notes: "Rejected: Goods were not actually returned. Verify with warehouse.",
      comments: [
        { id: "c10", userId: "USR-002", userName: "Bayo Ogunleye", date: "2025-03-08", text: "Submitted reversal entry.", action: "submitted" },
        { id: "c11", userId: "USR-005", userName: "Damilola Adesanya", date: "2025-03-08", text: "Rejected: Goods were not actually returned. Verify with warehouse.", action: "rejected" },
      ],
    },
  ];
}

export function getJournalEntries(): JournalEntry[] {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored);
      // Migrate old entries without comments
      return parsed.map((e: any) => ({
        ...e,
        comments: e.comments || [],
      }));
    }
  } catch {}
  const defaults = getDefaultEntries();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(defaults));
  return defaults;
}

export function saveJournalEntries(entries: JournalEntry[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
}

export function getPendingJournalCount(userId: string): number {
  const entries = getJournalEntries();
  return entries.filter((e) => e.status === "pending-approval" && e.assignedTo === userId).length;
}
