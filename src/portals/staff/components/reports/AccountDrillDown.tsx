import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/shared/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import { Pencil, RotateCcw } from "lucide-react";
import { formatAmount } from "@/shared/utils/formatAmount";
import type { AccountTransaction } from "@/portals/staff/context/AccountsContext";

interface AccountDrillDownProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accountCode: string;
  accountName: string;
  normalBalance: "debit" | "credit";
  transactions: AccountTransaction[];
  startDate?: Date;
  endDate?: Date;
}

export default function AccountDrillDown({
  open,
  onOpenChange,
  accountCode,
  accountName,
  normalBalance,
  transactions,
  startDate,
  endDate,
}: AccountDrillDownProps) {
  // Compute B/F from lines strictly before startDate
  const bf = transactions.reduce(
    (acc, t) => {
      const d = new Date(t.date);
      if (startDate && d < startDate) {
        acc.debit += t.debit;
        acc.credit += t.credit;
      }
      return acc;
    },
    { debit: 0, credit: 0 }
  );
  const bfNet = bf.debit - bf.credit;

  // Filter by date range if provided
  const filtered = transactions.filter((t) => {
    const d = new Date(t.date);
    if (startDate && d < startDate) return false;
    if (endDate && d > endDate) return false;
    return true;
  });

  let runningBalance = bfNet;
  const totalDebit = filtered.reduce((s, t) => s + t.debit, 0);
  const totalCredit = filtered.reduce((s, t) => s + t.credit, 0);


  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="sm:max-w-2xl w-full overflow-y-auto">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <span className="font-mono text-sm">{accountCode}</span> — {accountName}
          </SheetTitle>
          <SheetDescription>
            <Badge variant="outline" className="capitalize">{normalBalance} balance</Badge>
            {startDate && endDate && (
              <span className="ml-2 text-xs">
                {startDate.toLocaleDateString()} – {endDate.toLocaleDateString()}
              </span>
            )}
          </SheetDescription>
        </SheetHeader>
        <div className="mt-4">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50 hover:bg-muted/50">
                <TableHead className="w-[100px] text-muted-foreground">Date</TableHead>
                <TableHead className="text-muted-foreground">Description</TableHead>
                <TableHead className="text-right text-muted-foreground">Debit</TableHead>
                <TableHead className="text-right text-muted-foreground">Credit</TableHead>
                <TableHead className="text-right text-muted-foreground">Balance</TableHead>
                <TableHead className="text-center text-muted-foreground w-[100px]">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(bf.debit > 0 || bf.credit > 0) && (
                <TableRow className="bg-muted/20 font-medium">
                  <TableCell className="text-sm">{startDate ? startDate.toLocaleDateString() : "—"}</TableCell>
                  <TableCell className="text-sm italic">Brought forward</TableCell>
                  <TableCell className="text-right text-sm">{bf.debit > 0 ? formatAmount(bf.debit) : "—"}</TableCell>
                  <TableCell className="text-right text-sm">{bf.credit > 0 ? formatAmount(bf.credit) : "—"}</TableCell>
                  <TableCell className="text-right text-sm">{formatAmount(Math.abs(bfNet))}{bfNet < 0 ? " Cr" : ""}</TableCell>
                  <TableCell />
                </TableRow>
              )}
              {filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                    No transactions for this period.
                  </TableCell>
                </TableRow>
              ) : (

                filtered.map((txn) => {
                  runningBalance += txn.debit - txn.credit;
                  const isReversed = (txn as any).status === "Reversed" || (txn as any).isReversed;
                  const isReversal = (txn as any).isReversal || String((txn as any).description ?? "").startsWith("REVERSAL");
                  return (
                    <TableRow
                      key={txn.id}
                      className={`transition ${isReversal ? "bg-amber-50/50" : "hover:bg-accent/40"}`}
                    >
                      <TableCell className="font-medium text-sm">{txn.date}</TableCell>
                      <TableCell className="text-sm">{txn.description}</TableCell>
                      <TableCell className="text-right text-sm">{txn.debit > 0 ? formatAmount(txn.debit) : "—"}</TableCell>
                      <TableCell className="text-right text-sm">{txn.credit > 0 ? formatAmount(txn.credit) : "—"}</TableCell>
                      <TableCell className="text-right font-semibold text-sm">{formatAmount(Math.abs(runningBalance))}</TableCell>
                      <TableCell className="text-center">
                        {isReversal || isReversed ? (
                          <span className="text-xs text-muted-foreground italic">
                            {isReversed ? "Reversed" : "Reversal"}
                          </span>
                        ) : (
                          <div className="flex items-center justify-center gap-1">
                            <Button size="sm" variant="ghost" className="h-7 w-7 p-0" title="Edit">
                              <Pencil size={14} />
                            </Button>
                            <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-destructive hover:text-destructive" title="Reverse">
                              <RotateCcw size={14} />
                            </Button>
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
              {filtered.length > 0 && (
                <TableRow className="bg-muted/30 font-semibold hover:bg-muted/30">
                  <TableCell colSpan={2} className="text-sm">Totals</TableCell>
                  <TableCell className="text-right text-sm">{formatAmount(totalDebit)}</TableCell>
                  <TableCell className="text-right text-sm">{formatAmount(totalCredit)}</TableCell>
                  <TableCell className="text-right text-sm">{formatAmount(Math.abs(totalDebit - totalCredit))}</TableCell>
                  <TableCell />
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </SheetContent>
    </Sheet>
  );
}
