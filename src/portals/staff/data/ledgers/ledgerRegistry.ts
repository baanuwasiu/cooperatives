import { monthlySavingsLedger } from "./monthlySavingsLedger";
import { targetSavingsLedger } from "./targetSavingsLedger";
import { regularLoansLedger } from "./regularLoansLedger";
import { specialLoansLedger } from "./specialLoansLedger";
import { ramLoansLedger } from "./ramLoansLedger";

import { creditSalesLedger } from "./creditSalesLedger";
import { accountPayablesLedger } from "./accountPayablesLedger";

// Registry mapping "category/type" → data array
const registry: Record<string, any[]> = {
  "savings/monthly": monthlySavingsLedger,
  "savings/target": targetSavingsLedger,
  "loans/regular": regularLoansLedger,
  "loans/special": specialLoansLedger,
  "loans/ram": ramLoansLedger,
  
  "credit-sales/default": creditSalesLedger,
  "payables/default": accountPayablesLedger,
};

export function getLedgerData(category: string, type: string): any[] {
  return registry[`${category}/${type}`] || [];
}

export function registerLedgerData(category: string, type: string, data: any[]) {
  registry[`${category}/${type}`] = data;
}

export function getLedgerTitle(category: string, type: string): string {
  const titles: Record<string, string> = {
    "savings/monthly": "Monthly Savings Ledger",
    "savings/target": "Target Savings Ledger",
    "loans/regular": "Regular Loans Ledger",
    "loans/special": "Special Loans Ledger",
    "loans/ram": "RAM Loans Ledger",
    
    "credit-sales/default": "Credit Sales Ledger",
    "payables/default": "Account Payables Ledger",
  };
  return titles[`${category}/${type}`] || `${type.charAt(0).toUpperCase() + type.slice(1)} Ledger`;
}
