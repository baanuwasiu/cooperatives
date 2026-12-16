import { supabase } from "@/shared/integrations/supabase/client";

export type SalaryTranche = { label: string; day: number };

export const DEFAULT_SALARY_TRANCHES: SalaryTranche[] = [
  { label: "First", day: 5 },
  { label: "Second", day: 23 },
];

export function salaryTranchesFromSettings(settings: AppSettings | null | undefined): SalaryTranche[] {
  const rows = settings?.salary_tranches;
  if (!Array.isArray(rows) || rows.length === 0) return [];
  return rows
    .map((row, index) => ({
      label: String(row?.label || `Tranche ${index + 1}`).trim() || `Tranche ${index + 1}`,
      day: Number(row?.day) || index + 1,
    }))
    .slice(0, 2);
}

export type AppSettings = {
  organisation_name: string;
  organisation_full_name: string;
  sales_phone: string | null;
  sales_email: string | null;
  loans_phone: string | null;
  loans_email: string | null;
  admin_phone: string | null;
  admin_email: string | null;
  registration_fee: number;
  withdrawal_flat_fee: number;
  withdrawal_percent_fee: number;
  deduction_threshold: number;
  allow_multiple_active_loans: boolean;
  account_code_prefix: string;
  /**
   * Account Code Format (Accounting settings). Persisted so the format is
   * organisation-wide rather than per-browser — it decides how the chart is
   * seeded, so two admins must not see different layouts.
   * Shape: { categoryDigits, subcategoryDigits, accountDigits }.
   */
  account_code_format: { categoryDigits: number; subcategoryDigits: number; accountDigits: number } | null;
  period_locked_until: string | null;
  receiving_bank: string | null;
  receiving_account_number: string | null;
  receiving_account_name: string | null;
  receiving_bank_account_id: string | null;
  logo_url: string | null;
  public_shopping_enabled: boolean;
  member_shopping_enabled: boolean;
  credit_purchase_months: number | null;
  salary_tranches: SalaryTranche[] | null;
  updated_at: string;

};

// Whitelist of column names allowed through updateAppSettings. Prevents a stray
// key on client state from being sent as a PATCH field (which produces
// "Could not find the 'X' column..." schema-cache errors).
const ALLOWED_KEYS: (keyof AppSettings)[] = [
  "organisation_name",
  "organisation_full_name",
  "sales_phone",
  "sales_email",
  "loans_phone",
  "loans_email",
  "admin_phone",
  "admin_email",
  "registration_fee",
  "withdrawal_flat_fee",
  "withdrawal_percent_fee",
  "deduction_threshold",
  "allow_multiple_active_loans",
  "account_code_prefix",
  "account_code_format",
  "period_locked_until",
  "receiving_bank",
  "receiving_account_number",
  "receiving_account_name",
  "receiving_bank_account_id",
  "logo_url",
  "public_shopping_enabled",
  "member_shopping_enabled",
  "credit_purchase_months",
  "salary_tranches",
];



export async function getAppSettings(): Promise<AppSettings> {
  const { data, error } = await supabase
    .from("app_settings")
    .select("*")
    // `singleton`, not `id`. On Supabase this table's `id` was a boolean defaulting to
    // true; on the Django schema `id` is a BigAutoField and `singleton` is the guard
    // column. Filtering on `id=true` happened to coerce to id=1 and match, but that is
    // luck rather than correctness — it breaks the moment the row is not id 1.
    .eq("singleton", true)
    .maybeSingle();
  if (error) throw error;
  const row = (data ?? {}) as any;
  // Provide safe defaults for optional/newer columns.
  if (row.public_shopping_enabled == null) row.public_shopping_enabled = true;
  if (row.member_shopping_enabled == null) row.member_shopping_enabled = true;
  if (row.credit_purchase_months == null) row.credit_purchase_months = 3;
  if (!Array.isArray(row.salary_tranches)) row.salary_tranches = [];
  return row as AppSettings;
}

export async function updateAppSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  const clean: Record<string, unknown> = {};
  for (const k of ALLOWED_KEYS) {
    if (k in patch) clean[k] = (patch as any)[k];
  }
  const { data, error } = await supabase
    .from("app_settings")
    .update(clean as any)
    .eq("singleton", true)
    .select("*")
    .single();
  if (error) throw error;
  return data as unknown as AppSettings;
}
