import { supabase } from "@/shared/integrations/supabase/client";
import { fetchPostedTotals } from "@/shared/services/postedTotals";

export type MetricValue = {
  value: number;
  count?: number;
  hasData: boolean;
};

export type DashboardMetrics = {
  activeMembers: MetricValue;
  cashAndEquivalents: MetricValue;
  monthlyRecoveries: MetricValue;
  regularLoans: MetricValue;
  specialLoans: MetricValue;
  ramLoans: MetricValue;
  creditSales: MetricValue;
  accountPayables: MetricValue;
  income: MetricValue;
  expenses: MetricValue;
};

type AccountRow = {
  id: string;
  code: string;
  name: string;
  opening_balance: string | number | null;
  linked_ledger_type: string | null;
  subcategory_id: string;
};

type CategoryRow = {
  id: string;
  code: string;
  name: string;
  normal_side: string;
};

type SubcategoryRow = {
  id: string;
  code: string;
  name: string;
  category_id: string;
};

export type AccountBalance = {
  id: string;
  code: string;
  name: string;
  linkedLedgerType: string | null;
  subcategoryCode: string;
  subcategoryName: string;
  categoryCode: string;
  categoryName: string;
  normalSide: "Debit" | "Credit";
  openingBalance: number;
  debit: number;
  credit: number;
  /** Signed balance in the account's normal direction. */
  balance: number;
};

const empty: MetricValue = { value: 0, hasData: false };

async function countActiveMembers(): Promise<MetricValue> {
  const { count, error } = await supabase
    .from("members")
    .select("id", { count: "exact", head: true })
    .eq("status", "Active");
  if (error) return empty;
  return { value: count ?? 0, count: count ?? 0, hasData: (count ?? 0) > 0 };
}

/**
 * Every active account, with its opening balance and posted movements folded into
 * one signed balance. This is the staff-side equivalent of the member balance
 * service, but it deliberately includes organisation accounts (Cash Book, etc.).
 */
export async function fetchAccountBalances(): Promise<AccountBalance[]> {
  const [
    { data: accountRows, error },
    { data: categoryRows },
    { data: subRows },
  ] = await Promise.all([
    supabase
      .from("accounts")
      .select(
        "id,code,name,opening_balance,linked_ledger_type,subcategory_id",
      )
      .eq("is_active", true),
    supabase.from("account_categories").select("id,code,name,normal_side"),
    supabase
      .from("account_subcategories")
      .select("id,code,name,category_id"),
  ]);

  if (error) throw error;
  const accounts = (accountRows ?? []) as AccountRow[];
  if (accounts.length === 0) return [];

  const categoryById = new Map<string, CategoryRow>(
    ((categoryRows ?? []) as CategoryRow[]).map((category) => [
      category.id,
      category,
    ]),
  );
  const subcategoryById = new Map<string, SubcategoryRow>(
    ((subRows ?? []) as SubcategoryRow[]).map((subcategory) => [
      subcategory.id,
      subcategory,
    ]),
  );

  const totals = await fetchPostedTotals(accounts.map((account) => account.id));
  const totalById = new Map(
    totals.map((total) => [
      total.account_id,
      {
        debit: Number(total.debit ?? 0),
        credit: Number(total.credit ?? 0),
      },
    ]),
  );

  return accounts.flatMap((account) => {
    const subcategory = subcategoryById.get(account.subcategory_id);
    const category = subcategory
      ? categoryById.get(subcategory.category_id)
      : undefined;
    if (!subcategory || !category) return [];

    const posted = totalById.get(account.id) ?? { debit: 0, credit: 0 };
    const opening = Number(account.opening_balance ?? 0);
    const normalSide = category.normal_side === "Credit" ? "Credit" : "Debit";
    const balance =
      normalSide === "Debit"
        ? opening + posted.debit - posted.credit
        : opening + posted.credit - posted.debit;

    return [
      {
        id: account.id,
        code: account.code,
        name: account.name,
        linkedLedgerType: account.linked_ledger_type,
        subcategoryCode: String(subcategory.code ?? ""),
        subcategoryName: subcategory.name,
        categoryCode: String(category.code ?? ""),
        categoryName: category.name,
        normalSide,
        openingBalance: opening,
        debit: posted.debit,
        credit: posted.credit,
        balance,
      },
    ];
  });
}

function metricFor(
  balances: AccountBalance[],
  predicate: (account: AccountBalance) => boolean,
): MetricValue {
  const matching = balances.filter(predicate);
  return {
    value: matching.reduce((sum, account) => sum + account.balance, 0),
    count: matching.length,
    hasData: matching.length > 0,
  };
}

const subName = (account: AccountBalance) =>
  account.subcategoryName.trim().toLowerCase();

const isCashAndEquivalent = (account: AccountBalance) =>
  account.subcategoryCode === "104" ||
  subName(account) === "cash and cash equivalent";

const isRegularLoans = (account: AccountBalance) =>
  account.subcategoryCode === "101" ||
  account.linkedLedgerType === "regular_loans" ||
  subName(account) === "regular loans";

const isSpecialLoans = (account: AccountBalance) =>
  account.subcategoryCode === "102" ||
  account.linkedLedgerType === "special_loans" ||
  subName(account) === "special loans";

const isRamLoans = (account: AccountBalance) =>
  account.subcategoryCode === "103" ||
  account.linkedLedgerType === "ram_loans" ||
  subName(account) === "ram loans";

const isCreditSales = (account: AccountBalance) =>
  account.subcategoryCode === "105" ||
  account.linkedLedgerType === "credit_sales" ||
  subName(account) === "regular purchase" ||
  subName(account) === "credit sales";

const isAccountPayables = (account: AccountBalance) =>
  account.subcategoryCode === "203" ||
  account.linkedLedgerType === "account_payables" ||
  subName(account) === "account payables";

const isIncome = (account: AccountBalance) =>
  account.categoryCode === "4" || /revenue|income/i.test(account.categoryName);

const isExpenses = (account: AccountBalance) =>
  account.categoryCode === "5" || /expense/i.test(account.categoryName);

async function pendingCreditSalesDelta(balances: AccountBalance[]): Promise<number> {
  const accounts = balances.filter(isCreditSales);
  if (accounts.length === 0) return 0;
  const totals = await fetchPostedTotals(
    accounts.map((account) => account.id),
    { includePending: true },
  );
  const allById = new Map(totals.map((total) => [total.account_id, total]));
  return accounts.reduce((sum, account) => {
    const all = allById.get(account.id);
    if (!all) return sum;
    const allNet = Number(all.debit ?? 0) - Number(all.credit ?? 0);
    const postedNet = account.debit - account.credit;
    return sum + (allNet - postedNet);
  }, 0);
}

async function monthlyRecoveries(): Promise<MetricValue> {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();

  const { data: batches, error } = await supabase
    .from("recovery_batches")
    .select("id")
    .gte("created_at", start);
  if (error || !batches || batches.length === 0) return empty;

  const batchIds = (batches as any[]).map((batch) => batch.id);
  const { data: lines, error: linesErr } = await supabase
    .from("recovery_lines")
    .select("recovered_amount")
    .in("batch_id", batchIds);
  if (linesErr || !lines) return empty;

  const total = (lines as any[]).reduce(
    (sum, line) => sum + Number(line.recovered_amount ?? 0),
    0,
  );
  return { value: total, hasData: lines.length > 0 };
}

export async function getDashboardMetrics(): Promise<DashboardMetrics> {
  const [activeMembers, monthly, balances] = await Promise.all([
    countActiveMembers(),
    monthlyRecoveries(),
    fetchAccountBalances().catch(() => [] as AccountBalance[]),
  ]);

  // Credit-sale approval journals start as PendingApproval. Operational staff
  // still expect the receivable to appear on the dashboard immediately, so add
  // those pending debits to the posted account balance for this one metric.
  const creditSales = metricFor(balances, isCreditSales);
  const pendingCreditSalesValue = await pendingCreditSalesDelta(balances).catch(() => 0);
  if (pendingCreditSalesValue !== 0) {
    creditSales.value += pendingCreditSalesValue;
    creditSales.hasData = true;
  }

  return {
    activeMembers,
    cashAndEquivalents: metricFor(balances, isCashAndEquivalent),
    monthlyRecoveries: monthly,
    regularLoans: metricFor(balances, isRegularLoans),
    specialLoans: metricFor(balances, isSpecialLoans),
    ramLoans: metricFor(balances, isRamLoans),
    creditSales,
    accountPayables: metricFor(balances, isAccountPayables),
    income: metricFor(balances, isIncome),
    expenses: metricFor(balances, isExpenses),
  };
}
