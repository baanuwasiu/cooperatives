import { useState, useMemo, useEffect, useCallback } from "react";
import {
  listWithdrawalRequests,
  approveWithdrawalRequest,
  rejectWithdrawalRequest,
  updateWithdrawalAmount,
  type WithdrawalRequestRow,
} from "@/shared/services/requests";
import { getMember, getMemberByStaffId, type MemberRow } from "@/shared/services/members";
import { getMemberAccountBalances, type MemberBalances } from "@/shared/services/memberAccounts";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/shared/AuthContext";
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
import { Label } from "@/shared/ui/label";
import { Separator } from "@/shared/ui/separator";
import {
  CheckCircle, XCircle, Pencil, Search, ShieldAlert, ChevronLeft, ChevronRight, Wallet,
  User, Landmark, AlertTriangle, Loader2,
} from "lucide-react";
import { cn } from "@/shared/lib/utils";

type StatusFilter = "Pending" | "Approved" | "Paid" | "Reversed" | "Rejected" | "All";
const NAIRA = "\u20A6";

function formatAmountInput(value: string): string {
  const digits = value.replace(/\D/g, "");
  return digits ? Number(digits).toLocaleString("en-NG") : "";
}

function parseAmountInput(value: string): number {
  return Number(value.replace(/,/g, "")) || 0;
}

function StatusBadge({ status }: { status: string }) {
  switch (status) {
    case "Pending":
      return <Badge variant="outline" className="border-yellow-500 text-yellow-600 bg-yellow-50">Pending</Badge>;
    case "Approved":
      return <Badge variant="outline" className="border-green-600 text-green-700 bg-green-50">Approved</Badge>;
    case "Paid":
      return <Badge variant="outline" className="border-green-700 text-green-800 bg-green-50">Paid</Badge>;
    case "Reversed":
      return <Badge variant="destructive">Reversed</Badge>;
    case "Rejected":
      return <Badge variant="outline" className="border-destructive text-destructive bg-destructive/5">Rejected</Badge>;
    default:
      return <Badge variant="outline">{status}</Badge>;
  }
}

function effectiveWithdrawalStatus(req: WithdrawalRequestRow): string {
  if (req.paymentStatus === "Paid" || req.paymentStatus === "Reversed") return req.paymentStatus;
  return req.status;
}

export default function WithdrawalRequests() {
  const { toast } = useToast();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [requests, setRequests] = useState<WithdrawalRequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<WithdrawalRequestRow | null>(null);
  const [memberDetail, setMemberDetail] = useState<MemberRow | null>(null);
  const [balances, setBalances] = useState<MemberBalances | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [editAmountOpen, setEditAmountOpen] = useState(false);
  const [newAmount, setNewAmount] = useState("");
  const [confirmAction, setConfirmAction] = useState<"approve" | "reject" | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [busy, setBusy] = useState(false);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("Pending");
  const [minAmount, setMinAmount] = useState("");
  const [maxAmount, setMaxAmount] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setRequests(await listWithdrawalRequests());
    } catch (e) {
      toast({ title: "Failed to load", description: (e as Error).message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => { void refresh(); }, [refresh]);

  useEffect(() => {
    if (!selected) {
      setMemberDetail(null);
      setBalances(null);
      return;
    }
    let active = true;
    setDetailLoading(true);
    (async () => {
      const member = selected.memberId
        ? await getMember(selected.memberId)
        : await getMemberByStaffId(selected.payload.staffId);
      if (!active) return;
      setMemberDetail(member);
      if (member) {
        const memberBalances = await getMemberAccountBalances(member.id);
        if (!active) return;
        setBalances(memberBalances);
      }
    })()
      .catch(() => {
        if (active) {
          setBalances(null);
        }
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });
    return () => { active = false; };
  }, [selected?.id]);

  const filtered = useMemo(() => {
    let list = [...requests];
    if (statusFilter !== "All") list = list.filter((r) => effectiveWithdrawalStatus(r) === statusFilter);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (r) =>
          r.id.toLowerCase().includes(q) ||
          (r.payload.staffId ?? "").toLowerCase().includes(q) ||
          (r.payload.fullName ?? "").toLowerCase().includes(q)
      );
    }
    const min = parseFloat(minAmount);
    if (!isNaN(min)) list = list.filter((r) => (r.payload.requestedAmount ?? 0) >= min);
    const max = parseFloat(maxAmount);
    if (!isNaN(max)) list = list.filter((r) => (r.payload.requestedAmount ?? 0) <= max);
    return list;
  }, [requests, statusFilter, search, minAmount, maxAmount]);

  const filteredTotal = useMemo(
    () => filtered.reduce((sum, r) => sum + (r.payload.requestedAmount ?? 0), 0),
    [filtered]
  );

  const PAGE_SIZE = 10;
  const [currentPage, setCurrentPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  useEffect(() => { setCurrentPage(1); }, [statusFilter, search, minAmount, maxAmount]);
  const paginatedRows = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, currentPage]);

  const pendingCount = requests.filter((r) => r.status === "Pending").length;

  const requestedOut = Number(selected?.payload.approvedAmount ?? selected?.payload.requestedAmount ?? 0);
  const chargeOut = Number(
    selected?.payload.adminCharge
    ?? (requestedOut > 0 ? 100 + requestedOut * 0.001 : 0),
  );
  const totalOut = requestedOut + chargeOut;
  const availableSavings = balances?.totals.monthlySavings ?? 0;
  const obligations = (balances?.totals.outstandingLoans ?? 0) + (balances?.totals.creditSales ?? 0);
  const remainingSavings = availableSavings - totalOut;
  const overdraw = !!balances && totalOut > availableSavings;
  const obligationsAtRisk = !!balances && !overdraw && remainingSavings < obligations;

  const ledgerCards = [
    {
      label: "Monthly savings",
      value: balances?.totals.monthlySavings ?? 0,
      path: "/staff/ledgers/savings/monthly",
    },
    {
      label: "Target savings",
      value: balances?.totals.targetSavings ?? 0,
      path: "/staff/ledgers/savings/target",
    },
    {
      label: "Loans outstanding",
      value: balances?.totals.outstandingLoans ?? 0,
      path: "/staff/ledgers/loans/regular",
      danger: true,
    },
    {
      label: "Credit sales",
      value: balances?.totals.creditSales ?? 0,
      path: "/staff/ledgers/purchases/credit-sales",
      danger: true,
    },
  ];

  const handleApprove = async (req: WithdrawalRequestRow) => {
    if (!user?.id) return;
    setBusy(true);
    try {
      await approveWithdrawalRequest(req, user.id);
      toast({ title: "Withdrawal Approved", description: `${req.payload.fullName}'s request has been approved.` });
      setSelected(null);
      await refresh();
    } catch (e) {
      toast({ title: "Approval failed", description: (e as Error).message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async (req: WithdrawalRequestRow, reason: string) => {
    if (!user?.id) return;
    setBusy(true);
    try {
      await rejectWithdrawalRequest(req.id, user.id, reason);
      toast({ title: "Withdrawal Rejected", description: `${req.payload.fullName}'s request has been rejected.`, variant: "destructive" });
      setSelected(null);
      setRejectReason("");
      await refresh();
    } catch (e) {
      toast({ title: "Rejection failed", description: (e as Error).message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveAmount = async (req: WithdrawalRequestRow) => {
    const amount = parseAmountInput(newAmount);
    if (isNaN(amount) || amount <= 0) return;
    const adminCharge = Math.round((100 + amount * 0.001) * 100) / 100;
    setBusy(true);
    try {
      await updateWithdrawalAmount(req.id, req.payload, amount);
      toast({ title: "Amount Updated", description: `Withdrawal amount updated to ₦${formatAmount(amount)}.` });
      setEditAmountOpen(false);
      await refresh();
      setSelected((s) => (s && s.id === req.id
        ? {
            ...s,
            payload: {
              ...s.payload,
              requestedAmount: amount,
              approvedAmount: undefined,
              adminCharge,
            },
          }
        : s));
    } catch (e) {
      toast({ title: "Update failed", description: (e as Error).message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Savings Withdrawals</h1>
        <p className="text-sm text-muted-foreground mt-1">
          {pendingCount} pending request{pendingCount !== 1 ? "s" : ""} awaiting review
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-[200px]">
          <Label className="text-xs text-muted-foreground mb-1 block">Search</Label>
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input placeholder="ID, Staff ID or Name…" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9 h-9" />
          </div>
        </div>
        <div className="w-[130px]">
          <Label className="text-xs text-muted-foreground mb-1 block">Min Amount</Label>
          <Input type="number" placeholder="₦ min" value={minAmount} onChange={(e) => setMinAmount(e.target.value)} className="h-9" />
        </div>
        <div className="w-[130px]">
          <Label className="text-xs text-muted-foreground mb-1 block">Max Amount</Label>
          <Input type="number" placeholder="₦ max" value={maxAmount} onChange={(e) => setMaxAmount(e.target.value)} className="h-9" />
        </div>
        <div className="w-[150px]">
          <Label className="text-xs text-muted-foreground mb-1 block">Status</Label>
          <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as StatusFilter)}>
            <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="Pending">Pending</SelectItem>
              <SelectItem value="Approved">Approved</SelectItem>
              <SelectItem value="Rejected">Rejected</SelectItem>
              <SelectItem value="All">All</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Request ID</TableHead>
              <TableHead>Staff ID</TableHead>
              <TableHead>Full Name</TableHead>
              <TableHead>Source</TableHead>
              <TableHead className="text-right">Amount (₦)</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && (
              <TableRow><TableCell colSpan={7} className="text-center py-10 text-muted-foreground">Loading…</TableCell></TableRow>
            )}
            {!loading && paginatedRows.length === 0 && (
              <TableRow><TableCell colSpan={7} className="text-center py-10 text-muted-foreground">No withdrawal requests match your filters.</TableCell></TableRow>
            )}
            {paginatedRows.map((r) => (
              <TableRow
                key={r.id}
                className={cn("cursor-pointer", r.status === "Pending" && "bg-yellow-50/40 hover:bg-yellow-50/70")}
                onClick={() => { setSelected(r); setEditAmountOpen(false); }}
              >
                <TableCell className="font-mono text-xs">{r.id.slice(0, 8).toUpperCase()}</TableCell>
                <TableCell className="font-mono text-xs">{r.payload.staffId}</TableCell>
                <TableCell className="font-medium">{r.payload.fullName}</TableCell>
                <TableCell><Badge variant="outline" className="text-xs">Monthly Savings</Badge></TableCell>
                <TableCell className="text-right font-mono">{formatAmount(r.payload.requestedAmount ?? 0)}</TableCell>
                <TableCell>{new Date(r.createdAt).toLocaleDateString("en-GB")}</TableCell>
                <TableCell><StatusBadge status={effectiveWithdrawalStatus(r)} /></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <div className="rounded-md border bg-muted/40 px-4 py-2.5 flex flex-col sm:flex-row items-center justify-between gap-2">
        <span className="text-sm text-muted-foreground">
          {filtered.length} request{filtered.length !== 1 ? "s" : ""}
          {filtered.length > PAGE_SIZE && <span> · Page {currentPage} of {totalPages}</span>}
        </span>
        <div className="flex items-center gap-3">
          <span className="text-sm font-semibold text-foreground">
            Total — <span className="font-mono">₦{formatAmount(filteredTotal)}</span>
          </span>
          {totalPages > 1 && (
            <div className="flex items-center gap-1 ml-2">
              <Button variant="outline" size="icon" className="h-7 w-7" disabled={currentPage <= 1} onClick={() => setCurrentPage((p) => p - 1)}><ChevronLeft className="h-4 w-4" /></Button>
              <Button variant="outline" size="icon" className="h-7 w-7" disabled={currentPage >= totalPages} onClick={() => setCurrentPage((p) => p + 1)}><ChevronRight className="h-4 w-4" /></Button>
            </div>
          )}
        </div>
      </div>

      {/* Detail Dialog */}
      <Dialog open={!!selected} onOpenChange={(open) => { if (!open) setSelected(null); }}>
        {selected && (
          <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Wallet className="h-5 w-5 text-primary" />
                Savings Withdrawal — {selected.id.slice(0, 8).toUpperCase()}
              </DialogTitle>
              <DialogDescription>Submitted {new Date(selected.createdAt).toLocaleString("en-GB")}</DialogDescription>
            </DialogHeader>

            <div className="space-y-5 text-sm">
              <div>
                <h3 className="font-semibold text-foreground mb-2">Personal Data</h3>
                <div className="flex items-start gap-4">
                  <div className="grid flex-1 grid-cols-2 gap-x-6 gap-y-2">
                    <div><span className="text-muted-foreground">Staff ID</span><p className="font-medium">{selected.payload.staffId}</p></div>
                    <div><span className="text-muted-foreground">Full Name</span><p className="font-medium">{selected.payload.fullName}</p></div>
                    <div><span className="text-muted-foreground">Phone</span><p className="font-medium">{selected.payload.phone}</p></div>
                    <div><span className="text-muted-foreground">Location</span><p className="font-medium">{selected.payload.location || "-"}</p></div>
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
                ) : balances ? (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {ledgerCards.map((card) => (
                        <button
                          key={card.label}
                          type="button"
                          onClick={() => navigate(card.path)}
                          className="rounded-lg border bg-muted/30 p-2.5 text-left transition hover:border-primary/40 hover:bg-muted/60"
                          title={`Open ${card.label} ledger`}
                        >
                          <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{card.label}</p>
                          <p className="mt-1 text-[9px] font-medium uppercase tracking-widest text-muted-foreground/70">NGN</p>
                          <p className={cn("font-mono text-base font-semibold", card.danger && "text-destructive")}>{formatAmount(card.value)}</p>
                        </button>
                      ))}
                    </div>

                    {selected.status === "Pending" && overdraw && (
                      <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-xs text-destructive">
                        <p className="font-semibold flex items-center gap-1.5"><AlertTriangle className="h-4 w-4" /> Request exceeds posted savings</p>
                        <p className="mt-1">The request plus charge totals {NAIRA}{formatAmount(totalOut)} against a posted monthly savings balance of {NAIRA}{formatAmount(availableSavings)}. Approval will be blocked unless the amount is reduced.</p>
                      </div>
                    )}
                    {selected.status === "Pending" && obligationsAtRisk && (
                      <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
                        <p className="font-semibold flex items-center gap-1.5"><AlertTriangle className="h-4 w-4" /> Obligations at risk</p>
                        <p className="mt-1">After this withdrawal, {NAIRA}{formatAmount(remainingSavings)} would remain against {NAIRA}{formatAmount(obligations)} in loans and credit sales. This is a warning only, not a block; reduce the amount if necessary.</p>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
                    Could not load the member's live ledger. Do not approve until the balances can be verified.
                  </p>
                )}
              </div>

              <Separator />

              <div>
                <h3 className="font-semibold text-foreground mb-2">Withdrawal Details</h3>
                <div className="grid grid-cols-2 gap-x-6 gap-y-2">
                  <div><span className="text-muted-foreground">Source</span><p className="font-medium">Monthly Savings</p></div>
                  <div>
                    <span className="text-muted-foreground">Requested Amount</span>
                    <p className="font-medium flex items-center gap-2">
                      {NAIRA}{formatAmount(selected.payload.requestedAmount ?? 0)}
                      {selected.status === "Pending" && (
                        <button
                          onClick={() => { setEditAmountOpen(true); setNewAmount(formatAmountInput(String(selected.payload.requestedAmount ?? ""))); }}
                          className="text-primary hover:text-primary/80"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </p>
                  </div>
                  {selected.payload.approvedAmount != null && (
                    <div><span className="text-muted-foreground">Approved Amount</span><p className="font-medium text-green-700">{NAIRA}{formatAmount(selected.payload.approvedAmount)}</p></div>
                  )}
                  <div><span className="text-muted-foreground">Admin Charge</span><p className="font-medium">{NAIRA}{formatAmount(chargeOut)}</p></div>
                  <div><span className="text-muted-foreground">Total Debit</span><p className="font-medium">{NAIRA}{formatAmount(totalOut)}</p></div>
                </div>
              </div>

              <Separator />

              <div>
                <h3 className="font-semibold text-foreground mb-2">Personal Account</h3>
                <div className="rounded-md border overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="text-xs">Bank Name</TableHead>
                        <TableHead className="text-xs">Account Name</TableHead>
                        <TableHead className="text-xs">Account Number</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      <TableRow>
                        <TableCell className="text-xs">{selected.payload.personalAccount?.bankName}</TableCell>
                        <TableCell className="text-xs">{selected.payload.personalAccount?.accountName || selected.payload.fullName}</TableCell>
                        <TableCell className="text-xs font-mono">{selected.payload.personalAccount?.accountNumber}</TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </div>
                <p className="text-[11px] text-muted-foreground mt-1.5 flex items-center gap-1">
                  <ShieldAlert className="h-3 w-3" /> Account MUST bear the applicant's personal name. No third-party accounts.
                </p>
              </div>

              <Separator />
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground">Status:</span>
                <StatusBadge status={effectiveWithdrawalStatus(selected)} />
              </div>
              {selected.reviewerNotes && (
                <div>
                  <span className="text-muted-foreground">Remarks</span>
                  <p className="font-medium">{selected.reviewerNotes}</p>
                </div>
              )}
            </div>

            {selected.status === "Pending" && (
              <DialogFooter className="gap-2 mt-2">
                <Button variant="destructive" onClick={() => setConfirmAction("reject")} disabled={busy}>
                  <XCircle className="h-4 w-4 mr-1" /> Reject
                </Button>
                <Button onClick={() => setConfirmAction("approve")} disabled={busy || overdraw} title={overdraw ? "Reduce the amount below the posted savings balance first" : undefined}>
                  <CheckCircle className="h-4 w-4 mr-1" /> Approve
                </Button>
              </DialogFooter>
            )}
          </DialogContent>
        )}
      </Dialog>

      {/* Edit Amount Dialog */}
      <Dialog open={editAmountOpen} onOpenChange={setEditAmountOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Withdrawal Amount</DialogTitle>
            <DialogDescription>Adjust the withdrawal amount for {selected?.payload.fullName}.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label>Withdrawal Amount (₦)</Label>
            <Input type="number" value={newAmount} onChange={(e) => setNewAmount(e.target.value)} autoFocus />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditAmountOpen(false)}>Cancel</Button>
            <Button onClick={() => selected && handleSaveAmount(selected)} disabled={!newAmount || parseAmountInput(newAmount) <= 0 || busy}>
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm Approve / Reject Dialog */}
      <AlertDialog open={!!confirmAction} onOpenChange={(open) => { if (!open) { setConfirmAction(null); setRejectReason(""); } }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmAction === "approve" ? "Confirm Withdrawal Approval" : "Confirm Withdrawal Rejection"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmAction === "approve"
                ? `Approve ${selected?.payload.fullName}'s withdrawal of ₦${formatAmount(selected?.payload.requestedAmount ?? 0)}?`
                : `Reject ${selected?.payload.fullName}'s withdrawal request? This action cannot be undone.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {confirmAction === "reject" && (
            <div className="space-y-2 px-1">
              <Label htmlFor="reject-reason" className="text-sm font-medium">Reason for Rejection <span className="text-destructive">*</span></Label>
              <textarea
                id="reject-reason"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value.slice(0, 500))}
                placeholder="Provide the reason…"
                className="flex min-h-[80px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
              <p className="text-[11px] text-muted-foreground">{rejectReason.length}/500</p>
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className={confirmAction === "reject" ? "bg-destructive text-destructive-foreground hover:bg-destructive/90" : ""}
              disabled={busy || (confirmAction === "reject" && rejectReason.trim().length === 0)}
              onClick={() => {
                if (!selected) return;
                if (confirmAction === "approve") void handleApprove(selected);
                else void handleReject(selected, rejectReason);
                setConfirmAction(null);
              }}
            >
              {confirmAction === "approve" ? "Yes, Approve" : "Yes, Reject"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
