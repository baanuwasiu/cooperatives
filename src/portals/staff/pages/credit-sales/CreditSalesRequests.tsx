import ReverseTransactionButton from "@/portals/staff/components/ReverseTransactionButton";
import { useState, useMemo, useEffect } from "react";
import { useParams } from "react-router-dom";
import { useLedgerConfig } from "@/portals/staff/context/LedgerConfigContext";
import {
  CreditSalesRow,
  listCreditSalesRequests,
  approveCreditSalesRequest,
  rejectCreditSalesRequest,
  updateCreditSalesTerms,
  fulfillCreditSalesRequest,
} from "@/shared/services/requests";
import { useAuth } from "@/shared/AuthContext";
import { getMember, getMemberByStaffId, type MemberRow } from "@/shared/services/members";
import { getMemberAccountBalances, type MemberBalances } from "@/shared/services/memberAccounts";
import {
  creditMemberBalancesMap,
  CreditMemberBalances,
} from "@/portals/staff/data/requests/creditSalesRequests";
import { formatAmount } from "@/shared/utils/formatAmount";
import { useToast } from "@/shared/hooks/use-toast";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/shared/ui/alert-dialog";
import {
  Table, TableHeader, TableBody, TableRow, TableHead, TableCell,
} from "@/shared/ui/table";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/shared/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/shared/ui/select";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Badge } from "@/shared/ui/badge";
import { Checkbox } from "@/shared/ui/checkbox";
import { Label } from "@/shared/ui/label";
import { Separator } from "@/shared/ui/separator";
import {
  CheckCircle, XCircle, Pencil, AlertTriangle, Search, ShieldAlert, ChevronLeft, ChevronRight,
  PackageCheck, ShoppingCart, User, Loader2, Landmark,
} from "lucide-react";
import { cn } from "@/shared/lib/utils";

type StatusFilter = "Pending" | "Approved" | "Fulfilled" | "Rejected" | "Cancelled" | "all";

function FilterBar({
  search, onSearchChange,
  status, onStatusChange,
  minAmount, onMinAmountChange,
  maxAmount, onMaxAmountChange,
}: {
  search: string; onSearchChange: (v: string) => void;
  status: StatusFilter; onStatusChange: (v: StatusFilter) => void;
  minAmount: string; onMinAmountChange: (v: string) => void;
  maxAmount: string; onMaxAmountChange: (v: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="flex-1 min-w-[200px]">
        <Label className="text-xs text-muted-foreground mb-1 block">Search</Label>
        <div className="relative">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Staff ID or Name…"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            className="pl-9 h-9"
          />
        </div>
      </div>
      <div className="w-[130px]">
        <Label className="text-xs text-muted-foreground mb-1 block">Min Amount</Label>
        <Input type="number" placeholder="₦ min" value={minAmount} onChange={(e) => onMinAmountChange(e.target.value)} className="h-9" />
      </div>
      <div className="w-[130px]">
        <Label className="text-xs text-muted-foreground mb-1 block">Max Amount</Label>
        <Input type="number" placeholder="₦ max" value={maxAmount} onChange={(e) => onMaxAmountChange(e.target.value)} className="h-9" />
      </div>
      <div className="w-[150px]">
        <Label className="text-xs text-muted-foreground mb-1 block">Status</Label>
        <Select value={status} onValueChange={(v) => onStatusChange(v as StatusFilter)}>
          <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="Pending">Pending</SelectItem>
            <SelectItem value="Approved">Approved</SelectItem>
            <SelectItem value="Fulfilled">Fulfilled</SelectItem>
            <SelectItem value="Rejected">Rejected</SelectItem>
            <SelectItem value="Cancelled">Cancelled</SelectItem>
            <SelectItem value="all">All</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  switch (status) {
    case "Pending":
      return <Badge variant="outline" className="border-yellow-500 text-yellow-600 bg-yellow-50">Pending</Badge>;
    case "Approved":
      return <Badge variant="outline" className="border-green-600 text-green-700 bg-green-50">Awaiting pickup</Badge>;
    case "Fulfilled":
      return <Badge variant="outline" className="border-blue-600 text-blue-700 bg-blue-50">Fulfilled</Badge>;
    case "Rejected":
      return <Badge variant="outline" className="border-destructive text-destructive bg-destructive/5">Rejected</Badge>;
    case "Cancelled":
      return <Badge variant="outline" className="border-slate-500 text-slate-700 bg-slate-50">Cancelled</Badge>;
    default:
      return null;
  }
}

export default function CreditSalesRequests() {
  const { type } = useParams<{ type: string }>();
  const { config } = useLedgerConfig();
  const { toast } = useToast();
  const { user } = useAuth();

  const creditCategory = config.categories.find(
    (c) => c.slug === "credit-sales" || c.slug === "purchases",
  );
  const creditType = creditCategory?.types.find((t) => t.slug === type);
  const label = creditType?.label || "Credit Sales";

  const [requests, setRequests] = useState<CreditSalesRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<CreditSalesRow | null>(null);
  const [memberDetail, setMemberDetail] = useState<MemberRow | null>(null);
  const [liveBalances, setLiveBalances] = useState<MemberBalances | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [newAmount, setNewAmount] = useState("");
  const [newPeriod, setNewPeriod] = useState("");
  const [overrideEnabled, setOverrideEnabled] = useState(false);
  const [confirmAction, setConfirmAction] = useState<"approve" | "reject" | "fulfill" | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [busy, setBusy] = useState(false);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("Pending");
  const [minAmount, setMinAmount] = useState("");
  const [maxAmount, setMaxAmount] = useState("");

  const reload = async () => {
    setLoading(true);
    try {
      const rows = await listCreditSalesRequests(type);
      setRequests(rows);
    } catch (e: any) {
      toast({ title: "Failed to load", description: e.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { reload(); }, [type]);

  useEffect(() => {
    if (!selected) {
      setMemberDetail(null);
      setLiveBalances(null);
      return;
    }
    let active = true;
    setDetailLoading(true);
    (async () => {
      const member = selected.memberId
        ? await getMember(selected.memberId)
        : await getMemberByStaffId(selected.payload?.staffId ?? "");
      if (!active) return;
      setMemberDetail(member);
      if (member) {
        const next = await getMemberAccountBalances(member.id);
        if (active) setLiveBalances(next);
      }
    })()
      .catch(() => { if (active) setLiveBalances(null); })
      .finally(() => { if (active) setDetailLoading(false); });
    return () => { active = false; };
  }, [selected?.id]);

  const filtered = useMemo(() => {
    let list = [...requests];
    if (statusFilter !== "all") list = list.filter((r) => r.status === statusFilter);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (r) =>
          r.payload.staffId?.toLowerCase().includes(q) ||
          r.payload.fullName?.toLowerCase().includes(q) ||
          r.id.toLowerCase().includes(q)
      );
    }
    const min = parseFloat(minAmount);
    if (!isNaN(min)) list = list.filter((r) => r.payload.requestedAmount >= min);
    const max = parseFloat(maxAmount);
    if (!isNaN(max)) list = list.filter((r) => r.payload.requestedAmount <= max);
    return list;
  }, [requests, statusFilter, search, minAmount, maxAmount]);

  const filteredTotal = useMemo(() => filtered.reduce((s, r) => s + r.payload.requestedAmount, 0), [filtered]);

  const PAGE_SIZE = 10;
  const [currentPage, setCurrentPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  useEffect(() => { setCurrentPage(1); }, [statusFilter, search, minAmount, maxAmount]);
  const paginatedRows = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, currentPage]);

  const pendingCount = requests.filter((r) => r.status === "Pending").length;

  const handleApprove = async (req: CreditSalesRow) => {
    if (!user?.id) return;
    setBusy(true);
    try {
      await approveCreditSalesRequest(req, user.id);
      toast({ title: "Credit Sale Approved", description: `${req.payload.fullName}'s credit purchase request has been approved.` });
      await reload();
      setSelected(null);
      setOverrideEnabled(false);
    } catch (e: any) {
      toast({ title: "Approval failed", description: e.message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async (req: CreditSalesRow, reason: string) => {
    if (!user?.id) return;
    setBusy(true);
    try {
      await rejectCreditSalesRequest(req.id, user.id, reason);
      toast({ title: "Credit Sale Rejected", description: `${req.payload.fullName}'s request rejected.`, variant: "destructive" });
      await reload();
      setSelected(null);
      setOverrideEnabled(false);
      setRejectReason("");
    } catch (e: any) {
      toast({ title: "Rejection failed", description: e.message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const handleFulfill = async (req: CreditSalesRow) => {
    if (!user?.id) return;
    setBusy(true);
    try {
      await fulfillCreditSalesRequest(req, user.email ?? "Administrator");
      toast({ title: "Purchase Fulfilled", description: `${req.payload.fullName}'s items were handed over and inventory updated.` });
      await reload();
      const refreshed = (await listCreditSalesRequests(type)).find((row) => row.id === req.id) ?? null;
      setSelected(refreshed);
      setConfirmAction(null);
    } catch (e: any) {
      toast({ title: "Fulfillment failed", description: e.message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const recalcTranches = (req: CreditSalesRow, amount: number, period: number) => {
    const t = req.payload.repaymentTranches;
    if (!t) return undefined;
    const origAmount = req.payload.requestedAmount;
    const origPeriod = req.payload.repaymentPeriod;
    const origMonthly = origPeriod > 0 ? origAmount / origPeriod : origAmount;
    const firstRatio = origMonthly > 0 ? (t.firstTrancheAmount ?? 0) / origMonthly : 0;
    const secondRatio = origMonthly > 0 ? (t.secondTrancheAmount ?? 0) / origMonthly : 0;
    const newMonthly = period > 0 ? amount / period : amount;
    return {
      selection: t.selection,
      firstTrancheAmount: t.selection === "second" ? undefined : Math.round(newMonthly * firstRatio * 100) / 100,
      secondTrancheAmount: t.selection === "first" ? undefined : Math.round(newMonthly * secondRatio * 100) / 100,
    } as typeof t;
  };

  const handleSaveAmount = async (req: CreditSalesRow) => {
    const amount = parseFloat(newAmount);
    const period = parseInt(newPeriod, 10);
    if (isNaN(amount) || amount <= 0) return;
    if (isNaN(period) || period < 1 || period > 24) return;
    setBusy(true);
    try {
      await updateCreditSalesTerms(req.id, req.payload, amount, period);
      toast({ title: "Credit Terms Updated", description: `Amount: ₦${formatAmount(amount)}, Period: ${period} months. Tranches recalculated.` });
      await reload();
      const refreshed = (await listCreditSalesRequests(type)).find((r) => r.id === req.id) ?? null;
      setSelected(refreshed);
      setEditDialogOpen(false);
    } catch (e: any) {
      toast({ title: "Failed", description: e.message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const getBalances = (staffId: string): CreditMemberBalances => {
    return creditMemberBalancesMap[staffId] ?? { monthlySavings: 0, targetSavings: 0, creditSales: 0 };
  };

  const monthlyRepayment = (req: CreditSalesRow) =>
    req.payload.repaymentPeriod > 0 ? req.payload.requestedAmount / req.payload.repaymentPeriod : req.payload.requestedAmount;

  const totalTrancheRecovery = (req: CreditSalesRow) => {
    const t = req.payload.repaymentTranches;
    if (!t) return monthlyRepayment(req);
    return (t.firstTrancheAmount ?? 0) + (t.secondTrancheAmount ?? 0);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">{label} Requests</h1>
        <p className="text-sm text-muted-foreground mt-1">
          {pendingCount} pending request{pendingCount !== 1 ? "s" : ""} awaiting review
        </p>
      </div>

      <FilterBar
        search={search} onSearchChange={setSearch}
        status={statusFilter} onStatusChange={setStatusFilter}
        minAmount={minAmount} onMinAmountChange={setMinAmount}
        maxAmount={maxAmount} onMaxAmountChange={setMaxAmount}
      />

      {!loading && requests.length === 0 ? (
        <div className="rounded-lg border bg-card py-14 text-center">
          <ShoppingCart className="mx-auto mb-3 h-10 w-10 text-muted-foreground/30" />
          <p className="text-sm font-medium text-foreground">No credit sales requests yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            When a member applies for a credit purchase, the request will appear here for review.
          </p>
        </div>
      ) : (
      <div className="rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Request ID</TableHead>
              <TableHead>Member ID</TableHead>
              <TableHead>Member Name</TableHead>
              <TableHead className="text-right">Amount (₦)</TableHead>
              <TableHead>Items Purchased</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={7} className="text-center py-10 text-muted-foreground">Loading…</TableCell></TableRow>
            ) : paginatedRows.length === 0 ? (
              <TableRow><TableCell colSpan={7} className="text-center py-10 text-muted-foreground">No credit sales requests match your filters.</TableCell></TableRow>
            ) : paginatedRows.map((r) => (
              <TableRow
                key={r.id}
                className={cn("cursor-pointer", r.status === "Pending" && "bg-yellow-50/40 hover:bg-yellow-50/70")}
                onClick={() => { setSelected(r); setEditDialogOpen(false); setOverrideEnabled(false); }}
              >
                <TableCell className="font-mono text-xs">{r.reference || r.id.slice(0, 8).toUpperCase()}</TableCell>
                <TableCell className="font-mono text-xs">{r.payload.staffId}</TableCell>
                <TableCell className="font-medium">{r.payload.fullName}</TableCell>
                <TableCell className="text-right font-mono">{formatAmount(r.payload.requestedAmount)}</TableCell>
                <TableCell className="max-w-[180px] truncate">{r.payload.purpose}</TableCell>
                <TableCell>{new Date(r.createdAt).toLocaleDateString()}</TableCell>
                <TableCell><StatusBadge status={r.status} /></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      )}

      <div className="rounded-md border bg-muted/40 px-4 py-2.5 flex flex-col sm:flex-row items-center justify-between gap-2">
        <span className="text-sm text-muted-foreground">
          {filtered.length} request{filtered.length !== 1 ? "s" : ""}
          {filtered.length > PAGE_SIZE && (<span> · Page {currentPage} of {totalPages}</span>)}
        </span>
        <div className="flex items-center gap-3">
          <span className="text-sm font-semibold text-foreground">
            Total Credit Sales Request Amount — <span className="font-mono">₦{formatAmount(filteredTotal)}</span>
          </span>
          {totalPages > 1 && (
            <div className="flex items-center gap-1 ml-2">
              <Button variant="outline" size="icon" className="h-7 w-7" disabled={currentPage <= 1} onClick={() => setCurrentPage((p) => p - 1)}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button variant="outline" size="icon" className="h-7 w-7" disabled={currentPage >= totalPages} onClick={() => setCurrentPage((p) => p + 1)}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Detail */}
      <Dialog open={!!selected} onOpenChange={(open) => { if (!open) { setSelected(null); setOverrideEnabled(false); } }}>
        {selected && (() => {
          const fallback = getBalances(selected.payload.staffId);
          const balances = liveBalances?.totals ?? {
            monthlySavings: fallback.monthlySavings,
            targetSavings: fallback.targetSavings,
            creditSales: fallback.creditSales,
            outstandingLoans: 0,
          };
          const hasOutstanding = balances.creditSales > 0;
          const canApprove = selected.status === "Pending" && (!hasOutstanding || overrideEnabled);

          return (
            <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Credit Sale Application — {selected.id.slice(0, 8).toUpperCase()}…</DialogTitle>
                <DialogDescription>Submitted on {new Date(selected.createdAt).toLocaleDateString()}</DialogDescription>
              </DialogHeader>

              {hasOutstanding && (
                <div className="rounded-md border border-destructive/60 bg-destructive/10 p-3 flex items-start gap-2">
                  <ShieldAlert className="h-5 w-5 text-destructive mt-0.5 shrink-0" />
                  <div>
                    <p className="font-semibold text-sm text-destructive">
                      Outstanding Credit Sales Balance: ₦{formatAmount(balances.creditSales)}
                    </p>
                    <p className="text-xs text-destructive/80 mt-0.5">
                      This member has an existing credit sales balance. Approval is blocked unless overridden.
                    </p>
                  </div>
                </div>
              )}

              <div className="space-y-5 text-sm">
                <div>
                  <h3 className="font-semibold text-foreground mb-2">Personal Data</h3>
                  <div className="flex items-start gap-4">
                    <div className="grid flex-1 grid-cols-2 gap-x-6 gap-y-2">
                      <div><span className="text-muted-foreground">Staff ID</span><p className="font-medium">{selected.payload.staffId}</p></div>
                      <div><span className="text-muted-foreground">Full Name</span><p className="font-medium">{selected.payload.fullName}</p></div>
                      <div><span className="text-muted-foreground">Location</span><p className="font-medium">{selected.payload.location || "—"}</p></div>
                      <div><span className="text-muted-foreground">Phone Number</span><p className="font-medium">{selected.payload.phone || "—"}</p></div>
                    </div>
                    <div className="relative flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border bg-muted">
                      <User className="h-9 w-9 text-muted-foreground/50" />
                      {memberDetail?.photo_url && (
                        <img
                          src={memberDetail.photo_url}
                          alt={`${selected.payload.fullName} profile`}
                          className="absolute inset-0 h-full w-full object-cover"
                          onError={(e) => { e.currentTarget.style.display = "none"; }}
                        />
                      )}
                    </div>
                  </div>
                </div>

                <Separator />

                <div>
                  <h3 className="font-semibold text-foreground mb-2 flex items-center gap-1.5">
                    <Landmark className="h-4 w-4 text-primary" /> Balances & Obligations
                  </h3>
                  {detailLoading ? (
                    <div className="py-5 text-center text-muted-foreground">
                      <Loader2 className="mx-auto mb-1.5 h-4 w-4 animate-spin" /> Loading live ledger...
                    </div>
                  ) : (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {[
                      { label: "Monthly Savings", value: balances.monthlySavings, key: "monthlySavings" },
                      { label: "Target Savings", value: balances.targetSavings, key: "targetSavings" },
                      { label: "Credit Sales", value: balances.creditSales, key: "creditSales" },
                      { label: "Outstanding Loans", value: (balances as any).outstandingLoans ?? 0, key: "outstandingLoans" },
                    ].map((b) => {
                      const isDebt = b.key === "creditSales" || b.key === "outstandingLoans";
                      return (
                        <div key={b.label} className={cn("rounded-md border p-2.5", isDebt && b.value > 0 && "border-destructive/40 bg-destructive/5")}>
                          <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{b.label}</p>
                          <p className="mt-1 text-[9px] font-medium uppercase tracking-widest text-muted-foreground/70">NGN</p>
                          <p className={cn("font-mono text-base font-semibold", isDebt && "text-destructive")}>{formatAmount(b.value)}</p>
                        </div>
                      );
                    })}
                  </div>
                  )}

                  {hasOutstanding && (
                    <div className="mt-3 rounded-md border border-yellow-400 bg-yellow-50 p-3 flex items-start gap-2">
                      <AlertTriangle className="h-4 w-4 text-yellow-600 mt-0.5 shrink-0" />
                      <div className="text-xs">
                        <p className="font-semibold text-yellow-800">Outstanding credit sales balance of ₦{formatAmount(balances.creditSales)}</p>
                        <p className="text-yellow-700 mt-0.5">Approval is blocked. Enable override below if authorised.</p>
                        <div className="flex items-center gap-2 mt-2">
                          <Checkbox id="override" checked={overrideEnabled} onCheckedChange={(v) => setOverrideEnabled(!!v)} />
                          <Label htmlFor="override" className="text-xs font-medium text-yellow-800 cursor-pointer">
                            Override — I authorise this approval
                          </Label>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <Separator />

                <div>
                  <h3 className="font-semibold text-foreground mb-2">Credit Details</h3>
                  <div className="space-y-4">
                    <div>
                      <span className="text-muted-foreground">Items</span>
                      <ul className="mt-1 space-y-1 rounded-md border bg-muted/20 p-2.5">
                        {(selected.payload.items ?? []).length === 0 ? (
                          <li className="text-xs text-muted-foreground">{selected.payload.purpose || "No item details provided."}</li>
                        ) : (selected.payload.items ?? []).map((item, index) => (
                          <li key={index} className="flex justify-between gap-3 text-xs">
                            <span>{item.quantity} × {item.productName}</span>
                            <span className="font-mono">NGN {formatAmount(item.totalAmount)}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="grid grid-cols-2 gap-x-6 gap-y-3">
                      <div><span className="text-muted-foreground">Amount</span><p className="font-medium font-mono">NGN {formatAmount(selected.payload.requestedAmount)}</p></div>
                      <div><span className="text-muted-foreground">Pickup ID</span><p className="font-mono font-semibold">{selected.payload.pickupCode || selected.reference || selected.id.toUpperCase()}</p></div>
                      <div><span className="text-muted-foreground">Total Repayment</span><p className="font-medium font-mono">NGN {formatAmount(totalTrancheRecovery(selected) * selected.payload.repaymentPeriod)}</p></div>
                      <div><span className="text-muted-foreground">Period</span><p className="font-medium">{selected.payload.repaymentPeriod} months</p></div>
                      <div><span className="text-muted-foreground">Recovery Starts</span><p className="font-medium">{(selected.payload.remarks ?? "").replace("Recovery starts ", "") || "Next month"}</p></div>
                      <div><span className="text-muted-foreground">First Tranche</span><p className="font-medium font-mono">NGN {formatAmount(selected.payload.repaymentTranches?.firstTrancheAmount ?? 0)}</p></div>
                      <div><span className="text-muted-foreground">Second Tranche</span><p className="font-medium font-mono">NGN {formatAmount(selected.payload.repaymentTranches?.secondTrancheAmount ?? 0)}</p></div>
                    </div>
                  </div>
                </div>

                <Separator />

                <div className="flex items-center gap-2">
                  <span className="text-muted-foreground">Status:</span>
                  <StatusBadge status={selected.status} />
                </div>
                {selected.reviewerNotes && (
                  <div><span className="text-muted-foreground">Reviewer Notes</span><p className="font-medium">{selected.reviewerNotes}</p></div>
                )}
              </div>

              {selected.status === "Approved" && (
                <div className="space-y-3">
                  {!selected.payload.fulfilled && (
                    <Button className="gap-1.5" onClick={() => setConfirmAction("fulfill")} disabled={busy}>
                      <PackageCheck className="h-4 w-4" /> Mark Items Fulfilled
                    </Button>
                  )}
                  {selected.payload.fulfilled && (
                    <p className="text-sm text-muted-foreground">Items handed over by {selected.payload.fulfilledBy ?? "store staff"}.</p>
                  )}
                  <ReverseTransactionButton
                    kind="purchase"
                    requestId={selected.id}
                    onDone={() => { setSelected(null); reload(); }}
                  />
                </div>
              )}
              {selected.status === "Pending" && (
                <DialogFooter className="gap-2 sm:gap-0 mt-2">
                  <Button variant="destructive" onClick={() => setConfirmAction("reject")} disabled={busy}>
                    <XCircle className="h-4 w-4 mr-1" /> Reject
                  </Button>
                  <Button onClick={() => setConfirmAction("approve")} disabled={!canApprove || busy}>
                    <CheckCircle className="h-4 w-4 mr-1" /> Approve
                  </Button>
                </DialogFooter>
              )}
            </DialogContent>
          );
        })()}
      </Dialog>

      {/* Edit Credit Terms */}
      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Credit Terms</DialogTitle>
            <DialogDescription>Adjust amount and/or recovery period for {selected?.payload.fullName}. Tranche amounts will be recalculated proportionally.</DialogDescription>
          </DialogHeader>
          {selected && (() => {
            const periodValid = !isNaN(parseInt(newPeriod, 10)) && parseInt(newPeriod, 10) >= 1 && parseInt(newPeriod, 10) <= 24;
            const amountValid = !isNaN(parseFloat(newAmount)) && parseFloat(newAmount) > 0;
            const previewAmount = parseFloat(newAmount) || selected.payload.requestedAmount;
            const previewPeriod = parseInt(newPeriod, 10) || selected.payload.repaymentPeriod;
            const previewTranches = recalcTranches(selected, previewAmount, previewPeriod);
            return (
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label>Credit Amount (₦)</Label>
                  <Input type="number" value={newAmount} onChange={(e) => setNewAmount(e.target.value)} autoFocus />
                </div>
                <div className="space-y-2">
                  <Label>Recovery Period (months)</Label>
                  <Input type="number" min={1} max={24} value={newPeriod}
                    onChange={(e) => {
                      const v = e.target.value;
                      if (v === "" || (parseInt(v, 10) >= 0 && parseInt(v, 10) <= 24)) setNewPeriod(v);
                    }}
                  />
                  <p className="text-[11px] text-muted-foreground">Whole numbers only, 1–24 months.</p>
                </div>
                {previewTranches && amountValid && periodValid && (
                  <div className="rounded-md border bg-muted/30 p-3 space-y-1.5 text-xs">
                    <p className="font-semibold text-foreground text-sm">Recalculated Tranches</p>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Monthly Recovery</span>
                      <span className="font-mono font-medium">₦{formatAmount(previewPeriod > 0 ? previewAmount / previewPeriod : previewAmount)}</span>
                    </div>
                    {previewTranches.firstTrancheAmount != null && (
                      <div className="flex justify-between"><span className="text-muted-foreground">1st Tranche</span><span className="font-mono font-medium">₦{formatAmount(previewTranches.firstTrancheAmount)}</span></div>
                    )}
                    {previewTranches.secondTrancheAmount != null && (
                      <div className="flex justify-between"><span className="text-muted-foreground">2nd Tranche</span><span className="font-mono font-medium">₦{formatAmount(previewTranches.secondTrancheAmount)}</span></div>
                    )}
                  </div>
                )}
              </div>
            );
          })()}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditDialogOpen(false)} disabled={busy}>Cancel</Button>
            <Button
              onClick={() => selected && handleSaveAmount(selected)}
              disabled={busy || !newAmount || parseFloat(newAmount) <= 0 || !newPeriod || parseInt(newPeriod, 10) < 1 || parseInt(newPeriod, 10) > 24}
            >Save Changes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!confirmAction} onOpenChange={(open) => { if (!open) { setConfirmAction(null); setRejectReason(""); } }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmAction === "approve" ? "Confirm Credit Sale Approval" : confirmAction === "fulfill" ? "Confirm Item Handover" : "Confirm Credit Sale Rejection"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmAction === "approve"
                ? `Are you sure you want to approve ${selected?.payload.fullName}'s credit purchase request of ₦${formatAmount(selected?.payload.requestedAmount ?? 0)}?`
                : confirmAction === "fulfill"
                  ? `Confirm that ${selected?.payload.items?.length ?? 0} product line(s) were handed over. Stock quantities will be reduced.`
                  : `Are you sure you want to reject ${selected?.payload.fullName}'s credit purchase request?`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {confirmAction === "reject" && (
            <div className="space-y-2 px-1">
              <Label htmlFor="reject-reason" className="text-sm font-medium">
                Reason for Rejection <span className="text-destructive">*</span>
              </Label>
              <textarea
                id="reject-reason"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value.slice(0, 500))}
                placeholder="Provide the reason…"
                className="flex min-h-[80px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              />
              <p className="text-[11px] text-muted-foreground">{rejectReason.length}/500</p>
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className={confirmAction === "reject" ? "bg-destructive text-destructive-foreground hover:bg-destructive/90" : ""}
              disabled={busy || (confirmAction === "reject" && rejectReason.trim().length === 0)}
              onClick={() => {
                if (!selected) return;
                if (confirmAction === "approve") handleApprove(selected);
                else if (confirmAction === "fulfill") handleFulfill(selected);
                else handleReject(selected, rejectReason);
              }}
            >
              {confirmAction === "approve" ? "Yes, Approve" : confirmAction === "fulfill" ? "Confirm Handover" : "Yes, Reject"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
