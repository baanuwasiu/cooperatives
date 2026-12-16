import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
  TableFooter,
} from "@/shared/ui/table";
import { Button } from "@/shared/ui/button";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationNext,
  PaginationPrevious,
} from "@/shared/ui/pagination";
import { Download, Pencil, Search } from "lucide-react";
import { format, parseISO } from "date-fns";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import { formatAmount } from "@/shared/utils/formatAmount";
import { exportToCsv } from "@/shared/utils/exportCsv";
import { toast } from "@/shared/hooks/use-toast";
import html2pdf from "html2pdf.js";
import { useReportingPeriod } from "@/portals/staff/context/ReportingPeriodContext";

type LedgerStatementProps = {
  transactions: any[];
  title: string;
  actions?: React.ReactNode;
  onEditTransaction?: (tx: any) => void;
  hideHeader?: boolean;
  showTotals?: boolean;
};

export default function LedgerStatement({
  transactions: initialTxns,
  title,
  actions,
  onEditTransaction,
  hideHeader = false,
  showTotals = false,
}: LedgerStatementProps) {
  const { startDate, endDate, label: periodLabel } = useReportingPeriod();
  const startKey = format(startDate, "yyyy-MM-dd");
  const endKey = format(endDate, "yyyy-MM-dd");
  const [txns, setTxns] = useState<any[]>(initialTxns);
  const [particular, setParticular] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const tableRef = useRef<HTMLTableElement>(null);

  useEffect(() => {
    setTxns(initialTxns);
  }, [initialTxns]);

  // Fold all movement before the period into a B/F row, so the running
  // balance is correct even when the period starts after the account opened.
  const filtered = useMemo(() => {
    const openingRow = txns.find((tx) => tx.lineId === "opening");
    const dated = txns.filter((tx) => /^\d{4}-\d{2}-\d{2}/.test(tx.date));
    const before = dated.filter((tx) => tx.date < startKey);
    const inPeriod = dated.filter((tx) => tx.date >= startKey && tx.date <= endKey);
    const openingAtStart = before.length
      ? Number(before[before.length - 1].balance) || 0
      : Number(openingRow?.balance) || 0;

    let result: any[] = [...inPeriod];
    if (openingAtStart !== 0 || inPeriod.length > 0) {
      result = [
        {
          date: startKey,
          particular: "Balance B/F",
          debit: 0,
          credit: 0,
          balance: openingAtStart,
          entryId: "",
          entryNo: "",
          lineId: "bf",
        },
        ...inPeriod,
      ];
    }
    result = result.reverse();
    if (particular) {
      result = result.filter((tx) =>
        String(tx.particular ?? "").toLowerCase().includes(particular.toLowerCase())
      );
    }
    return result;
  }, [txns, startKey, endKey, particular]);

  useEffect(() => {
    setCurrentPage(1);
  }, [startKey, endKey, particular, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const paginatedData = filtered.slice(startIndex, startIndex + pageSize);

  function handleExport(type: "csv" | "pdf") {
    if (filtered.length === 0) {
      toast({ title: "No data to export", variant: "destructive" });
      return;
    }
    const filenameBase = `${title.replace(/\s+/g, "_").toLowerCase()}_${format(new Date(), "yyyyMMdd_HHmmss")}`;
    if (type === "csv") {
      exportToCsv(`${filenameBase}.csv`, filtered.map((tx) => ({
        date: tx.date,
        particular: tx.particular,
        debit: tx.debit,
        credit: tx.credit,
        balance: tx.balance,
        reference: tx.entryNo,
      })));
      return;
    }
    if (!tableRef.current) return;
    const pdfContent = document.createElement("div");
    const heading = document.createElement("h3");
    heading.textContent = title;
    heading.style.marginBottom = "10px";
    pdfContent.appendChild(heading);
    pdfContent.appendChild(tableRef.current.cloneNode(true));
    html2pdf().from(pdfContent).set({
      margin: 10,
      filename: `${filenameBase}.pdf`,
      image: { type: "jpeg", quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true },
      jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
    }).save();
    toast({ title: "PDF Exported", description: "Statement downloaded as PDF." });
  }

  return (
    <div className="space-y-4">
      {!hideHeader && (
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-foreground">{title}</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">Period: {periodLabel}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" className="h-9 gap-1.5" onClick={() => handleExport("csv")} disabled={filtered.length === 0}>
            <Download className="h-3.5 w-3.5" /> CSV
          </Button>
          <Button variant="outline" size="sm" className="h-9 gap-1.5" onClick={() => handleExport("pdf")} disabled={filtered.length === 0}>
            <Download className="h-3.5 w-3.5" /> PDF
          </Button>
        </div>
      </div>
      )}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="w-full max-w-xs">
          <label className="mb-1 block text-xs font-semibold text-muted-foreground">Search Particular</label>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 pl-10 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              value={particular}
              onChange={(event) => setParticular(event.target.value)}
              placeholder="Search transactions..."
            />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Rows</span>
          <Select value={pageSize.toString()} onValueChange={(value) => setPageSize(Number(value))}>
            <SelectTrigger className="h-9 w-20">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[10, 20, 50].map((size) => <SelectItem key={size} value={String(size)}>{size}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border bg-white shadow-sm">
        <Table ref={tableRef}>
          <TableHeader className="bg-primary">
            <TableRow>
              <TableHead className="w-[120px] !text-primary-foreground">Date</TableHead>
              <TableHead className="!text-primary-foreground">Particular</TableHead>
              <TableHead className="text-right !text-primary-foreground">Debit</TableHead>
              <TableHead className="text-right !text-primary-foreground">Credit</TableHead>
              <TableHead className="text-right !text-primary-foreground">Balance</TableHead>
              {onEditTransaction && <TableHead className="w-12 text-center !text-primary-foreground">Edit</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {paginatedData.length === 0 ? (
              <TableRow>
                <TableCell colSpan={onEditTransaction ? 6 : 5} className="py-8 text-center text-muted-foreground">
                  No transactions for this period.
                </TableCell>
              </TableRow>
            ) : (
              paginatedData.map((tx) => (
                <TableRow key={tx.lineId || `${tx.date}-${tx.particular}`} className={tx.isReversal ? "bg-amber-50/50" : ""}>
                  <TableCell className="text-sm font-medium">{format(parseISO(tx.date), "MMM d, yyyy")}</TableCell>
                  <TableCell className="text-sm">{tx.particular}</TableCell>
                  <TableCell className="text-right text-sm">{formatAmount(tx.debit)}</TableCell>
                  <TableCell className="text-right text-sm">{formatAmount(tx.credit)}</TableCell>
                  <TableCell className="text-right text-sm font-semibold">{formatAmount(tx.balance)}</TableCell>
                  {onEditTransaction && (
                    <TableCell className="text-center">
                      {tx.entryId && tx.lineId && !["bf", "opening"].includes(String(tx.lineId)) && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          title="Edit date and narration"
                          onClick={() => onEditTransaction(tx)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </TableCell>
                  )}
                </TableRow>
              ))
            )}
          </TableBody>
          {showTotals && filtered.length > 0 && (
            <TableFooter className="bg-muted/50">
              <TableRow>
                <TableCell colSpan={2} className="font-semibold">Totals</TableCell>
                <TableCell className="text-right font-mono font-semibold">
                  {formatAmount(filtered.reduce((sum, tx) => sum + Number(tx.debit || 0), 0))}
                </TableCell>
                <TableCell className="text-right font-mono font-semibold">
                  {formatAmount(filtered.reduce((sum, tx) => sum + Number(tx.credit || 0), 0))}
                </TableCell>
                <TableCell className="text-right font-mono font-semibold">
                  {formatAmount(filtered[0]?.balance ?? 0)}
                </TableCell>
                {onEditTransaction && <TableCell />}
              </TableRow>
            </TableFooter>
          )}
        </Table>
      </div>

      <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
        <p className="text-xs text-muted-foreground">
          Showing {filtered.length === 0 ? 0 : startIndex + 1}–{Math.min(startIndex + pageSize, filtered.length)} of {filtered.length}
        </p>
        <Pagination className="mx-0 w-auto">
          <PaginationContent>
            <PaginationItem>
              <PaginationPrevious
                onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                className={safePage === 1 ? "pointer-events-none opacity-50" : "cursor-pointer"}
              />
            </PaginationItem>
            <PaginationItem>
              <span className="px-3 py-1 text-sm">{safePage} / {totalPages}</span>
            </PaginationItem>
            <PaginationItem>
              <PaginationNext
                onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))}
                className={safePage === totalPages ? "pointer-events-none opacity-50" : "cursor-pointer"}
              />
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      </div>

      {actions && (
        <div className="border-t pt-4">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Ledger Actions</p>
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        </div>
      )}
    </div>
  );
}
