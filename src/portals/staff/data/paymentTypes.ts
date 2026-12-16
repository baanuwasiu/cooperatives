export type PaymentTypeRequirements = {
  /** Payment is made to a registered vendor/supplier. */
  vendor: boolean;
  /** Payment is made to a member (e.g. cash advance). Any member, not only admins. */
  member: boolean;
  /** An expense account must be picked at payment time. */
  expenseAccount: boolean;
};

export type PaymentTypeConfig = {
  id: string;
  label: string;
  description: string;
  requires: PaymentTypeRequirements;
  /** Optional default source-of-funds (bank/cash) account for this type. */
  defaultCreditAccountCode: string;
  /** Optional default debit account — most types choose this at payment time. */
  defaultDebitAccountCode: string;
  isActive: boolean;
  /** Built-in types cannot be deleted, only deactivated/renamed. */
  isBuiltIn?: boolean;
};

const STORAGE_KEY = "payment-types-config";

export const DEFAULT_PAYMENT_TYPES: PaymentTypeConfig[] = [
  {
    id: "vendor",
    label: "Vendor",
    description: "Payment to a vendor or supplier for goods supplied or services rendered.",
    requires: { vendor: true, member: false, expenseAccount: false },
    defaultCreditAccountCode: "",
    defaultDebitAccountCode: "",
    isActive: true,
    isBuiltIn: true,
  },
  {
    id: "expense",
    label: "Expense",
    description: "Direct expense payment. Debits the expense account chosen at payment time.",
    requires: { vendor: false, member: false, expenseAccount: true },
    defaultCreditAccountCode: "",
    defaultDebitAccountCode: "",
    isActive: true,
    isBuiltIn: true,
  },
  {
    id: "cash-advance",
    label: "Cash Advance",
    description: "Advance issued to any member. Debits the Cash Advance account.",
    requires: { vendor: false, member: true, expenseAccount: false },
    defaultCreditAccountCode: "",
    defaultDebitAccountCode: "",
    isActive: true,
    isBuiltIn: true,
  },
  {
    id: "software",
    label: "Software",
    description: "Software licensing and related third-party renewal costs. Debits the Software Licensing Payable account.",
    requires: { vendor: false, member: false, expenseAccount: false },
    defaultCreditAccountCode: "",
    defaultDebitAccountCode: "",
    isActive: true,
    isBuiltIn: true,
  },
];

/** Upgrades configs saved under the old single debit/credit shape. */
function migrate(raw: any): PaymentTypeConfig[] | null {
  if (!Array.isArray(raw)) return null;
  const migrated = raw.map((t: any): PaymentTypeConfig => {
    if (t && t.requires) return t as PaymentTypeConfig;
    return {
      id: t?.id ?? `pt-${Math.random().toString(36).slice(2, 8)}`,
      label: t?.label ?? "Payment",
      description: t?.description ?? "",
      requires: {
        vendor: !!t?.requiresVendor,
        member: !!t?.requiresPayee,
        expenseAccount: !t?.requiresVendor && !t?.requiresPayee,
      },
      defaultCreditAccountCode: t?.creditAccountCode ?? "",
      defaultDebitAccountCode: t?.debitAccountCode ?? "",
      isActive: t?.isActive !== false,
    };
  });
  // Ensure the built-in payment types always exist.
  for (const builtIn of DEFAULT_PAYMENT_TYPES) {
    if (!migrated.some((t) => t.id === builtIn.id)) migrated.push({ ...builtIn });
  }
  return migrated.filter((t) => t.id !== "vendor-expense" || !migrated.some((x) => x.id === "vendor"));
}

export function getPaymentTypes(): PaymentTypeConfig[] {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const migrated = migrate(JSON.parse(stored));
      if (migrated) return migrated;
    }
  } catch {}
  return DEFAULT_PAYMENT_TYPES;
}

export function savePaymentTypes(types: PaymentTypeConfig[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(types));
}
