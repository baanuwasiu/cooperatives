import { apiRequest } from "@/shared/lib/api";

export type SoftwareBillingMode = "annual" | "usage";

export type SoftwareAccountRef = {
  id: string;
  code: string;
  name: string;
};

export type SoftwareBankAccount = {
  bank_name: string;
  account_name: string;
  account_number: string;
};

export type SoftwareBillingConfig = {
  id: number;
  billing_mode: SoftwareBillingMode;
  usage_rate: string;
  charge_loans: boolean;
  charge_credit_sales: boolean;
  charge_direct_purchases: boolean;
  license_reference: string;
  license_start_date: string | null;
  license_end_date: string | null;
  annual_fee: string;
  license_notes: string;
  licensor_name: string;
  licensor_contact_name: string;
  licensor_email: string;
  licensor_phone: string;
  licensor_address: string;
  bank_accounts: SoftwareBankAccount[];
  expense_account: SoftwareAccountRef | null;
  payable_account: SoftwareAccountRef | null;
  updated_at: string;
};

export type SoftwareUsageChargeRow = {
  id: string;
  request_id: string;
  request_reference: string | null;
  source_type: string;
  source_date: string;
  base_amount: string;
  rate: string;
  fee_amount: string;
  billing_period: string;
  journal_entry_no: string | null;
  created_at: string;
};

export type SoftwareLicenseChargeRow = {
  id: string;
  invoice_no: string;
  invoice_date: string;
  period_start: string;
  period_end: string;
  amount: string;
  description: string;
  journal_entry_no: string | null;
  recorded_by: string | null;
  created_at: string;
};

export type SoftwarePaymentRow = {
  id: string;
  payment_no: string;
  payee_name: string;
  amount: string;
  status: string;
  purpose: string;
  payment_date: string | null;
  paid_at: string | null;
  request_reference: string | null;
  journal_entry_no: string | null;
};

export type SoftwareLedgerRow = {
  id: string;
  date: string;
  entry_no: string;
  description: string;
  account_name: string;
  debit: string;
  credit: string;
  source: string | null;
};

export type SoftwareBillingSummary = {
  config: SoftwareBillingConfig;
  balances: {
    expense: string;
    payable: string;
    paid_software_payments: string;
    pending_software_payments: string;
  };
  totals: {
    usage_charges: string;
    current_month_usage_charges: string;
    annual_charges: string;
  };
  usage_charges: SoftwareUsageChargeRow[];
  annual_charges: SoftwareLicenseChargeRow[];
  payments: SoftwarePaymentRow[];
  ledger: SoftwareLedgerRow[];
};

export type SoftwareBillingConfigPatch = Partial<
  Pick<
    SoftwareBillingConfig,
    | "billing_mode"
    | "usage_rate"
    | "charge_loans"
    | "charge_credit_sales"
    | "charge_direct_purchases"
    | "license_reference"
    | "license_start_date"
    | "license_end_date"
    | "annual_fee"
    | "license_notes"
    | "licensor_name"
    | "licensor_contact_name"
    | "licensor_email"
    | "licensor_phone"
    | "licensor_address"
    | "bank_accounts"
  >
>;

export async function getSoftwareBillingConfig(): Promise<SoftwareBillingConfig> {
  return apiRequest<SoftwareBillingConfig>("/v1/software-billing/config/");
}

export async function updateSoftwareBillingConfig(
  patch: SoftwareBillingConfigPatch,
): Promise<SoftwareBillingConfig> {
  return apiRequest<SoftwareBillingConfig>("/v1/software-billing/config/", {
    method: "PATCH",
    body: patch,
  });
}

export async function getSoftwareBillingSummary(): Promise<SoftwareBillingSummary> {
  return apiRequest<SoftwareBillingSummary>("/v1/software-billing/summary/");
}

export async function recordSoftwareLicenseCharge(input: {
  invoice_no: string;
  invoice_date: string;
  period_start: string;
  period_end: string;
  amount: number;
  description?: string;
}): Promise<{ ok: boolean; id: string; journal_entry_no: string | null }> {
  return apiRequest("/v1/software-billing/license-charges/", {
    method: "POST",
    body: input,
  });
}
