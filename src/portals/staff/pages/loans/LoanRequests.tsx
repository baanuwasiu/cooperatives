import ReverseTransactionButton from "@/portals/staff/components/ReverseTransactionButton";
import { useState, useMemo, useEffect, useCallback } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useLedgerConfig } from "@/portals/staff/context/LedgerConfigContext";
import {
  listLoanRequests,
  approveLoanRequest,
  rejectLoanRequest,
  updateLoanRequestTerms,
  loanCategoryFromSlug,
  type LoanRequestRow,
  type LoanPayload,
} from "@/shared/services/requests";
import { listActiveLoansForMember } from "@/shared/services/requests";
import { getMember, getMemberByStaffId, type MemberRow } from "@/shared/services/members";
import { getMemberAccountBalances, type MemberBalances } from "@/shared/services/memberAccounts";
import { formatAmount } from "@/shared/utils/formatAmount";
import { useToast } from "@/shared/hooks/use-toast";
import { useAuth } from "@/shared/AuthContext";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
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
import { Textarea } from "@/shared/ui/textarea";
import { Badge } from "@/shared/ui/badge";
import { Checkbox } from "@/shared/ui/checkbox";
import { Label } from "@/shared/ui/label";
import { Separator } from "@/shared/ui/separator";
import {
  CheckCircle, XCircle, Pencil, AlertTriangle, Search, ShieldAlert,
  ChevronLeft, ChevronRight, MessageCircle, Loader2, Landmark, User,
} from "lucide-react";
import { cn } from "@/shared/lib/utils";
import { DEFAULT_SALARY_TRANCHES, getAppSettings, salaryTranchesFromSettings, type SalaryTranche } from "@/shared/services/appSettings";
import { fetchProfitRateBands, quoteForTenor, type ProfitRateBand } from "@/shared/services/profitRates";

type StatusFilter = "Pending" | "Approved" | "Rejected" | "Cancelled" | "All";

function StatusBadge({ status }: { status: string }) {
  switch (status) {
    case "Pending": return <Badge variant="outline" className="border-yellow-500 text-yellow-600 bg-yellow-50">Pending</Badge>;
    case "Approved": return <Badge variant="outline" className="border-green-600 text-green-700 bg-green-50">Approved</Badge>;
    case "Rejected": return <Badge variant="outline" className="border-destructive text-destructive bg-destructive/5">Rejected</Badge>;
    case "Cancelled": return <Badge variant="outline" className="border-slate-500 text-slate-700 bg-slate-50">Cancelled</Badge>;
    default: return <Badge variant="outline">{status}</Badge>;
  }
}

function GuarantorStatusBadge({ status }: { status: string }) {
  switch (status) {
    case "accepted": return <Badge className="bg-green-600 text-white">Accepted</Badge>;
    case "pending": return <Badge variant="outline" className="border-yellow-500 text-yellow-600">Pending</Badge>;
    case "declined": return <Badge variant="destructive">Declined</Badge>;
    case "auto-approved": return <Badge variant="outline" className="border-blue-500 text-blue-700 bg-blue-50">Auto-approved by admin</Badge>;
    default: return null;
  }
}

export default function LoanRequests() {
  const { type } = useParams<{ type: string }>();
  const { config } = useLedgerConfig();
  const { toast } = useToast();
  const { user } = useAuth();
  const navigate = useNavigate();
  const actorId = user?.id ?? "";

  const loansCategory = config.categories.find((c) => c.slug === "loans");
  const loanType = loansCategory?.types.find((t) => t.slug === type);
  const label = loanType?.label || type || "Loan";
  const enumCategory = useMemo(() => loanCategoryFromSlug(type), [type]);

  const [rows, setRows] = useState<LoanRequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<LoanRequestRow | null>(null);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [newAmount, setNewAmount] = useState("");
  const [newPeriod, setNewPeriod] = useState("");
  const [editPayees, setEditPayees] = useState<{ accountName: string; bank: string; accountNumber: string; amount: string }[]>([]);
  const [editTranches, setEditTranches] = useState<{ label: string; day: number; amount: string }[]>([]);
  const [overrideEnabled, setOverrideEnabled] = useState(false);
  const [guarantorOverride, setGuarantorOverride] = useState(false);
  const [confirmAction, setConfirmAction] = useState<"approve" | "reject" | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [outstandingByMember, setOutstandingByMember] = useState<Record<string, number>>({});
  const [memberDetail, setMemberDetail] = useState<MemberRow | null>(null);
  const [balances, setBalances] = useState<MemberBalances | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [salaryTrancheDefs, setSalaryTrancheDefs] = useState<SalaryTranche[]>(DEFAULT_SALARY_TRANCHES);
  const [profitBands, setProfitBands] = useState<ProfitRateBand[]>([]);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("Pending");
  const [minAmount, setMinAmount] = useState("");
  const [maxAmount, setMaxAmount] = useState("");

  const refresh = useCallback(async () => {
    if (!enumCategory) { setRows([]); setLoading(false); return; }
    setLoading(true);
    try {
      const list = await listLoanRequests(enumCategory);
      setRows(list);
    } catch (e) {
      toast({ title: "Failed to load", description: (e as Error).message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [enumCategory, toast]);

  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => {
    fetchProfitRateBands().then(setProfitBands).catch(() => setProfitBands([]));
  }, []);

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
        : await getMemberByStaffId(selected.payload?.staffId ?? "");
      if (!active) return;
      setMemberDetail(member);
      if (member) {
        const next = await getMemberAccountBalances(member.id);
        if (active) setBalances(next);
      }
    })()
      .catch(() => { if (active) setBalances(null); })
      .finally(() => { if (active) setDetailLoading(false); });
    return () => { active = false; };
  }, [selected?.id]);

  // Load outstanding loan balances per member (same category) for visible rows
  useEffect(() => {
    const ids = Array.from(new Set(rows.map((r) => r.memberId).filter(Boolean))) as string[];
    let cancelled = false;
    (async () => {
      const out: Record<string, number> = {};
      await Promise.all(
        ids.map(async (mid) => {
          try {
            const loans = await listActiveLoansForMember(mid);
            out[mid] = loans
              .filter((l) => l.categoryCode === enumCategory && l.status === "Active")
              .reduce((s, l) => s + l.balance, 0);
          } catch { out[mid] = 0; }
        })
      );
      if (!cancelled) setOutstandingByMember(out);
    })();
    return () => { cancelled = true; };
  }, [rows, enumCategory]);

  const filtered = useMemo(() => {
    let list = rows;
    if (statusFilter !== "All") list = list.filter((r) => r.status === statusFilter);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter((r) =>
        r.id.toLowerCase().includes(q) ||
        (r.payload?.staffId ?? "").toLowerCase().includes(q) ||
        (r.payload?.fullName ?? "").toLowerCase().includes(q)
      );
    }
    const min = parseFloat(minAmount);
    if (!isNaN(min)) list = list.filter((r) => (r.payload?.amount ?? 0) >= min);
    const max = parseFloat(maxAmount);
    if (!isNaN(max)) list = list.filter((r) => (r.payload?.amount ?? 0) <= max);
    return list;
  }, [rows, statusFilter, search, minAmount, maxAmount]);

  const filteredTotal = useMemo(
    () => filtered.reduce((s, r) => s + (r.payload?.amount ?? 0), 0),
    [filtered],
  );

  const PAGE_SIZE = 10;
  const [currentPage, setCurrentPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  useEffect(() => { setCurrentPage(1); }, [statusFilter, search, minAmount, maxAmount]);
  const paginatedRows = useMemo(
    () => filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE),
    [filtered, currentPage],
  );

  const pendingCount = rows.filter((r) => r.status === "Pending").length;

  const handleApprove = async (req: LoanRequestRow) => {
    setBusy(true);
    try {
      await approveLoanRequest(req, actorId, undefined, guarantorOverride);
      toast({ title: "Loan Approved", description: `${req.payload.fullName}'s ${label} loan approved.` });
      setSelected(null); setOverrideEnabled(false); setGuarantorOverride(false); setConfirmAction(null);
      await refresh();
    } catch (e) {
      toast({ title: "Approval failed", description: (e as Error).message, variant: "destructive" });
    } finally { setBusy(false); }
  };

  const handleReject = async (req: LoanRequestRow, reason: string) => {
    setBusy(true);
    try {
      await rejectLoanRequest(req.id, actorId, reason);
      toast({ title: "Loan Rejected", description: `${req.payload.fullName}'s request was rejected.`, variant: "destructive" });
      setSelected(null); setOverrideEnabled(false); setRejectReason(""); setConfirmAction(null);
      await refresh();
    } catch (e) {
      toast({ title: "Rejection failed", description: (e as Error).message, variant: "destructive" });
    } finally { setBusy(false); }
  };

  useEffect(() => {
    if (!editDialogOpen || !selected || editTranches.length === 0) return;
    const requested = parseFloat(newAmount) || 0;
    const partPay = Number(selected.payload.partPayAmount) || 0;
    const principal = Math.max(0, requested - partPay);
    const period = parseInt(newPeriod, 10) || 0;
    const quote = quoteForTenor(principal, period, profitBands);
    const monthly = quote?.monthly ?? 0;
    if (monthly <= 0) return;
    const count = editTranches.length;
    const share = Math.floor((monthly / count) * 100) / 100;
    const last = Math.round((monthly - share * (count - 1)) * 100) / 100;
    setEditTranches((rows) =>
      rows.map((row, index) => ({
        ...row,
        amount: String(index === count - 1 ? last : share),
      })),
    );
    // Only recalculate when terms change; manual tranche edits remain untouched.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editDialogOpen, newAmount, newPeriod, profitBands, selected?.id]);

  const handleSaveAmount = async (req: LoanRequestRow) => {
    const amount = parseFloat(newAmount);
    const period = parseInt(newPeriod, 10);
    if (isNaN(amount) || amount <= 0) return;
    if (isNaN(period) || period < 1 || period > 24) return;
    const partPay = Number(req.payload.partPayAmount) || 0;
    const principal = amount - partPay;
    if (principal <= 0) {
      toast({ title: "Invalid amount", description: "The amount must be greater than the savings part-payment.", variant: "destructive" });
      return;
    }
    const quote = quoteForTenor(principal, period, profitBands);
    const payees = editPayees.map((p) => ({ ...p, amount: Number(p.amount) || 0 }));
    const payeeTotal = payees.reduce((sum, p) => sum + p.amount, 0);
    if (payeeTotal > principal) {
      toast({ title: "Payee total too high", description: "Payee amounts cannot exceed the net loan disbursement.", variant: "destructive" });
      return;
    }
    setBusy(true);
    try {
      const trancheValues = editTranches.map((t) => ({ label: t.label, day: t.day, amount: Number(t.amount) || 0 }));
      await updateLoanRequestTerms(
        req.id, req.payload, amount, period, payees,
        quote?.rate, trancheValues[0]?.amount ?? 0, trancheValues[1]?.amount ?? 0,
        trancheValues,
      );
      toast({ title: "Loan Terms Updated", description: `Amount: NGN ${formatAmount(amount)}, Period: ${period} months.` });
      setEditDialogOpen(false);
      await refresh();
      const fresh = await listLoanRequests(enumCategory ?? undefined);
      setSelected(fresh.find((r) => r.id === req.id) ?? null);
    } catch (e) {
      toast({ title: "Update failed", description: (e as Error).message, variant: "destructive" });
    } finally { setBusy(false); }
  };

  const trancheLabel = (label: string, day: number) =>
    `${label} Tranche (on the ${day}${day === 1 ? "st" : day === 2 ? "nd" : day === 3 ? "rd" : "th"})`;

  const trancheRowsFor = (payload: any) => {
    if (salaryTrancheDefs.length === 0) return [];
    const amounts = (payload.salaryTranches !== undefined
      ? payload.salaryTranches
      : [
          { amount: payload.firstTrancheAmount ?? 0 },
          { amount: payload.secondTrancheAmount ?? 0 },
        ]).map((row: any) => Number(row.amount) || 0);
    return salaryTrancheDefs.map((tranche, index) => ({
      label: trancheLabel(tranche.label, tranche.day),
      day: tranche.day,
      amount: amounts[index] ?? 0,
    }));
  };

  const ledgerCards = [
    { label: "Monthly savings", value: balances?.totals.monthlySavings ?? 0, path: "/staff/ledgers/savings/monthly" },
    { label: "Target savings", value: balances?.totals.targetSavings ?? 0, path: "/staff/ledgers/savings/target" },
    { label: "Loans outstanding", value: balances?.totals.outstandingLoans ?? 0, path: "/staff/ledgers/loans/regular", danger: true },
    { label: "Credit sales", value: balances?.totals.creditSales ?? 0, path: "/staff/ledgers/purchases/credit-sales", danger: true },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">{label} — Loan Requests</h1>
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
              <SelectItem value="Cancelled">Cancelled</SelectItem>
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
              <TableHead className="text-right">Amount (₦)</TableHead>
              <TableHead>Purpose</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={7} className="text-center py-10">
                <Loader2 className="h-5 w-5 animate-spin mx-auto text-muted-foreground" />
              </TableCell></TableRow>
            ) : paginatedRows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-10 text-muted-foreground">
                  No loan requests match your filters.
                </TableCell>
              </TableRow>
            ) : paginatedRows.map((r) => (
              <TableRow
                key={r.id}
                className={cn("cursor-pointer", r.status === "Pending" && "bg-yellow-50/40 hover:bg-yellow-50/70")}
                onClick={() => { setSelected(r); setEditDialogOpen(false); setOverrideEnabled(false); setGuarantorOverride(false); }}
              >
                <TableCell className="font-mono text-xs">{r.id.slice(0, 8).toUpperCase()}…</TableCell>
                <TableCell>{r.payload?.staffId}</TableCell>
                <TableCell className="font-medium">{r.payload?.fullName}</TableCell>
                <TableCell className="text-right font-mono">{formatAmount(r.payload?.amount ?? 0)}</TableCell>
                <TableCell className="max-w-[180px] truncate">{r.payload?.description}</TableCell>
                <TableCell>{r.createdAt.split("T")[0]}</TableCell>
                <TableCell><StatusBadge status={r.status} /></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Pagination + Total */}
      <div className="rounded-md border bg-muted/40 px-4 py-2.5 flex flex-col sm:flex-row items-center justify-between gap-2">
        <span className="text-sm text-muted-foreground">
          {filtered.length} request{filtered.length !== 1 ? "s" : ""}
          {filtered.length > PAGE_SIZE && <span> · Page {currentPage} of {totalPages}</span>}
        </span>
        <div className="flex items-center gap-3">
          <span className="text-sm font-semibold">
            Total Request Amount — <span className="font-mono">₦{formatAmount(filteredTotal)}</span>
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

      {/* Detail Dialog */}
      <Dialog open={!!selected} onOpenChange={(open) => { if (!open) { setSelected(null); setOverrideEnabled(false); setGuarantorOverride(false); } }}>
        {selected && (() => {
          const p = selected.payload;
          const outstanding = selected.memberId ? (outstandingByMember[selected.memberId] ?? 0) : 0;
          const hasOutstanding = outstanding > 0;
          const guarantorAccepted = p.guarantor?.acceptanceStatus === "accepted";
          const guarantorPending = String(p.guarantor?.acceptanceStatus ?? "pending").toLowerCase() === "pending";
          const canApprove = selected.status === "Pending" && (guarantorAccepted || (guarantorPending && guarantorOverride)) && (!hasOutstanding || overrideEnabled);
          return (
            <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Loan Application — {selected.id.slice(0, 8).toUpperCase()}…</DialogTitle>
                <DialogDescription>Submitted on {selected.createdAt.split("T")[0]}</DialogDescription>
              </DialogHeader>

              {hasOutstanding && (
                <div className="rounded-md border border-destructive/60 bg-destructive/10 p-3 flex items-start gap-2">
                  <ShieldAlert className="h-5 w-5 text-destructive mt-0.5 shrink-0" />
                  <div>
                    <p className="font-semibold text-sm text-destructive">Outstanding {label} Balance: ₦{formatAmount(outstanding)}</p>
                    <p className="text-xs text-destructive/80 mt-0.5">Approval is blocked unless overridden.</p>
                  </div>
                </div>
              )}

              <div className="space-y-5 text-sm">
                <div>
                  <h3 className="font-semibold mb-2">Personal Data</h3>
                  <div className="flex items-start gap-4">
                    <div className="grid flex-1 grid-cols-2 gap-x-6 gap-y-2">
                      <div><span className="text-muted-foreground">Staff ID</span><p className="font-medium">{p.staffId}</p></div>
                      <div><span className="text-muted-foreground">Full Name</span><p className="font-medium">{p.fullName}</p></div>
                      <div><span className="text-muted-foreground">Location</span><p className="font-medium">{p.location || "—"}</p></div>
                      <div><span className="text-muted-foreground">Phone</span><p className="font-medium">{p.phone || "—"}</p></div>
                    </div>
                    <div className="relative flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border bg-muted">
                      <User className="h-9 w-9 text-muted-foreground/50" />
                      {memberDetail?.photo_url && (
                        <img
                          src={memberDetail.photo_url}
                          alt={`${p.fullName} profile`}
                          className="absolute inset-0 h-full w-full object-cover"
                          onError={(e) => { e.currentTarget.style.display = "none"; }}
                        />
                      )}
                    </div>
                  </div>
                </div>

                <Separator />

                <div>
                  <h3 className="font-semibold mb-2 flex items-center gap-1.5">
                    <Landmark className="h-4 w-4 text-primary" /> Balances & Obligations
                  </h3>
                  {detailLoading ? (
                    <div className="py-5 text-center text-muted-foreground">
                      <Loader2 className="mx-auto mb-1.5 h-4 w-4 animate-spin" /> Loading live ledger...
                    </div>
                  ) : balances ? (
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
                  ) : (
                    <p className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
                      Could not load the member's live ledger. Verify balances before approving.
                    </p>
                  )}
                </div>

                <Separator />

                <div>
                  <h3 className="font-semibold mb-2">Loan Details</h3>
                  <div className="grid grid-cols-2 gap-x-6 gap-y-3">
                    <div><span className="text-muted-foreground">Purpose</span><p className="font-medium">{p.description || "—"}</p></div>
                    <div>
                      <span className="text-muted-foreground">Amount</span>
                      <p className="font-medium flex items-center gap-2">
                        NGN {formatAmount(p.amount)}
                        {selected.status === "Pending" && (
                          <button onClick={() => {
                            setEditDialogOpen(true);
                            setNewAmount(String(p.amount));
                            setNewPeriod(String(p.durationMonths));
                            setEditPayees((p.payees ?? []).map((payee) => ({ ...payee, amount: String(payee.amount) })));
                            setEditTranches(trancheRowsFor(p).map((t) => ({
                              label: t.label,
                              day: t.day,
                              amount: String(t.amount),
                            })));
                          }} className="text-primary hover:text-primary/80">
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </p>
                    </div>
                    <div><span className="text-muted-foreground">Period</span><p className="font-medium">{p.durationMonths} months</p></div>
                    <div><span className="text-muted-foreground">Rate</span><p className="font-medium">{(p.profitRate * 100).toFixed(0)}%</p></div>
                    <div><span className="text-muted-foreground">Total Loan</span><p className="font-medium font-mono">NGN {formatAmount(p.totalAmount)}</p></div>
                    <div><span className="text-muted-foreground">Total Recovery</span><p className="font-medium font-mono">NGN {formatAmount(p.monthlyRecovery)}</p></div>
                    {trancheRowsFor(p).map((tranche) => (
                      <div key={tranche.label}>
                        <span className="text-muted-foreground">{tranche.label}</span>
                        <p className="font-medium font-mono">NGN {formatAmount(tranche.amount)}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <Separator />

                <div>
                  <h3 className="font-semibold mb-2">Guarantor Details</h3>
                  <div className="grid grid-cols-2 gap-x-6 gap-y-2">
                    <div><span className="text-muted-foreground">Full Name & ID</span><p className="font-medium">{p.guarantor.fullName} ({p.guarantor.staffId})</p></div>
                    <div>
                      <span className="text-muted-foreground">Phone</span>
                      <p className="font-medium flex items-center gap-2">
                        {p.guarantor.phone}
                        {p.guarantor.phone && (
                          <a
                            href={`https://wa.me/${p.guarantor.phone.replace(/\D/g, "").replace(/^0/, "234")}?text=${encodeURIComponent(
                              `Hello ${p.guarantor.fullName}, this is a confirmation request from Cooperative Limited regarding the loan application by ${p.fullName} (${p.staffId}) for ₦${formatAmount(p.amount)}. You have been listed as guarantor. Please confirm.`
                            )}`}
                            target="_blank" rel="noopener noreferrer"
                            className="inline-flex items-center justify-center h-6 w-6 rounded-full bg-[#25D366] text-white hover:opacity-90 transition"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                          </a>
                        )}
                      </p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Acceptance Status</span>
                      <div className="mt-0.5"><GuarantorStatusBadge status={p.guarantor.acceptanceStatus} /></div>
                      {selected.status === "Pending" && guarantorPending && !guarantorAccepted && (
                        <label className="mt-2 flex items-center gap-2 text-xs cursor-pointer">
                          <Checkbox checked={guarantorOverride} onCheckedChange={(v) => setGuarantorOverride(!!v)} />
                          <span>Override guarantor acceptance</span>
                        </label>
                      )}
                    </div>
                  </div>
                </div>

                {hasOutstanding && selected.status === "Pending" && (
                  <div className="rounded-md border border-yellow-400 bg-yellow-50 p-3 flex items-start gap-2">
                    <AlertTriangle className="h-4 w-4 text-yellow-600 mt-0.5 shrink-0" />
                    <div className="text-xs flex-1">
                      <p className="font-semibold text-yellow-800">Outstanding {label} balance of ₦{formatAmount(outstanding)}</p>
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

                <Separator />

                <div>
                  <h3 className="font-semibold mb-2">Payee Accounts</h3>
                  {p.payees?.length ? (
                    <div className="rounded-md border overflow-hidden">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="text-xs">Bank</TableHead>
                            <TableHead className="text-xs">Account Name</TableHead>
                            <TableHead className="text-xs">Account No.</TableHead>
                            <TableHead className="text-xs text-right">Amount</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {p.payees.map((acc, i) => (
                            <TableRow key={i}>
                              <TableCell className="text-xs">{acc.bank}</TableCell>
                              <TableCell className="text-xs">{acc.accountName}</TableCell>
                              <TableCell className="text-xs font-mono">{acc.accountNumber}</TableCell>
                              <TableCell className="text-xs text-right font-mono">₦{formatAmount(acc.amount)}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  ) : <p className="text-muted-foreground text-xs">No payees provided.</p>}
                  <p className="text-[11px] text-muted-foreground mt-1.5 flex items-center gap-1">
                    <ShieldAlert className="h-3 w-3" /> None of the listed accounts may bear the applicant's personal name.
                  </p>
                </div>

                <Separator />
                <div className="flex items-center gap-2">
                  <span className="text-muted-foreground">Status:</span>
                  <StatusBadge status={selected.status} />
                </div>
                {selected.reviewerNotes && (
                  <div>
                    <span className="text-muted-foreground">Reviewer Notes</span>
                    <p className="font-medium">{selected.reviewerNotes}</p>
                  </div>
                )}
              </div>

              {selected.status === "Approved" && (
                <ReverseTransactionButton
                  kind="loan"
                  requestId={selected.id}
                  onDone={() => { setSelected(null); refresh(); }}
                />
              )}
              {selected.status === "Pending" && (
                <>
                  <DialogFooter className="gap-2 sm:gap-0 mt-2">
                    <Button variant="destructive" onClick={() => setConfirmAction("reject")} disabled={busy}>
                      <XCircle className="h-4 w-4 mr-1" /> Reject
                    </Button>
                    <Button onClick={() => setConfirmAction("approve")} disabled={!canApprove || busy}>
                      <CheckCircle className="h-4 w-4 mr-1" /> Approve
                    </Button>
                  </DialogFooter>
                </>
              )}
            </DialogContent>
          );
        })()}
      </Dialog>

      {/* Edit Terms */}
      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Loan Terms</DialogTitle>
            <DialogDescription>
              Adjust amount and/or repayment period for {selected?.payload?.fullName}. Tranche amounts will be recalculated proportionally.
            </DialogDescription>
          </DialogHeader>
          {selected && (() => {
            const requested = parseFloat(newAmount) || 0;
            const partPay = Number(selected.payload.partPayAmount) || 0;
            const principal = Math.max(0, requested - partPay);
            const period = parseInt(newPeriod, 10) || 0;
            const quote = quoteForTenor(principal, period, profitBands);
            const rate = quote?.rate ?? (Number(selected.payload.profitRate) || 0);
            const total = quote?.total ?? principal * (1 + rate);
            const monthly = quote?.monthly ?? (period > 0 ? total / period : 0);
            const payeeTotal = editPayees.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
            return (
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label>Requested Loan Amount (NGN)</Label>
                  <Input type="number" value={newAmount} onChange={(e) => setNewAmount(e.target.value)} autoFocus />
                </div>
                <div className="space-y-2">
                  <Label>Repayment Period (months)</Label>
                  <Input type="number" min={1} max={24} value={newPeriod} onChange={(e) => {
                    const v = e.target.value;
                    if (v === "" || (parseInt(v, 10) >= 0 && parseInt(v, 10) <= 24)) setNewPeriod(v);
                  }} />
                </div>
                <div className="rounded-md border bg-muted/30 p-3 text-xs space-y-1">
                  <div className="flex justify-between"><span className="text-muted-foreground">Financed principal</span><span>NGN {formatAmount(principal)}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Profit ({(rate * 100).toFixed(0)}%)</span><span>NGN {formatAmount(total - principal)}</span></div>
                  <div className="flex justify-between font-semibold"><span>Total repayable</span><span>NGN {formatAmount(total)}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Monthly recovery</span><span>NGN {formatAmount(monthly)}</span></div>
                </div>
                <div className="space-y-2">
                  <Label>Recovery Tranches</Label>
                  {editTranches.map((tranche, index) => (
                    <div key={`${tranche.label}-${tranche.day}`} className="grid grid-cols-[1fr_120px] items-end gap-2">
                      <div className="text-xs text-muted-foreground">{tranche.label}</div>
                      <Input type="number" value={tranche.amount} onChange={(e) => {
                        const value = Number(e.target.value) || 0;
                        setEditTranches((rows) => {
                          const others = Math.max(1, rows.length - 1);
                          return rows.map((row, i) => {
                            if (i === index) return { ...row, amount: e.target.value };
                            return { ...row, amount: String(Math.max(0, monthly - value) / others) };
                          });
                        });
                      }} />
                    </div>
                  ))}
                </div>
                <div className="space-y-2">
                  <Label>Payee Amounts</Label>
                  {editPayees.map((payee, index) => (
                    <div key={`${payee.accountNumber}-${index}`} className="rounded-md border p-2 space-y-1">
                      <p className="text-xs font-medium">{payee.accountName} · {payee.bank} · <span className="font-mono">{payee.accountNumber}</span></p>
                      <Input type="number" value={payee.amount} onChange={(e) => setEditPayees((rows) => rows.map((row, i) => i === index ? { ...row, amount: e.target.value } : row))} placeholder="Payee amount" />
                    </div>
                  ))}
                  <p className={cn("text-[11px]", payeeTotal > principal ? "text-destructive" : "text-muted-foreground")}>Payee total: NGN {formatAmount(payeeTotal)} / disbursement NGN {formatAmount(principal)}</p>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setEditDialogOpen(false)} disabled={busy}>Cancel</Button>
                  <Button onClick={() => handleSaveAmount(selected)} disabled={busy || requested <= partPay || payeeTotal > principal}>Save</Button>
                </DialogFooter>
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* Confirm Approve/Reject */}
      <AlertDialog open={!!confirmAction} onOpenChange={(o) => { if (!o) { setConfirmAction(null); setRejectReason(""); } }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmAction === "approve" ? "Approve Loan Request" : "Reject Loan Request"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmAction === "approve"
                ? "This will create the loan record and notify the member."
                : "Provide a reason — it will be shared with the member."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {confirmAction === "reject" && (
            <Textarea
              placeholder="Reason for rejection…"
              value={rejectReason} onChange={(e) => setRejectReason(e.target.value)}
              rows={3}
            />
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy || (confirmAction === "reject" && !rejectReason.trim())}
              onClick={() => {
                if (!selected || !confirmAction) return;
                if (confirmAction === "approve") handleApprove(selected);
                else handleReject(selected, rejectReason);
              }}
              className={confirmAction === "reject" ? "bg-destructive text-destructive-foreground hover:bg-destructive/90" : ""}
            >
              {confirmAction === "approve" ? "Approve" : "Reject"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
