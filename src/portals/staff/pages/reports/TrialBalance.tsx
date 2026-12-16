import { useEffect, useMemo, useRef, useState } from "react";
import { format } from "date-fns";
import { ChevronDown, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import {
  useAccounts,
  type AccountCategory,
  type BalanceType,
} from "@/portals/staff/context/AccountsContext";
import { useReportingPeriod } from "@/portals/staff/context/ReportingPeriodContext";
import { formatAmount } from "@/shared/utils/formatAmount";
import { exportToCsv } from "@/shared/utils/exportCsv";
import { exportReportPdf } from "@/shared/utils/exportReportPdf";
import ReportShell from "@/portals/staff/components/reports/ReportShell";
import AccountStatementSheet, {
  type StatementAccount,
} from "@/portals/staff/components/accounts/AccountStatementSheet";
import { Input } from "@/shared/ui/input";
import {
  Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow,
} from "@/shared/ui/table";

const CATEGORY_TYPE: Record<string, string> = {
  Asset: "Asset",
  Liability: "Liability",
  Equity: "Equity",
  Income: "Revenue",
  Expense: "Expenditure",
};

type TrialRow = {
  key: string;
  accountId: string | null;
  code: string;
  name: string;
  type: string;
  normalBalance: BalanceType;
  opening: number;
  debit: number;
  credit: number;
  closing: number;
};

type TrialGroup = {
  key: string;
  label: string;
  rows: TrialRow[];
  totals: { opening: number; debit: number; credit: number; closing: number };
};

function displayAmount(value: number) {
  if (Math.abs(value) < 0.005) return "–";
  return value < 0 ? `(${formatAmount(Math.abs(value))})` : formatAmount(value);
}

function typeForCategory(category: AccountCategory) {
  return CATEGORY_TYPE[category._kind ?? ""] ?? category.label;
}

function totalsFor(rows: TrialRow[]) {
  return rows.reduce(
    (sum, row) => ({
      opening: sum.opening + row.opening,
      debit: sum.debit + row.debit,
      credit: sum.credit + row.credit,
      closing: sum.closing + row.closing,
    }),
    { opening: 0, debit: 0, credit: 0, closing: 0 },
  );
}

export default function TrialBalance() {
  const { config, getAccountTransactions, refresh } = useAccounts();
  const { startDate, endDate, label } = useReportingPeriod();

  useEffect(() => { void refresh(); }, [refresh]);
  const [search, setSearch] = useState("");
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());
  const [statementAccount, setStatementAccount] = useState<StatementAccount | null>(null);
  const reportRef = useRef<HTMLDivElement>(null);

  const reportData = useMemo(() => {
    const startMs = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate()).getTime();
    const endMs = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate(), 23, 59, 59, 999).getTime();
    const groups: TrialGroup[] = [];

    for (const category of config.categories) {
      const type = typeForCategory(category);
      const rows: TrialRow[] = [];

      for (const subcategory of category.subcategories) {
        for (const account of subcategory.accounts) {
          let opening = 0;
          let debit = 0;
          let credit = 0;
          for (const transaction of getAccountTransactions(account.code)) {
            const timestamp = new Date(transaction.date).getTime();
            if (timestamp < startMs) {
              opening += transaction.debit - transaction.credit;
            } else if (timestamp <= endMs) {
              debit += transaction.debit;
              credit += transaction.credit;
            }
          }
          const closing = opening + debit - credit;
          if (
            Math.abs(opening) < 0.005
            && Math.abs(debit) < 0.005
            && Math.abs(credit) < 0.005
            && Math.abs(closing) < 0.005
          ) {
            continue;
          }
          rows.push({
            key: `${category.slug}-${subcategory.slug}-${account.code}`,
            accountId: account._id ?? null,
            code: account.code,
            name: account.name,
            type,
            normalBalance: category.normalBalance,
            opening,
            debit,
            credit,
            closing,
          });
        }
      }

      if (rows.length > 0) {
        rows.sort((a, b) => a.code.localeCompare(b.code));
        groups.push({
          key: category.slug,
          label: type,
          rows,
          totals: totalsFor(rows),
        });
      }
    }
    return groups;
  }, [config, getAccountTransactions, startDate, endDate]);

  const visibleGroups = useMemo(() => {
    const query = search.trim().toLowerCase();
    return reportData
      .map((group) => {
        const rows = query
          ? group.rows.filter((row) =>
              `${row.code} ${row.name} ${row.type}`.toLowerCase().includes(query),
            )
          : group.rows;
        return rows.length ? { ...group, rows, totals: totalsFor(rows) } : null;
      })
      .filter(Boolean) as TrialGroup[];
  }, [reportData, search]);

  const visibleRows = useMemo(
    () => visibleGroups.flatMap((group) => group.rows),
    [visibleGroups],
  );
  const totals = useMemo(() => totalsFor(visibleRows), [visibleRows]);

  // Searching should reveal the matching leaf accounts even if their type
  // group was collapsed.
  useEffect(() => {
    const query = search.trim().toLowerCase();
    if (!query) return;
    setExpandedGroups(new Set(
      reportData
        .filter((group) => group.rows.some((row) =>
          `${row.code} ${row.name} ${row.type}`.toLowerCase().includes(query),
        ))
        .map((group) => group.key),
    ));
  }, [search, reportData]);

  function toggleGroup(key: string) {
    setExpandedGroups((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function handleExportCsv() {
    exportToCsv(
      `trial-balance-${format(startDate, "yyyy-MM-dd")}-to-${format(endDate, "yyyy-MM-dd")}.csv`,
      visibleRows.map((row) => ({
        "GL Code": row.code,
        Account: row.name,
        Type: row.type,
        Opening: row.opening,
        Debit: row.debit,
        Credit: row.credit,
        Closing: row.closing,
      })),
    );
  }

  async function handleExportPdf() {
    const previousExpanded = new Set(expandedGroups);
    // A PDF must contain the full account list, not whatever groups happen to
    // be expanded on screen. Expand the visible groups before cloning the DOM,
    // then restore the user's view after the export finishes.
    setExpandedGroups(new Set(visibleGroups.map((group) => group.key)));
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    });
    try {
      await exportReportPdf({
        element: reportRef.current,
        title: "Trial Balance",
        subtitle: `${label} · amounts in Naira`,
        filename: `trial-balance-${format(startDate, "yyyy-MM-dd")}-to-${format(endDate, "yyyy-MM-dd")}.pdf`,
        orientation: "landscape",
      });
      toast.success("Trial Balance PDF exported");
    } catch (error: any) {
      toast.error("PDF export failed", { description: error?.message });
    } finally {
      setExpandedGroups(previousExpanded);
    }
  }

  return (
    <>
      <ReportShell
        title="Trial Balance"
        subtitle={`${label} · amounts in Naira`}
        exportDisabled={visibleRows.length === 0}
        onExportCsv={handleExportCsv}
        onExportPdf={() => void handleExportPdf()}
        actions={
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search code, account or type…"
            aria-label="Search the trial balance"
            className="h-9 w-64 bg-muted/40"
          />
        }
        ref={reportRef}
      >
        <div className="overflow-x-auto rounded-sm border border-border bg-card">
          <Table>
            <TableHeader className="[&_tr]:border-b [&_tr]:bg-secondary">
              <TableRow className="bg-secondary hover:bg-secondary">
                <TableHead className="h-9 w-[110px] !bg-transparent px-3 text-[11px] font-semibold uppercase tracking-wide !text-secondary-foreground">GL Code</TableHead>
                <TableHead className="h-9 !bg-transparent px-3 text-[11px] font-semibold uppercase tracking-wide !text-secondary-foreground">Account</TableHead>
                <TableHead className="h-9 !bg-transparent px-3 text-[11px] font-semibold uppercase tracking-wide !text-secondary-foreground">Type</TableHead>
                <TableHead className="h-9 !bg-transparent px-3 text-right text-[11px] font-semibold uppercase tracking-wide !text-secondary-foreground">Opening</TableHead>
                <TableHead className="h-9 !bg-transparent px-3 text-right text-[11px] font-semibold uppercase tracking-wide !text-secondary-foreground">Debit</TableHead>
                <TableHead className="h-9 !bg-transparent px-3 text-right text-[11px] font-semibold uppercase tracking-wide !text-secondary-foreground">Credit</TableHead>
                <TableHead className="h-9 !bg-transparent px-3 text-right text-[11px] font-semibold uppercase tracking-wide !text-secondary-foreground">Closing</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibleGroups.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-10 text-center text-sm text-muted-foreground">
                    No accounts have activity in the selected period.
                  </TableCell>
                </TableRow>
              ) : visibleGroups.map((group) => {
                const isExpanded = expandedGroups.has(group.key);
                return [
                  <TableRow
                    key={`group-${group.key}`}
                    className="cursor-pointer border-b border-border bg-secondary/50 font-semibold hover:bg-secondary/70 even:bg-secondary/50"
                    onClick={() => toggleGroup(group.key)}
                    aria-expanded={isExpanded}
                  >
                    <TableCell className="px-3 py-1.5" />
                    <TableCell className="px-3 py-1.5">
                      <span className="flex items-center gap-1.5 text-sm">
                        {isExpanded
                          ? <ChevronDown className="h-4 w-4 text-muted-foreground" />
                          : <ChevronRight className="h-4 w-4 text-muted-foreground" />}
                        {group.label.toUpperCase()}
                      </span>
                    </TableCell>
                    <TableCell className="px-3 py-1.5 text-xs font-normal text-muted-foreground">
                      {group.rows.length} account{group.rows.length === 1 ? "" : "s"}
                    </TableCell>
                    <TableCell className="px-3 py-1.5 text-right font-mono text-xs">{displayAmount(group.totals.opening)}</TableCell>
                    <TableCell className="px-3 py-1.5 text-right font-mono text-xs">{displayAmount(group.totals.debit)}</TableCell>
                    <TableCell className="px-3 py-1.5 text-right font-mono text-xs">{displayAmount(group.totals.credit)}</TableCell>
                    <TableCell className="px-3 py-1.5 text-right font-mono text-xs">{displayAmount(group.totals.closing)}</TableCell>
                  </TableRow>,
                  ...(isExpanded ? group.rows.map((row) => (
                    <TableRow
                      key={row.key}
                      className="cursor-pointer border-b border-border even:bg-transparent hover:bg-muted/60"
                      onClick={() => {
                        if (row.accountId) {
                          setStatementAccount({
                            id: row.accountId,
                            code: row.code,
                            name: row.name,
                            normalSide: row.normalBalance === "credit" ? "Credit" : "Debit",
                          });
                        }
                      }}
                    >
                      <TableCell className="px-3 py-1.5">
                        <button
                          type="button"
                          className="font-mono text-xs text-primary hover:underline"
                          onClick={(event) => {
                            event.stopPropagation();
                            if (row.accountId) {
                              setStatementAccount({
                                id: row.accountId,
                                code: row.code,
                                name: row.name,
                                normalSide: row.normalBalance === "credit" ? "Credit" : "Debit",
                              });
                            }
                          }}
                        >
                          {row.code}
                        </button>
                      </TableCell>
                      <TableCell className="px-3 py-1.5 text-sm pl-10">{row.name}</TableCell>
                      <TableCell className="px-3 py-1.5 text-sm">{row.type}</TableCell>
                      <TableCell className="px-3 py-1.5 text-right font-mono text-xs">{displayAmount(row.opening)}</TableCell>
                      <TableCell className="px-3 py-1.5 text-right font-mono text-xs">{displayAmount(row.debit)}</TableCell>
                      <TableCell className="px-3 py-1.5 text-right font-mono text-xs">{displayAmount(row.credit)}</TableCell>
                      <TableCell className="px-3 py-1.5 text-right font-mono text-xs">{displayAmount(row.closing)}</TableCell>
                    </TableRow>
                  )) : []),
                ];
              })}
            </TableBody>
            <TableFooter className="bg-secondary/70 font-semibold">
              <TableRow className="bg-secondary/70 hover:bg-secondary/70">
                <TableCell colSpan={3} className="px-3 py-1.5 text-sm">Totals</TableCell>
                <TableCell className="px-3 py-1.5 text-right font-mono text-xs">{displayAmount(totals.opening)}</TableCell>
                <TableCell className="px-3 py-1.5 text-right font-mono text-xs">{displayAmount(totals.debit)}</TableCell>
                <TableCell className="px-3 py-1.5 text-right font-mono text-xs">{displayAmount(totals.credit)}</TableCell>
                <TableCell className="px-3 py-1.5 text-right font-mono text-xs">{displayAmount(totals.closing)}</TableCell>
              </TableRow>
            </TableFooter>
          </Table>
        </div>
      </ReportShell>

      <AccountStatementSheet
        account={statementAccount}
        onClose={() => setStatementAccount(null)}
      />
    </>
  );
}
