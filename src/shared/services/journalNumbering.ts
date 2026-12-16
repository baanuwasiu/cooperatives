/**
 * Journal numbering components.
 *
 * Every journal entry number carries a prefix that identifies what produced it,
 * so the kind of entry is obvious at a glance: `REG-2026-001`, `WDL-2026-014`, …
 * Sequences run per prefix, per year.
 */

export type JournalSource =
  | "general"
  | "registration"
  | "opening-balance"
  | "withdrawal"
  | "payment"
  | "recovery"
  | "bank-reconciliation"
  | "sales"
  | "loan"
  | "liquidation"
  | "conversion"
  | "reversal"
  | "membership-exit"
  | "offset"
  | "goods-receipt"
  | "stock-adjustment"
  | "deposit"
  | "dividend"
  | "dividend-reversal"
  | "software-fee"
  | "software-license";

export const JOURNAL_SOURCE_PREFIX: Record<JournalSource, string> = {
  general: "GJ",
  registration: "REG",
  "opening-balance": "OB",
  withdrawal: "WDL",
  payment: "PMT",
  recovery: "REC",
  "bank-reconciliation": "BRC",
  sales: "SAL",
  loan: "LN",
  liquidation: "LQD",
  conversion: "CNV",
  reversal: "REV",
  "membership-exit": "MEM",
  offset: "OFF",
  "goods-receipt": "GRN",
  "stock-adjustment": "ADJ",
  deposit: "DEP",
  dividend: "DIV",
  "dividend-reversal": "DVR",
  "software-fee": "SWF",
  "software-license": "SWL",
};

export const JOURNAL_SOURCE_LABEL: Record<JournalSource, string> = {
  general: "General",
  registration: "Registration",
  "opening-balance": "Opening Balance",
  withdrawal: "Withdrawal",
  payment: "Payment",
  recovery: "Recovery",
  "bank-reconciliation": "Bank Reconciliation",
  sales: "Sales",
  loan: "Loan",
  liquidation: "Liquidation",
  conversion: "Conversion",
  reversal: "Reversal",
  "membership-exit": "Membership Exit",
  offset: "Balance Offset",
  "goods-receipt": "Goods Receipt",
  "stock-adjustment": "Stock Adjustment",
  deposit: "Deposit",
  dividend: "Dividend",
  "dividend-reversal": "Dividend Reversal",
  "software-fee": "Software Usage",
  "software-license": "Software Licence",
};

const BADGE_CLASS: Record<JournalSource, string> = {
  general: "bg-muted text-foreground",
  registration: "bg-emerald-100 text-emerald-800",
  "opening-balance": "bg-slate-200 text-slate-800",
  withdrawal: "bg-rose-100 text-rose-800",
  payment: "bg-amber-100 text-amber-900",
  recovery: "bg-sky-100 text-sky-800",
  "bank-reconciliation": "bg-orange-100 text-orange-900",
  sales: "bg-violet-100 text-violet-800",
  loan: "bg-indigo-100 text-indigo-800",
  liquidation: "bg-orange-100 text-orange-900",
  conversion: "bg-teal-100 text-teal-800",
  reversal: "bg-red-100 text-red-800",
  "membership-exit": "bg-rose-100 text-rose-800",
  offset: "bg-cyan-100 text-cyan-800",
  "goods-receipt": "bg-lime-100 text-lime-800",
  "stock-adjustment": "bg-amber-100 text-amber-900",
  deposit: "bg-emerald-100 text-emerald-800",
  dividend: "bg-fuchsia-100 text-fuchsia-800",
  "dividend-reversal": "bg-red-100 text-red-800",
  "software-fee": "bg-teal-100 text-teal-800",
  "software-license": "bg-emerald-100 text-emerald-800",
};

const PREFIX_TO_SOURCE: Record<string, JournalSource> = Object.entries(
  JOURNAL_SOURCE_PREFIX,
).reduce((acc, [source, prefix]) => {
  acc[prefix] = source as JournalSource;
  return acc;
}, {} as Record<string, JournalSource>);

/** Derive the source of an entry from its number (falls back to `general`). */
export function journalSourceFromEntryNo(entryNo?: string | null): JournalSource {
  if (!entryNo) return "general";
  const prefix = entryNo.split("-")[0]?.toUpperCase();
  return (prefix && PREFIX_TO_SOURCE[prefix]) || "general";
}

export function journalSourceLabel(entryNo?: string | null): string {
  return JOURNAL_SOURCE_LABEL[journalSourceFromEntryNo(entryNo)];
}

export function journalSourceBadgeClass(entryNo?: string | null): string {
  return BADGE_CLASS[journalSourceFromEntryNo(entryNo)];
}

/** Options for a "filter by type" control. */
export const JOURNAL_SOURCE_OPTIONS: { value: JournalSource; label: string }[] = (
  Object.keys(JOURNAL_SOURCE_LABEL) as JournalSource[]
).map((s) => ({ value: s, label: JOURNAL_SOURCE_LABEL[s] }));
