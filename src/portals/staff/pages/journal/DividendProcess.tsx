import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Banknote, Calculator, CheckCircle2, ChevronDown, ChevronRight, Clock, Coins, History, Loader2,
  RefreshCw, ShieldCheck, ShoppingCart, TrendingUp, Undo2, Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/shared/AuthContext";
import { listAdminUsers, type StaffUser } from "@/shared/services/staffUsers";
import {
  allocateDividend, getDividendPeriod, listDividendPeriods, previewDividend, previewDividendReversal,
  reserveDividend, reverseDividend, type DividendAllocationRow, type DividendAssessment,
  type DividendPeriod, type DividendReversalPreview,
} from "@/shared/services/dividends";
import { formatAmount } from "@/shared/utils/formatAmount";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import { Card, CardContent } from "@/shared/ui/card";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/shared/ui/select";
import {
  Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle,
} from "@/shared/ui/sheet";
import {
  Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow,
} from "@/shared/ui/table";
import {
  Pagination, PaginationContent, PaginationItem, PaginationNext, PaginationPrevious,
} from "@/shared/ui/pagination";

const PAGE_SIZE = 50;
const STATUS_TONE: Record<string, string> = {
  Assessed: "bg-slate-100 text-slate-700",
  ReservePending: "bg-amber-100 text-amber-800",
  Reserved: "bg-sky-100 text-sky-800",
  AllocationPending: "bg-purple-100 text-purple-800",
  Distributed: "bg-emerald-100 text-emerald-800",
  ReversalPending: "bg-amber-100 text-amber-800",
  Reversed: "bg-red-100 text-red-800",
};

function today() {
  return new Date().toISOString().slice(0, 10);
}

export default function DividendProcess() {
  const { user } = useAuth();
  const [periodStart, setPeriodStart] = useState(`${new Date().getFullYear()}-01-01`);
  const [periodEnd, setPeriodEnd] = useState(today());
  const [profit, setProfit] = useState("0");
  const [profitTouched, setProfitTouched] = useState(false);
  const [label, setLabel] = useState("");
  const [assessment, setAssessment] = useState<DividendAssessment | null>(null);
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<DividendPeriod[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [currentPeriod, setCurrentPeriod] = useState<DividendPeriod | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [approvers, setApprovers] = useState<StaffUser[]>([]);
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const [reserveOpen, setReserveOpen] = useState(false);
  const [reserveApprover, setReserveApprover] = useState("");
  const [reserveBusy, setReserveBusy] = useState(false);
  const [profitAmounts, setProfitAmounts] = useState<Record<string, string>>({});

  const [allocateOpen, setAllocateOpen] = useState(false);
  const [allocateApprover, setAllocateApprover] = useState("");
  const [allocateBusy, setAllocateBusy] = useState(false);

  const [reverseOpen, setReverseOpen] = useState(false);
  const [reverseTarget, setReverseTarget] = useState<DividendPeriod | null>(null);
  const [reversalPreview, setReversalPreview] = useState<DividendReversalPreview | null>(null);
  const [reversePreviewLoading, setReversePreviewLoading] = useState(false);
  const [reverseApprover, setReverseApprover] = useState("");
  const [reverseBusy, setReverseBusy] = useState(false);

  async function refreshHistory() {
    setHistoryLoading(true);
    try {
      setHistory(await listDividendPeriods());
    } catch (error: any) {
      toast.error("Could not load dividend history", { description: error.message });
    } finally {
      setHistoryLoading(false);
    }
  }

  useEffect(() => {
    void refreshHistory();
    listAdminUsers()
      .then((rows) => setApprovers(rows.filter((row) => String(row.userId) !== String(user?.id ?? ""))))
      .catch(() => setApprovers([]));
    void assess(`${new Date().getFullYear()}-01-01`, today(), "0", true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function assess(start = periodStart, end = periodEnd, shareable = profit, autoSuggest = false) {
    if (!start || !end) return toast.error("Select both period dates");
    if (start > end) return toast.error("Period start must not be after period end");
    setLoading(true);
    try {
      let next = await previewDividend({ start, end, profit: shareable || "0" });
      if (autoSuggest && !profitTouched && Number(shareable || 0) === 0 && Number(next.suggestedProfit) > 0) {
        setProfit(next.suggestedProfit);
        setProfitTouched(true);
        next = await previewDividend({ start, end, profit: next.suggestedProfit });
      }
      setAssessment(next);
      setCurrentPeriod(null);
      setPage(1);
      setExpanded(new Set());
    } catch (error: any) {
      toast.error("Could not assess period", { description: error.message });
    } finally {
      setLoading(false);
    }
  }

  const rows = assessment?.rows ?? [];
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedRows = rows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const totals = assessment?.totals;

  const profitTotal = useMemo(
    () => Object.values(profitAmounts).reduce((sum, value) => sum + (Number(value) || 0), 0),
    [profitAmounts],
  );
  const remaining = (Number(assessment?.shareableProfit ?? 0) || 0) - profitTotal;

  function openReserve() {
    if (!assessment) return;
    if (Number(assessment.totals.totalContribution) <= 0) {
      toast.error("No contributions were found for this period.");
      return;
    }
    // Start empty so each account amount is an intentional draw. The earlier
    // convenience prefill made reducing the first account look like "remaining"
    // was increasing.
    setProfitAmounts({});
    setReserveApprover("");
    setReserveOpen(true);
  }

  async function submitReserve() {
    if (!assessment || !reserveApprover) return;
    if (Math.abs(remaining) > 0.005) {
      toast.error("Profit account allocations must equal the shareable profit");
      return;
    }
    setReserveBusy(true);
    try {
      const period = await reserveDividend({
        label: label.trim() || `Dividend ${periodStart} to ${periodEnd}`,
        periodStart,
        periodEnd,
        shareableProfit: assessment.shareableProfit,
        profitSources: Object.entries(profitAmounts)
          .filter(([, amount]) => Number(amount) > 0)
          .map(([accountId, amount]) => ({ accountId, amount })),
        approverId: reserveApprover,
      });
      setCurrentPeriod(period);
      setReserveOpen(false);
      toast.success("Profit reservation journal submitted", {
        description: `${period.reserveJournal?.reference ?? "Journal"} is awaiting approval.`,
      });
      await refreshHistory();
    } catch (error: any) {
      toast.error("Could not reserve profit", { description: error.message });
    } finally {
      setReserveBusy(false);
    }
  }

  async function refreshCurrent() {
    if (!currentPeriod) return;
    try {
      const fresh = await getDividendPeriod(currentPeriod.id);
      setCurrentPeriod(fresh);
      if (fresh.rows) {
        setAssessment((prev) => prev ? {
          ...prev,
          periodStart: fresh.periodStart,
          periodEnd: fresh.periodEnd,
          shareableProfit: fresh.shareableProfit,
          rows: fresh.rows ?? [],
          totals: fresh.totals,
        } : prev);
      }
      await refreshHistory();
    } catch (error: any) {
      toast.error("Could not refresh status", { description: error.message });
    }
  }

  async function viewHistory(period: DividendPeriod) {
    try {
      const detail = await getDividendPeriod(period.id);
      setCurrentPeriod(detail);
      setAssessment((prev) => ({
        periodStart: detail.periodStart,
        periodEnd: detail.periodEnd,
        shareableProfit: detail.shareableProfit,
        suggestedProfit: prev?.suggestedProfit ?? detail.shareableProfit,
        rows: detail.rows ?? [],
        totals: detail.totals,
        profitAccounts: prev?.profitAccounts ?? [],
        proposedDividendAccount: prev?.proposedDividendAccount ?? { id: "", code: "", name: "Proposed Dividend" },
      }));
      setPeriodStart(detail.periodStart);
      setPeriodEnd(detail.periodEnd);
      setProfit(detail.shareableProfit);
      setProfitTouched(true);
      setPage(1);
      setExpanded(new Set());
    } catch (error: any) {
      toast.error("Could not load saved period", { description: error.message });
    }
  }

  async function submitAllocate() {
    if (!currentPeriod || !allocateApprover) return;
    setAllocateBusy(true);
    try {
      const period = await allocateDividend(currentPeriod.id, allocateApprover);
      setCurrentPeriod(period);
      setAllocateOpen(false);
      toast.success("Dividend allocation journal submitted", {
        description: `${period.allocationJournal?.reference ?? "Journal"} is awaiting approval.`,
      });
      await refreshHistory();
    } catch (error: any) {
      toast.error("Could not create allocation journal", { description: error.message });
    } finally {
      setAllocateBusy(false);
    }
  }

  async function openReverse(period: DividendPeriod) {
    setReverseTarget(period);
    setReversalPreview(null);
    setReverseApprover("");
    setReverseOpen(true);
    setReversePreviewLoading(true);
    try {
      setReversalPreview(await previewDividendReversal(period.id));
    } catch (error: any) {
      toast.error("Could not prepare reversal", { description: error.message });
    } finally {
      setReversePreviewLoading(false);
    }
  }

  async function submitReverse() {
    if (!reverseTarget || !reverseApprover) return;
    setReverseBusy(true);
    try {
      const period = await reverseDividend(reverseTarget.id, reverseApprover);
      setCurrentPeriod(period);
      setReverseOpen(false);
      toast.success("Dividend reversal submitted for approval", {
        description: "Both reversal journals are pending approval.",
      });
      await refreshHistory();
      if (historyOpen) {
        // Keep the history sheet open so the new ReversalPending status is visible.
      }
    } catch (error: any) {
      toast.error("Could not reverse dividend", { description: error.message });
    } finally {
      setReverseBusy(false);
    }
  }

  function toggleExpanded(memberId: string) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(memberId)) next.delete(memberId); else next.add(memberId);
      return next;
    });
  }

  const reservePosted = currentPeriod?.reserveJournal?.status === "Posted";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Dividend Process</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Assess member contributions, agree the shareable profit, then reserve and allocate it through approval journals.
          </p>
        </div>
        <Button variant="outline" onClick={() => setHistoryOpen(true)}>
          <History className="mr-1.5 h-4 w-4" /> History
        </Button>
      </div>

      <Card>
        <CardContent className="space-y-4 p-4">
          <div className="grid gap-3 md:grid-cols-4">
            <div className="space-y-1.5">
              <Label>Period Start</Label>
              <Input type="date" value={periodStart} onChange={(e) => setPeriodStart(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Period End</Label>
              <Input type="date" value={periodEnd} onChange={(e) => setPeriodEnd(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Shareable Profit (₦)</Label>
              <Input inputMode="decimal" value={profit} onChange={(e) => { setProfit(e.target.value.replace(/[^0-9.]/g, "")); setProfitTouched(true); }} />
              {assessment && (
                <button
                  type="button"
                  className="text-[11px] font-medium text-primary hover:underline"
                  onClick={() => { setProfit(assessment.suggestedProfit); setProfitTouched(true); }}
                >
                  Available period profit: ₦{formatAmount(assessment.suggestedProfit)} — use this
                </button>
              )}
            </div>
            <div className="space-y-1.5">
              <Label>Period Label</Label>
              <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. 2022 to date dividend" />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Calculator className="h-3.5 w-3.5" />
              Contribution = net savings (credits − withdrawals) + loans taken + credit purchases in the period.
            </p>
            <Button onClick={() => void assess()} disabled={loading}>
              {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
              Assess Period
            </Button>
          </div>
        </CardContent>
      </Card>

      {currentPeriod && (
        <Card className="border-primary/20 bg-primary/5">
          <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
            <div>
              <p className="text-sm font-semibold">{currentPeriod.label}</p>
              <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span className={STATUS_TONE[currentPeriod.status] ?? "bg-muted"}>{currentPeriod.status}</span>
                {currentPeriod.reserveJournal && (
                  <span>Reserve journal: <Link className="font-mono font-semibold text-primary hover:underline" to="/staff/journal/entries">{currentPeriod.reserveJournal.reference} · {currentPeriod.reserveJournal.status}</Link></span>
                )}
                {currentPeriod.allocationJournal && (
                  <span>Allocation journal: <Link className="font-mono font-semibold text-primary hover:underline" to="/staff/journal/entries">{currentPeriod.allocationJournal.reference} · {currentPeriod.allocationJournal.status}</Link></span>
                )}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => void refreshCurrent()}>
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Refresh status
              </Button>
              {reservePosted && !currentPeriod.allocationJournal && (
                <Button size="sm" onClick={() => { setAllocateApprover(""); setAllocateOpen(true); }}>
                  <Coins className="mr-1.5 h-3.5 w-3.5" /> Create Allocation Journal
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {assessment && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <SummaryCard icon={Wallet} label="Net Savings Pool" value={totals?.totalSavings} />
            <SummaryCard icon={Banknote} label="Loans Taken" value={totals?.totalLoans} />
            <SummaryCard icon={ShoppingCart} label="Credit Purchases" value={totals?.totalPurchases} />
            <SummaryCard icon={TrendingUp} label="Total Contribution" value={totals?.totalContribution} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <SummaryCard icon={Coins} label="Shareable Profit" value={totals?.shareableProfit} highlighted />
            <SummaryCard icon={CheckCircle2} label="Total Dividend Earnings" value={totals?.totalEarnings} highlighted />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold">Payable Table</h2>
              <p className="text-xs text-muted-foreground">
                {periodStart} to {periodEnd} · {rows.length} members
              </p>
            </div>
            {!currentPeriod && (
              <Button onClick={openReserve} disabled={Number(totals?.totalContribution ?? 0) <= 0}>
                <ShieldCheck className="mr-1.5 h-4 w-4" /> Reserve Profit for Dividend
              </Button>
            )}
          </div>

          <div className="overflow-hidden rounded-lg border bg-card">
            <Table>
              <TableHeader>
                <TableRow className="bg-primary">
                  <TableHead className="w-10 !text-primary-foreground" />
                  <TableHead className="!text-primary-foreground">Member ID</TableHead>
                  <TableHead className="!text-primary-foreground">Member</TableHead>
                  <TableHead className="text-right !text-primary-foreground">Net Savings</TableHead>
                  <TableHead className="text-right !text-primary-foreground">Loans</TableHead>
                  <TableHead className="text-right !text-primary-foreground">Purchases</TableHead>
                  <TableHead className="text-right !text-primary-foreground">Contribution</TableHead>
                  <TableHead className="text-right !text-primary-foreground">Share %</TableHead>
                  <TableHead className="text-right !text-primary-foreground">Earnings</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pagedRows.length === 0 ? (
                  <TableRow><TableCell colSpan={9} className="py-12 text-center text-muted-foreground">No members found for this period.</TableCell></TableRow>
                ) : pagedRows.map((row) => {
                  const isOpen = expanded.has(row.memberId);
                  return (
                    <FragmentRow
                      key={row.memberId}
                      row={row}
                      open={isOpen}
                      onToggle={() => toggleExpanded(row.memberId)}
                      shareableProfit={assessment.shareableProfit}
                      totalContribution={totals?.totalContribution ?? "0"}
                    />
                  );
                })}
              </TableBody>
              <TableFooter className="bg-muted/50">
                <TableRow>
                  <TableCell colSpan={3} className="font-semibold">Period Totals</TableCell>
                  <TableCell className="text-right font-mono font-semibold">₦{formatAmount(totals?.totalSavings)}</TableCell>
                  <TableCell className="text-right font-mono font-semibold">₦{formatAmount(totals?.totalLoans)}</TableCell>
                  <TableCell className="text-right font-mono font-semibold">₦{formatAmount(totals?.totalPurchases)}</TableCell>
                  <TableCell className="text-right font-mono font-semibold">₦{formatAmount(totals?.totalContribution)}</TableCell>
                  <TableCell className="text-right font-mono font-semibold">100%</TableCell>
                  <TableCell className="text-right font-mono font-semibold">₦{formatAmount(totals?.totalEarnings)}</TableCell>
                </TableRow>
              </TableFooter>
            </Table>
          </div>

          <div className="flex flex-col items-center justify-between gap-2 sm:flex-row">
            <p className="text-xs text-muted-foreground">
              Showing {rows.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, rows.length)} of {rows.length} members · 50 per page
            </p>
            <Pagination className="mx-0 w-auto">
              <PaginationContent>
                <PaginationItem>
                  <PaginationPrevious
                    onClick={() => setPage((value) => Math.max(1, value - 1))}
                    className={safePage === 1 ? "pointer-events-none opacity-50" : "cursor-pointer"}
                  />
                </PaginationItem>
                <PaginationItem><span className="px-3 text-xs text-muted-foreground">{safePage} / {totalPages}</span></PaginationItem>
                <PaginationItem>
                  <PaginationNext
                    onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
                    className={safePage === totalPages ? "pointer-events-none opacity-50" : "cursor-pointer"}
                  />
                </PaginationItem>
              </PaginationContent>
            </Pagination>
          </div>
        </>
      )}

      <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-[1500px]">
          <SheetHeader>
            <SheetTitle>Dividend History</SheetTitle>
            <SheetDescription>Saved payable tables and their approval journals.</SheetDescription>
          </SheetHeader>
          <div className="mt-3 flex justify-end">
            <Button size="sm" variant="outline" onClick={() => void refreshHistory()}>
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Refresh
            </Button>
          </div>
          <div className="mt-2 overflow-x-auto rounded-lg border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Period</TableHead>
                  <TableHead className="text-right">Shareable Profit</TableHead>
                  <TableHead className="text-right">Contribution</TableHead>
                  <TableHead className="text-right">Total Earnings</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Reserve Journal</TableHead>
                  <TableHead>Allocation Journal</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {historyLoading ? (
                  <TableRow><TableCell colSpan={8} className="py-10 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" /></TableCell></TableRow>
                ) : history.length === 0 ? (
                  <TableRow><TableCell colSpan={8} className="py-10 text-center text-muted-foreground">No processed dividend periods yet.</TableCell></TableRow>
                ) : history.map((period) => (
                  <TableRow key={period.id}>
                    <TableCell>
                      <p className="text-sm font-medium">{period.label}</p>
                      <p className="text-[11px] text-muted-foreground">{period.periodStart} to {period.periodEnd}</p>
                    </TableCell>
                    <TableCell className="text-right font-mono text-sm">₦{formatAmount(period.shareableProfit)}</TableCell>
                    <TableCell className="text-right font-mono text-sm">₦{formatAmount(period.totals?.totalContribution)}</TableCell>
                    <TableCell className="text-right font-mono text-sm">₦{formatAmount(period.totals?.totalEarnings)}</TableCell>
                    <TableCell><Badge variant="outline" className={STATUS_TONE[period.status]}>{period.status}</Badge></TableCell>
                    <TableCell className="font-mono text-xs">{period.reserveJournal ? `${period.reserveJournal.reference} · ${period.reserveJournal.status}` : "—"}</TableCell>
                    <TableCell className="font-mono text-xs">{period.allocationJournal ? `${period.allocationJournal.reference} · ${period.allocationJournal.status}` : "—"}</TableCell>
                    <TableCell className="text-right">
                      {period.status === "Distributed" ? (
                        <Button size="sm" variant="destructive" onClick={() => void openReverse(period)}>
                          <Undo2 className="mr-1 h-3.5 w-3.5" /> Reverse
                        </Button>
                      ) : period.status === "ReversalPending" ? (
                        <span className="text-[11px] text-muted-foreground">Reversal pending</span>
                      ) : period.status === "Reversed" ? (
                        <span className="text-[11px] text-destructive">Reversed</span>
                      ) : (
                        <span className="text-[11px] text-muted-foreground">Not distributed</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </SheetContent>
      </Sheet>

      <Sheet open={reverseOpen} onOpenChange={setReverseOpen}>
        <SheetContent
          side="right"
          className="w-full overflow-y-auto sm:max-w-3xl"
          onInteractOutside={(event) => event.preventDefault()}
          onEscapeKeyDown={(event) => event.preventDefault()}
        >
          <SheetHeader>
            <SheetTitle>Reverse Dividend</SheetTitle>
            <SheetDescription>
              {reverseTarget?.label}. The two dividend journals will be reversed by mirror journals using their original posting dates. Review is read-only.
            </SheetDescription>
          </SheetHeader>
          {reversePreviewLoading ? (
            <div className="py-16 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" /></div>
          ) : reversalPreview ? (
            <div className="mt-5 space-y-4">
              {!reversalPreview.canReverse && (
                <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
                  {reversalPreview.reason}
                </div>
              )}
              {reversalPreview.canReverse && (
                <>
                  <div className="rounded-md border border-primary/20 bg-primary/5 p-3 text-xs text-muted-foreground">
                    Submitting creates two pending reversal journals. They can be approved from Journal Entries, just like the original dividend journals. No values are editable here.
                  </div>
                  {reversalPreview.journals.map((journal) => (
                    <Card key={journal.kind}>
                      <CardContent className="p-4">
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-semibold">
                            {journal.kind === "reserve" ? "Profit Reserve Reversal" : "Member Allocation Reversal"}
                          </p>
                          <Badge variant="outline" className="font-mono text-[10px]">
                            {journal.originalReference} → {journal.proposedDate}
                          </Badge>
                        </div>
                        <p className="mb-3 text-xs text-muted-foreground">{journal.narration}</p>
                        <div className="overflow-x-auto rounded-md border">
                          <Table>
                            <TableHeader><TableRow><TableHead>Account</TableHead><TableHead className="text-right">Debit</TableHead><TableHead className="text-right">Credit</TableHead></TableRow></TableHeader>
                            <TableBody>
                              {journal.lines.map((line, index) => (
                                <TableRow key={`${line.accountId}-${index}`}>
                                  <TableCell className="text-xs"><span className="font-mono text-muted-foreground">{line.code}</span> · {line.name}</TableCell>
                                  <TableCell className="text-right font-mono text-xs">{Number(line.debit) > 0 ? `₦${formatAmount(line.debit)}` : "—"}</TableCell>
                                  <TableCell className="text-right font-mono text-xs">{Number(line.credit) > 0 ? `₦${formatAmount(line.credit)}` : "—"}</TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                  <div className="space-y-1.5">
                    <Label>Approver</Label>
                    <Select value={reverseApprover} onValueChange={setReverseApprover}>
                      <SelectTrigger><SelectValue placeholder="Choose an approver" /></SelectTrigger>
                      <SelectContent>
                        {approvers.map((approver) => (
                          <SelectItem key={approver.userId} value={approver.userId}>
                            {`${approver.firstName} ${approver.lastName}`.trim()} — {approver.staffId ?? String(approver.userId).slice(0, 8)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </>
              )}
            </div>
          ) : null}
          <SheetFooter className="mt-5 gap-2 pt-4">
            <Button variant="outline" onClick={() => setReverseOpen(false)} disabled={reverseBusy}>Cancel</Button>
            {reversalPreview?.canReverse && (
              <Button variant="destructive" onClick={submitReverse} disabled={reverseBusy || !reverseApprover}>
                {reverseBusy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Submit Reversal for Approval
              </Button>
            )}
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <Sheet open={reserveOpen} onOpenChange={setReserveOpen}>
        <SheetContent
          side="right"
          className="w-full overflow-y-auto sm:max-w-xl"
          onInteractOutside={(event) => event.preventDefault()}
          onEscapeKeyDown={(event) => event.preventDefault()}
        >
          <SheetHeader>
            <SheetTitle>Reserve Profit for Dividend</SheetTitle>
            <SheetDescription>
              Move the shareable profit from the selected profit/income accounts into Proposed Dividend. A pending journal will be raised for approval.
            </SheetDescription>
          </SheetHeader>
          {assessment && (
            <div className="mt-5 space-y-4">
              <div className="rounded-md border border-primary/20 bg-primary/5 p-3 text-xs text-muted-foreground">
                <strong className="text-foreground">This is stage 1 only.</strong> The reserve journal moves profit into Proposed Dividend. No member is credited yet; that happens in stage 2 after this journal is approved and posted.
              </div>
              <div className="grid grid-cols-3 gap-3 rounded-lg border bg-muted/30 p-3 text-sm">
                <div><p className="text-xs text-muted-foreground">Shareable profit</p><p className="font-mono font-bold">₦{formatAmount(assessment.shareableProfit)}</p></div>
                <div><p className="text-xs text-muted-foreground">Allocated so far</p><p className="font-mono font-bold">₦{formatAmount(profitTotal)}</p></div>
                <div>
                  <p className="text-xs text-muted-foreground">{remaining < -0.005 ? "Over-allocated by" : "Still to allocate"}</p>
                  <p className={`font-mono font-bold ${Math.abs(remaining) > 0.005 ? "text-destructive" : "text-primary"}`}>₦{formatAmount(Math.abs(remaining))}</p>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                Enter how much to move out of each profit account. The amounts must add up to the shareable profit before the reserve journal can be submitted.
              </p>
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide">Profit accounts to draw from</p>
                {assessment.profitAccounts.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No income/profit accounts with a balance were found.</p>
                ) : assessment.profitAccounts.map((account) => (
                  <div key={account.id} className="rounded-lg border p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div><p className="text-sm font-medium">{account.name}</p><p className="font-mono text-[11px] text-muted-foreground">{account.code} · Period profit ₦{formatAmount(account.periodProfit)} · Account balance ₦{formatAmount(account.balance)}</p></div>
                      <Input
                        className="w-36 text-right font-mono"
                        inputMode="decimal"
                        value={profitAmounts[account.id] ?? ""}
                        placeholder="0.00"
                        onChange={(event) => setProfitAmounts((current) => ({ ...current, [account.id]: event.target.value.replace(/[^0-9.]/g, "") }))}
                      />
                    </div>
                  </div>
                ))}
              </div>
              <div className="rounded-lg border bg-primary/5 p-3 text-xs">
                <p className="text-muted-foreground">Credited account</p>
                <p className="mt-1 font-semibold text-foreground">{assessment.proposedDividendAccount.name}</p>
                <p className="font-mono text-[11px] text-muted-foreground">{assessment.proposedDividendAccount.code}</p>
              </div>
              <div className="space-y-1.5">
                <Label>Approver</Label>
                <Select value={reserveApprover} onValueChange={setReserveApprover}>
                  <SelectTrigger><SelectValue placeholder="Choose an approver" /></SelectTrigger>
                  <SelectContent>
                    {approvers.map((approver) => (
                      <SelectItem key={approver.userId} value={approver.userId}>
                        {`${approver.firstName} ${approver.lastName}`.trim()} — {approver.staffId ?? String(approver.userId).slice(0, 8)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
          <SheetFooter className="mt-5 gap-2 pt-4">
            <Button variant="outline" onClick={() => setReserveOpen(false)} disabled={reserveBusy}>Cancel</Button>
            <Button onClick={submitReserve} disabled={reserveBusy || !reserveApprover || Math.abs(remaining) > 0.005 || profitTotal <= 0}>
              {reserveBusy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Submit Reserve Journal
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <Sheet open={allocateOpen} onOpenChange={setAllocateOpen}>
        <SheetContent
          side="right"
          className="w-full overflow-y-auto sm:max-w-md"
          onInteractOutside={(event) => event.preventDefault()}
          onEscapeKeyDown={(event) => event.preventDefault()}
        >
          <SheetHeader>
            <SheetTitle>Create Allocation Journal</SheetTitle>
            <SheetDescription>
              Debit Proposed Dividend and credit members' savings accounts with their shares. Zero-share members are kept on the payable table.
            </SheetDescription>
          </SheetHeader>
          {currentPeriod && (
            <div className="mt-5 space-y-4">
              <div className="rounded-lg border bg-muted/30 p-3 text-sm">
                <p className="font-semibold">{currentPeriod.label}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {currentPeriod.rows?.length ?? 0} members · ₦{formatAmount(currentPeriod.shareableProfit)} total allocation
                </p>
              </div>
              <div className="space-y-1.5">
                <Label>Approver</Label>
                <Select value={allocateApprover} onValueChange={setAllocateApprover}>
                  <SelectTrigger><SelectValue placeholder="Choose an approver" /></SelectTrigger>
                  <SelectContent>
                    {approvers.map((approver) => (
                      <SelectItem key={approver.userId} value={approver.userId}>
                        {`${approver.firstName} ${approver.lastName}`.trim()} — {approver.staffId ?? String(approver.userId).slice(0, 8)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
          <SheetFooter className="mt-5 gap-2 pt-4">
            <Button variant="outline" onClick={() => setAllocateOpen(false)} disabled={allocateBusy}>Cancel</Button>
            <Button onClick={submitAllocate} disabled={allocateBusy || !allocateApprover}>
              {allocateBusy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Submit Allocation Journal
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
}

function SummaryCard({
  icon: Icon, label, value, highlighted = false,
}: {
  icon: any; label: string; value?: string; highlighted?: boolean;
}) {
  return (
    <Card className={highlighted ? "border-primary/30 bg-primary/5" : ""}>
      <CardContent className="flex items-start gap-3 p-4">
        <div className="rounded-lg bg-muted p-2"><Icon className="h-4 w-4 text-foreground/70" /></div>
        <div>
          <p className="text-[11px] text-muted-foreground">{label}</p>
          <p className="mt-0.5 font-mono text-lg font-bold">₦{formatAmount(value)}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function FragmentRow({
  row, open, onToggle, shareableProfit, totalContribution,
}: {
  row: DividendAllocationRow; open: boolean; onToggle: () => void;
  shareableProfit: string; totalContribution: string;
}) {
  return (
    <>
      <TableRow className="cursor-pointer hover:bg-muted/40" onClick={onToggle}>
        <TableCell>{open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}</TableCell>
        <TableCell className="font-mono text-xs">{row.staffId}</TableCell>
        <TableCell><p className="text-sm font-medium">{row.memberName}</p><p className="text-[11px] text-muted-foreground">{row.location || "—"}</p></TableCell>
        <TableCell className="text-right font-mono text-xs">₦{formatAmount(row.netSavings)}</TableCell>
        <TableCell className="text-right font-mono text-xs">₦{formatAmount(row.loansTaken)}</TableCell>
        <TableCell className="text-right font-mono text-xs">₦{formatAmount(row.purchasesTaken)}</TableCell>
        <TableCell className="text-right font-mono text-xs font-semibold">₦{formatAmount(row.contribution)}</TableCell>
        <TableCell className="text-right font-mono text-xs">{Number(row.sharePct).toFixed(2)}%</TableCell>
        <TableCell className="text-right font-mono text-sm font-semibold">₦{formatAmount(row.earnings)}</TableCell>
      </TableRow>
      {open && (
        <TableRow className="bg-muted/20 hover:bg-muted/20">
          <TableCell colSpan={9}>
            <div className="grid gap-3 py-2 md:grid-cols-3">
              <div className="rounded-lg border bg-background p-3 text-xs">
                <p className="mb-1 font-semibold">Savings contribution</p>
                <p>₦{formatAmount(row.savingsCredits)} saved − ₦{formatAmount(row.savingsDebits)} withdrawn</p>
                <p className="mt-1 font-mono font-semibold">= ₦{formatAmount(row.netSavings)} net savings</p>
              </div>
              <div className="rounded-lg border bg-background p-3 text-xs">
                <p className="mb-1 font-semibold">Capital used for profit</p>
                <p>Net savings ₦{formatAmount(row.netSavings)}</p>
                <p>+ loans taken ₦{formatAmount(row.loansTaken)}</p>
                <p>+ credit purchases ₦{formatAmount(row.purchasesTaken)}</p>
                <p className="mt-1 font-mono font-semibold">= ₦{formatAmount(row.contribution)} contribution</p>
              </div>
              <div className="rounded-lg border bg-primary/5 p-3 text-xs">
                <p className="mb-1 font-semibold">Share calculation</p>
                <p>₦{formatAmount(row.contribution)} ÷ ₦{formatAmount(totalContribution)} = {Number(row.sharePct).toFixed(4)}%</p>
                <p className="mt-1">× shareable profit ₦{formatAmount(shareableProfit)}</p>
                <p className="mt-1 font-mono font-semibold">= ₦{formatAmount(row.earnings)} earnings</p>
                <p className="mt-1 text-muted-foreground">Credited to: {row.savingsAccountName ?? "No savings account"}</p>
              </div>
            </div>
          </TableCell>
        </TableRow>
      )}
    </>
  );
}
