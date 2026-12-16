import type { CategoryKind, NormalSide } from "@/shared/services/accounts";

export type SeedAccount = { name: string; description?: string };
export type SeedSubcategory = {
  name: string;
  accounts: SeedAccount[];
  /** Fixed code suffix — set for ledger-derived subcategories only. */
  prefix?: number;
  /** Set on subcategories generated from the Ledger Configuration. Not user-editable. */
  ledgerTypeId?: string;
  /** Marker: this subcategory is member-provisioned (no leaf accounts seeded). */
  memberProvisioned?: boolean;
};
export type SeedCategory = {
  name: string;
  kind: CategoryKind;
  normalSide: NormalSide;
  /** 1-based category prefix used to build codes */
  prefix: number;
  subcategories: SeedSubcategory[];
};

/**
 * The compulsory chart of accounts — exactly the structure the society requires.
 * Nothing else is seeded: any other account is created on the Accounts page.
 *
 * Member ledger sub-categories (Loans, Purchases, Savings, Payables) are NOT
 * listed here — they come from the Ledger Configuration and keep the codes
 * already recorded in `ledger_type_map`.
 */
export const DEFAULT_CHART: SeedCategory[] = [
  {
    name: "Assets",
    kind: "Asset",
    normalSide: "Debit",
    prefix: 1,
    subcategories: [
      { name: "Cash and Cash Equivalent", accounts: [
        { name: "Cash Book", description: "Organisation's main bank/current account — every cash flow posts here." },
      ]},
      { name: "Other Receivables", accounts: [] },
      { name: "Inventory", accounts: [
        { name: "Stock Inventory", description: "Goods held for sale, carried at cost." },
      ]},
    ],
  },
  {
    name: "Liabilities",
    kind: "Liability",
    normalSide: "Credit",
    prefix: 2,
    subcategories: [
      { name: "Deposits", accounts: [] },
      { name: "Payment Holding", accounts: [
        { name: "Payment Holding", description: "Cleared when loan payouts are marked paid." },
      ]},
      { name: "Liability Holding", accounts: [
        { name: "Suspense" },
        { name: "Retained Profit" },
      ]},
    ],
  },
  {
    name: "Fund",
    kind: "Equity",
    normalSide: "Credit",
    prefix: 3,
    subcategories: [
      { name: "Accumulated Funds", accounts: [
        { name: "Accumulated Funds" },
      ]},
      { name: "Proposed Dividend", accounts: [
        { name: "Proposed Dividend" },
      ]},
    ],
  },
  {
    name: "Revenue",
    kind: "Income",
    normalSide: "Credit",
    prefix: 4,
    subcategories: [
      { name: "Profits on Loans", accounts: [
        { name: "Profit on Loans" },
      ]},
      { name: "Sales Profit", accounts: [
        { name: "Sales Profit" },
      ]},
      { name: "Other Income", accounts: [
        { name: "Other Income" },
      ]},
    ],
  },
  {
    name: "Expense",
    kind: "Expense",
    normalSide: "Debit",
    prefix: 5,
    subcategories: [
      { name: "Administrative Expense", accounts: [
        { name: "Salaries" },
        { name: "Stationery" },
        { name: "Rent" },
        { name: "Depreciation" },
        { name: "Meeting Expenses" },
      ]},
      { name: "Bank Charges", accounts: [
        { name: "Bank Charges" },
      ]},
    ],
  },
];

/**
 * Canonical mapping from `${ledgerCategorySlug}/${ledgerTypeSlug}` to the
 * `ledger_type` identifier stored in `public.ledger_type_map`. Unknown
 * combinations fall back to `${categorySlug}_${typeSlug}` (sanitised).
 */
export const KNOWN_LEDGER_TYPE_IDS: Record<string, string> = {
  "savings/monthly": "monthly_savings",
  "savings/target": "target_savings",
  "loans/regular": "regular_loans",
  "loans/special": "special_loans",
  "loans/ram": "ram_loans",
  "loans/admin": "admin_loans",
  "loans/administrator": "admin_loans",
  "credit-sales/default": "credit_sales",
  "purchases/regular": "credit_sales",
  "payables/default": "account_payables",
};

export function resolveLedgerTypeId(categorySlug: string, typeSlug: string): string {
  const key = `${categorySlug}/${typeSlug}`;
  if (KNOWN_LEDGER_TYPE_IDS[key]) return KNOWN_LEDGER_TYPE_IDS[key];
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  return `${norm(categorySlug)}_${norm(typeSlug)}`;
}
