
import React, { useState, useMemo, useEffect } from "react";
import { Table, TableHeader, TableBody, TableHead, TableRow, TableCell } from "@/shared/ui/table";
import { Button } from "@/shared/ui/button";
import { exportToCsv } from "@/shared/utils/exportCsv";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { useReportingPeriod } from "@/portals/staff/context/ReportingPeriodContext";
import { formatAmount } from "@/shared/utils/formatAmount";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationNext,
  PaginationPrevious,
} from "@/shared/ui/pagination";

// Unified filter class
const filterInputClass =
  "h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50";

type LedgerTableProps = {
  data: any[]; // Generic - for Savings, Target, Credit, Payables
  idKey: string; // e.g. "memberId" or "vendorId"
  nameKey: string; // e.g. "fullName" or "vendorName"
  accountNumberKey: string;
  rowLink: (row: any) => string;
  /** When provided, clicking a row calls this instead of navigating to rowLink. */
  onRowSelect?: (row: any) => void;
  detailTitle: string;
};

export default function LedgerTable({
  data,
  idKey,
  nameKey,
  accountNumberKey,
  rowLink,
  onRowSelect,
  detailTitle,
}: LedgerTableProps) {
  const navigate = useNavigate();
  const { startDate, endDate } = useReportingPeriod();
  const startKey = format(startDate, "yyyy-MM-dd");
  const endKey = format(endDate, "yyyy-MM-dd");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  // Filter data by name/id string and by the global reporting period. The
  // balance is the closing balance at the period end, including all movement
  // before the period (B/F), not just the visible rows.
  const filtered = useMemo(() => {
    return data
      .filter((entry) => {
        // Quick search by name or ID
        const idMatch = entry[idKey]?.toLowerCase().includes(search.toLowerCase());
        const nameMatch = entry[nameKey]?.toLowerCase().includes(search.toLowerCase());
        return idMatch || nameMatch;
      })
      .map((entry) => {
        const openingRow = entry.transactions.find((tx: any) => tx.lineId === "opening");
        const dated = entry.transactions.filter((tx: any) => /^\d{4}-\d{2}-\d{2}/.test(tx.date));
        const before = dated.filter((tx: any) => tx.date < startKey);
        const inPeriod = dated.filter((tx: any) => tx.date >= startKey && tx.date <= endKey);
        const openingAtStart = before.length
          ? Number(before[before.length - 1].balance) || 0
          : Number(openingRow?.balance) || 0;
        const debits = inPeriod.reduce((sum: number, tx: any) => sum + (Number(tx.debit) || 0), 0);
        const credits = inPeriod.reduce((sum: number, tx: any) => sum + (Number(tx.credit) || 0), 0);
        const closing = inPeriod.length
          ? Number(inPeriod[inPeriod.length - 1].balance) || 0
          : openingAtStart;
        return { ...entry, debits, credits, balance: closing, transactions: inPeriod };
      });
  }, [data, search, startKey, endKey, idKey, nameKey]);

  useEffect(() => {
    setPage(1);
  }, [search, startKey, endKey, pageSize]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const paginated = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  function handleExport() {
    exportToCsv(
      `${detailTitle.replace(/\s/g, "_").toLowerCase()}_ledger.csv`,
      filtered.map(({ transactions, ...main }) => main)
    );
  }

  return (
    <div>
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-4">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs font-semibold text-muted-foreground mb-1">Search</label>
            <input
              type="text"
              className={`w-44 ${filterInputClass}`}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Name or ID"
            />
          </div>
        </div>
        <Button size="sm" variant="outline" className="h-10" onClick={handleExport}>
          Export CSV
        </Button>
      </div>
      <div className="overflow-x-auto bg-white rounded-xl border shadow">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{idKey === "vendorId" ? "Vendor ID" : "Member ID"}</TableHead>
              <TableHead>{idKey === "vendorId" ? "Vendor Name" : "Full Name"}</TableHead>
              <TableHead>Account Number</TableHead>
              <TableHead>Debits</TableHead>
              <TableHead>Credits</TableHead>
              <TableHead>Balance</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                  No results found.
                </TableCell>
              </TableRow>
            )}
            {paginated.map((entry) => (
              <TableRow
                key={entry[idKey]}
                className="hover:bg-accent/30 transition cursor-pointer"
                onClick={() => (onRowSelect ? onRowSelect(entry) : navigate(rowLink(entry)))}
                tabIndex={0}
                aria-label={`View ${detailTitle} for ${entry[nameKey]}`}
              >
                <TableCell>{entry[idKey]}</TableCell>
                <TableCell>{entry[nameKey]}</TableCell>
                <TableCell>{entry[accountNumberKey]}</TableCell>
                <TableCell>{formatAmount(entry.debits)}</TableCell>
                <TableCell>{formatAmount(entry.credits)}</TableCell>
                <TableCell>{formatAmount(entry.balance)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <div className="mt-4 flex flex-col items-center justify-between gap-3 sm:flex-row">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span>
            Showing {filtered.length === 0 ? 0 : (safePage - 1) * pageSize + 1}
            –{Math.min(safePage * pageSize, filtered.length)} of {filtered.length}
          </span>
          <select
            className="h-8 rounded-md border border-input bg-background px-2 text-xs"
            value={pageSize}
            onChange={(e) => setPageSize(Number(e.target.value))}
            aria-label="Rows per page"
          >
            {[20, 50, 100].map((size) => <option key={size} value={size}>{size} / page</option>)}
          </select>
        </div>
        <Pagination className="mx-0 w-auto">
          <PaginationContent>
            <PaginationItem>
              <PaginationPrevious
                onClick={() => setPage((value) => Math.max(1, value - 1))}
                aria-disabled={safePage === 1}
                className={safePage === 1 ? "pointer-events-none opacity-50" : "cursor-pointer"}
              />
            </PaginationItem>
            <PaginationItem>
              <span className="px-3 py-1 text-sm">{safePage} / {pageCount}</span>
            </PaginationItem>
            <PaginationItem>
              <PaginationNext
                onClick={() => setPage((value) => Math.min(pageCount, value + 1))}
                aria-disabled={safePage === pageCount}
                className={safePage === pageCount ? "pointer-events-none opacity-50" : "cursor-pointer"}
              />
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      </div>
    </div>
  );
}
