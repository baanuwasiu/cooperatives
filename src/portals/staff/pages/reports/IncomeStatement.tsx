import { useEffect, useMemo, useRef, useState } from "react";
import { format } from "date-fns";
import { toast } from "sonner";
import { ChevronDown, ChevronRight } from "lucide-react";
import {
  useAccounts, type AccountCategory, type BalanceType,
} from "@/portals/staff/context/AccountsContext";
import { useReportingPeriod } from "@/portals/staff/context/ReportingPeriodContext";
import { formatAmount } from "@/shared/utils/formatAmount";
import { exportToCsv } from "@/shared/utils/exportCsv";
import { exportReportPdf } from "@/shared/utils/exportReportPdf";
import ReportShell from "@/portals/staff/components/reports/ReportShell";
import AccountStatementSheet, {
  type StatementAccount,
} from "@/portals/staff/components/accounts/AccountStatementSheet";

type StatementAccountRow = {
  accountId: string | null;
  code: string;
  name: string;
  amount: number;
};

type StatementItem = {
  subSlug: string;
  subLabel: string;
  catSlug: string;
  normalBalance: BalanceType;
  amount: number;
  accounts: StatementAccountRow[];
};

export default function IncomeStatement() {
  const { config, getAccountTransactions, refresh } = useAccounts();
  const { startDate, endDate, label } = useReportingPeriod();

  useEffect(() => { void refresh(); }, [refresh]);
  const [expandedSubs, setExpandedSubs] = useState<Set<string>>(new Set());
  const [statementAccount, setStatementAccount] = useState<StatementAccount | null>(null);
  const reportRef = useRef<HTMLDivElement>(null);

  const toggleSub = (key: string) => {
    setExpandedSubs((prev) => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  };

  const reportData = useMemo(() => {
    const startMs = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate()).getTime();
    const endMs = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate(), 23, 59, 59, 999).getTime();
    const revenueCategories = config.categories.filter((c) => c.statements.includes("income") && c.normalBalance === "credit");
    const expenseCategories = config.categories.filter((c) => c.statements.includes("income") && c.normalBalance === "debit");

    const calcSection = (cats: AccountCategory[]) => {
      let sectionTotal = 0;
      const items: StatementItem[] = [];

      for (const cat of cats) {
        for (const sub of cat.subcategories) {
          let subTotal = 0;
          const accts: StatementAccountRow[] = [];

          for (const acct of sub.accounts) {
            let debit = 0;
            let credit = 0;
            for (const transaction of getAccountTransactions(acct.code)) {
              const timestamp = new Date(transaction.date).getTime();
              if (timestamp < startMs || timestamp > endMs) continue;
              debit += transaction.debit;
              credit += transaction.credit;
            }
            const net = cat.normalBalance === "credit" ? credit - debit : debit - credit;
            subTotal += net;
            accts.push({
              accountId: acct._id ?? null,
              code: acct.code,
              name: acct.name,
              amount: net,
            });
          }

          if (subTotal !== 0 || accts.length > 0) {
            items.push({
              subSlug: sub.slug,
              subLabel: sub.label,
              catSlug: cat.slug,
              normalBalance: cat.normalBalance,
              amount: subTotal,
              accounts: accts,
            });
          }
          sectionTotal += subTotal;
        }
      }

      return { items, total: sectionTotal };
    };

    const revenue = calcSection(revenueCategories);
    const expenses = calcSection(expenseCategories);
    return { revenue, expenses, netIncome: revenue.total - expenses.total };
  }, [config, getAccountTransactions, startDate, endDate]);

  function handleExportCsv() {
    const rows: Record<string, string | number>[] = [];
    rows.push({ Item: "REVENUE", Amount: "" });
    reportData.revenue.items.forEach((item) =>
      item.accounts.forEach((account) =>
        rows.push({ Item: `${item.subLabel} · ${account.code} ${account.name}`, Amount: account.amount }),
      ),
    );
    rows.push({ Item: "Total Revenue", Amount: reportData.revenue.total });
    rows.push({ Item: "", Amount: "" });
    rows.push({ Item: "EXPENSES", Amount: "" });
    reportData.expenses.items.forEach((item) =>
      item.accounts.forEach((account) =>
        rows.push({ Item: `${item.subLabel} · ${account.code} ${account.name}`, Amount: account.amount }),
      ),
    );
    rows.push({ Item: "Total Expenses", Amount: reportData.expenses.total });
    rows.push({ Item: "", Amount: "" });
    rows.push({ Item: "NET INCOME (LOSS)", Amount: reportData.netIncome });
    exportToCsv(
      `income-statement-${format(startDate, "yyyy-MM-dd")}-to-${format(endDate, "yyyy-MM-dd")}.csv`,
      rows,
    );
  }

  async function handleExportPdf() {
    try {
      await exportReportPdf({
        element: reportRef.current,
        title: "Income Statement",
        subtitle: `${label} · amounts in Naira`,
        filename: `income-statement-${format(startDate, "yyyy-MM-dd")}-to-${format(endDate, "yyyy-MM-dd")}.pdf`,
      });
      toast.success("Income Statement PDF exported");
    } catch (error: any) {
      toast.error("PDF export failed", { description: error?.message });
    }
  }

  return (
    <>
      <ReportShell
        title="Income Statement"
        subtitle={`${label} · amounts in Naira`}
        onExportCsv={handleExportCsv}
        onExportPdf={() => void handleExportPdf()}
      >
        <div ref={reportRef} className="mx-auto max-w-4xl rounded-sm border border-border bg-card p-6">
          <div className="space-y-6">
            <ReportSection
              title="REVENUE"
              items={reportData.revenue.items}
              total={reportData.revenue.total}
              totalLabel="Total Revenue"
              expandedSubs={expandedSubs}
              toggleSub={toggleSub}
              onOpenStatement={setStatementAccount}
            />
            <ReportSection
              title="EXPENSES"
              items={reportData.expenses.items}
              total={reportData.expenses.total}
              totalLabel="Total Expenses"
              expandedSubs={expandedSubs}
              toggleSub={toggleSub}
              onOpenStatement={setStatementAccount}
            />
            <div className="border-t-2 border-foreground pt-2">
              <div className="flex items-center justify-between text-base font-bold">
                <span>NET INCOME {reportData.netIncome < 0 ? "(LOSS)" : ""}</span>
                <span className={reportData.netIncome < 0 ? "text-destructive" : ""}>
                  {formatAmount(Math.abs(reportData.netIncome))}
                </span>
              </div>
              <div className="mt-1 border-t-2 border-double border-foreground" />
            </div>
          </div>
        </div>
      </ReportShell>

      <AccountStatementSheet
        account={statementAccount}
        onClose={() => setStatementAccount(null)}
      />
    </>
  );
}

function ReportSection({
  title,
  items,
  total,
  totalLabel,
  expandedSubs,
  toggleSub,
  onOpenStatement,
}: {
  title: string;
  items: StatementItem[];
  total: number;
  totalLabel: string;
  expandedSubs: Set<string>;
  toggleSub: (key: string) => void;
  onOpenStatement: (account: StatementAccount | null) => void;
}) {
  return (
    <div>
      <h3 className="mb-2 text-sm font-bold uppercase tracking-wider text-muted-foreground">{title}</h3>
      <div className="space-y-0.5">
        {items.map((item) => {
          const key = `${item.catSlug}/${item.subSlug}`;
          const isExpanded = expandedSubs.has(key);
          return (
            <div key={key}>
              <div
                className="flex cursor-pointer items-center justify-between rounded-sm px-2 py-1.5 text-sm transition hover:bg-accent/40"
                onClick={() => toggleSub(key)}
              >
                <span className="flex items-center gap-1">
                  {isExpanded ? <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" /> : <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />}
                  {item.subLabel}
                </span>
                <span className="font-mono">{formatAmount(item.amount)}</span>
              </div>
              {isExpanded && item.accounts.map((account) => (
                <button
                  type="button"
                  key={account.code}
                  className="flex w-full items-center justify-between rounded-sm px-2 py-1 pl-8 text-left text-sm text-muted-foreground transition hover:bg-accent/30"
                  onClick={() => {
                    if (account.accountId) {
                      onOpenStatement({
                        id: account.accountId,
                        code: account.code,
                        name: account.name,
                        normalSide: item.normalBalance === "credit" ? "Credit" : "Debit",
                      });
                    }
                  }}
                >
                  <span className="flex items-center gap-2">
                    <span className="font-mono text-xs">{account.code}</span>
                    {account.name}
                  </span>
                  <span className="font-mono">{formatAmount(account.amount)}</span>
                </button>
              ))}
            </div>
          );
        })}
      </div>
      <div className="mt-1 flex items-center justify-between border-t px-2 pt-1 text-sm font-semibold">
        <span>{totalLabel}</span>
        <span className="font-mono">{formatAmount(total)}</span>
      </div>
    </div>
  );
}
