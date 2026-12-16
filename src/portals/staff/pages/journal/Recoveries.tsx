import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle, CalendarDays, CheckCircle2, ChevronDown, ChevronRight, Download,
  FileSpreadsheet, History, Landmark, Loader2, Lock, RefreshCw, Search, ShieldCheck,
  ShoppingCart, Upload, Wallet,
} from "lucide-react";
import { toast } from "sonner";
import {
  downloadRecoveryDiscrepancies, downloadRecoveryExport, downloadRecoveryTemplate,
  generateRecovery, getRecoveryBatch, listRecoveryBatchesNew, listRecoveryUnmatchedNew,
  postRecoveryBatchNew, resolveRecoveryUnmatched, saveBlob, uploadRecoveryFile,
  discardRecoveryBatch, type RecoveryBatch, type RecoveryLine, type RecoveryTranche,
  type RecoveryUnmatched,
} from "@/shared/services/recoveryRuns";
import { useAuth } from "@/shared/AuthContext";
import { listAdminUsers, type StaffUser } from "@/shared/services/staffUsers";
import { formatAmount } from "@/shared/utils/formatAmount";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/shared/ui/alert-dialog";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/shared/ui/select";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/shared/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/shared/ui/sheet";
import {
  Pagination, PaginationContent, PaginationItem, PaginationNext, PaginationPrevious,
} from "@/shared/ui/pagination";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const YEARS = [2025, 2026, 2027];
const PAGE_SIZE = 50;

function statusClass(status: string) {
  if (status === "Processed") return "bg-emerald-100 text-emerald-800";
  if (status === "PendingApproval") return "bg-amber-100 text-amber-800";
  if (status === "Rejected") return "bg-red-100 text-red-800";
  if (status === "Uploaded") return "bg-sky-100 text-sky-800";
  return "bg-slate-100 text-slate-700";
}

function statusLabel(status: string) {
  return status === "PendingApproval" ? "Pending Approval" : status;
}

function monthName(month: number | null) {
  return month ? MONTHS[month - 1] : "—";
}

export default function Recoveries() {
  const { user } = useAuth();
  const now = new Date();
  const [year, setYear] = useState(String(now.getFullYear()));
  const [month, setMonth] = useState(String(now.getMonth() + 1).padStart(2, "0"));
  const [tranche, setTranche] = useState<RecoveryTranche>("first");
  const [batches, setBatches] = useState<RecoveryBatch[]>([]);
  const [batch, setBatch] = useState<RecoveryBatch | null>(null);
  const [unmatched, setUnmatched] = useState<RecoveryUnmatched[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [confirmProcess, setConfirmProcess] = useState(false);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [activeTab, setActiveTab] = useState("process");
  const [approvers, setApprovers] = useState<StaffUser[]>([]);
  const [approverId, setApproverId] = useState("");
  const [processDate, setProcessDate] = useState("");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyDetail, setHistoryDetail] = useState<RecoveryBatch | null>(null);
  const [discardTarget, setDiscardTarget] = useState<RecoveryBatch | null>(null);
  const [discardBusy, setDiscardBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const selectedYear = Number(year);
  const selectedMonth = Number(month);
  const periodLabel = `${monthName(selectedMonth)} ${selectedYear} · ${tranche === "first" ? "First Tranche" : "Second Tranche"}`;

  async function refreshAll() {
    setRefreshing(true);
    try {
      const [batchRows, unmatchedRows] = await Promise.all([
        listRecoveryBatchesNew(),
        listRecoveryUnmatchedNew(),
      ]);
      setBatches(batchRows);
      setUnmatched(unmatchedRows);
      return batchRows;
    } catch (error: any) {
      toast.error("Could not load recoveries", { description: error.message });
      return [];
    } finally {
      setRefreshing(false);
    }
  }

  async function loadSelection(sync = false) {
    setLoading(true);
    try {
      const rows = sync ? await refreshAll() : batches;
      const match = rows.find(
        (row) => row.year === selectedYear && row.month === selectedMonth && row.tranche === tranche,
      );
      if (match) {
        const detail = await getRecoveryBatch(match.id);
        setBatch(detail);
      } else {
        setBatch(null);
      }
    } catch (error: any) {
      toast.error("Could not load recovery period", { description: error.message });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    listAdminUsers()
      .then((rows) => setApprovers(rows.filter((row) => String(row.userId) !== String(user?.id ?? ""))))
      .catch(() => setApprovers([]));
    (async () => {
      const rows = await refreshAll();
      setLoading(false);
      const match = rows.find(
        (row) => row.year === Number(year) && row.month === Number(month) && row.tranche === tranche,
      );
      if (match) {
        getRecoveryBatch(match.id).then(setBatch).catch(() => {});
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!batches.length) return;
    setPage(1);
    setExpanded(new Set());
    const match = batches.find(
      (row) => row.year === selectedYear && row.month === selectedMonth && row.tranche === tranche,
    );
    if (match) {
      if (batch?.id !== match.id) {
        getRecoveryBatch(match.id).then(setBatch).catch(() => setBatch(null));
      }
    } else if (batch && (
      batch.year !== selectedYear || batch.month !== selectedMonth || batch.tranche !== tranche
    )) {
      setBatch(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, month, tranche]);

  async function handleGenerate() {
    setGenerating(true);
    try {
      const next = await generateRecovery(selectedYear, selectedMonth, tranche);
      setBatch(next);
      await refreshAll();
      toast.success(`${periodLabel} expected schedule generated`, {
        description: `${next.lines.length} active members · ₦${formatAmount(next.totalExpected)}`,
      });
    } catch (error: any) {
      toast.error("Could not generate schedule", { description: error.message });
    } finally {
      setGenerating(false);
    }
  }

  async function handleUpload(file?: File | null) {
    if (!file) return;
    if (!batch) return toast.error("Generate the expected schedule first");
    if (batch.posted) return toast.error("This recovery period is processed and locked");
    setUploading(true);
    try {
      const next = await uploadRecoveryFile(batch.id, file);
      setBatch(next);
      await refreshAll();
      toast.success("Finance schedule mapped", {
        description: `${next.uploadedFilename ?? file.name} · ₦${formatAmount(next.totalActual)} actual`,
      });
    } catch (error: any) {
      toast.error("Upload failed", { description: error.message });
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function handlePost() {
    if (!batch || !approverId) return;
    setProcessing(true);
    try {
      const next = await postRecoveryBatchNew(batch.id, approverId, processDate);
      setBatch(next);
      await refreshAll();
      setConfirmProcess(false);
      setApproverId("");
      toast.success("Recovery journal submitted for approval", {
        description: "It is waiting in Journal Entries for the selected approver.",
      });
    } catch (error: any) {
      toast.error("Could not submit recovery journal", { description: error.message });
    } finally {
      setProcessing(false);
    }
  }

  async function handleDiscard() {
    if (!discardTarget) return;
    setDiscardBusy(true);
    try {
      await discardRecoveryBatch(discardTarget.id);
      const discardedId = discardTarget.id;
      setDiscardTarget(null);
      if (batch?.id === discardedId) setBatch(null);
      await refreshAll();
      toast.success("Recovery schedule discarded");
    } catch (error: any) {
      toast.error("Could not discard schedule", { description: error.message });
    } finally {
      setDiscardBusy(false);
    }
  }

  async function openHistory(row: RecoveryBatch) {
    try {
      const detail = await getRecoveryBatch(row.id);
      setHistoryDetail(detail);
      setHistoryOpen(true);
    } catch (error: any) {
      toast.error("Could not open recovery history", { description: error.message });
    }
  }

  async function resumeBatch(row: RecoveryBatch) {
    try {
      const detail = await getRecoveryBatch(row.id);
      if (row.year) setYear(String(row.year));
      if (row.month) setMonth(String(row.month).padStart(2, "0"));
      setTranche(row.tranche);
      setBatch(detail);
      setHistoryOpen(false);
      setActiveTab("process");
      setPage(1);
    } catch (error: any) {
      toast.error("Could not resume recovery", { description: error.message });
    }
  }

  async function handleRefresh() {
    await refreshAll();
    if (batch) {
      try {
        setBatch(await getRecoveryBatch(batch.id));
      } catch {
        setBatch(null);
      }
    }
  }

  async function handleResolve(row: RecoveryUnmatched) {
    setResolvingId(row.id);
    try {
      await resolveRecoveryUnmatched(row.id);
      await refreshAll();
      if (batch?.id === row.batchId) setBatch(await getRecoveryBatch(row.batchId!));
      toast.success("Suspense recovery allocated", {
        description: `${row.staffId} credited to monthly savings.`,
      });
    } catch (error: any) {
      toast.error("Could not allocate suspense line", { description: error.message });
    } finally {
      setResolvingId(null);
    }
  }

  async function handleDownload(kind: "finance" | "detail" | "discrepancies" | "template") {
    try {
      let blob: Blob;
      let filename: string;
      if (kind === "template") {
        blob = await downloadRecoveryTemplate();
        filename = "recovery-upload-template.xlsx";
      } else if (!batch) return;
      else if (kind === "discrepancies") {
        blob = await downloadRecoveryDiscrepancies(batch.id);
        filename = `${batch.batchNo}-discrepancies.xlsx`;
      } else {
        blob = await downloadRecoveryExport(batch.id, kind);
        filename = `${batch.batchNo}-${kind}.xlsx`;
      }
      saveBlob(blob, filename);
    } catch (error: any) {
      toast.error("Download failed", { description: error.message });
    }
  }

  const lines = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (batch?.lines ?? []).filter((line) =>
      !q || line.staffId.toLowerCase().includes(q) || line.employeeName.toLowerCase().includes(q)
    );
  }, [batch, search]);
  const totalPages = Math.max(1, Math.ceil(lines.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedLines = lines.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const pendingUnmatched = unmatched.filter((row) => row.status === "pending");
  const mismatches = (batch?.lines ?? []).filter((line) => line.classification !== "match").length
    + (batch?.unmatched ?? []).filter((row) => row.status === "pending").length;

  const toggle = (id: string) => {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Recoveries</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Generate salary-recovery schedules, map the finance Excel return, reconcile discrepancies and post the recovery journal.
          </p>
        </div>
        <Button variant="outline" onClick={() => void handleRefresh()} disabled={refreshing}>
          {refreshing ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-1.5 h-4 w-4" />}
          Refresh
        </Button>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="process">Process Recovery</TabsTrigger>
          <TabsTrigger value="pending" className="gap-1.5">
            Pending Recoveries
            {pendingUnmatched.length > 0 && (
              <Badge variant="destructive" className="text-[10px]">{pendingUnmatched.length}</Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="history" className="gap-1.5"><History className="h-3.5 w-3.5" /> History</TabsTrigger>
        </TabsList>

        <TabsContent value="process" className="mt-4 space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base"><CalendarDays className="h-4 w-4" /> Select Recovery Period</CardTitle>
              <CardDescription>Year, month and salary tranche are the recovery run key.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 md:grid-cols-3">
                <div className="space-y-1.5">
                  <Label>Year</Label>
                  <Select value={year} onValueChange={setYear}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{YEARS.map((item) => <SelectItem key={item} value={String(item)}>{item}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Month</Label>
                  <Select value={month} onValueChange={setMonth}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{MONTHS.map((item, index) => <SelectItem key={item} value={String(index + 1).padStart(2, "0")}>{item}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Tranche</Label>
                  <Select value={tranche} onValueChange={(value) => setTranche(value as RecoveryTranche)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="first">First tranche</SelectItem>
                      <SelectItem value="second">Second tranche</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-muted-foreground">
                  Active members only. Savings use the mandate for this tranche; loans and purchases use their approved tranche split and repayment schedule.
                </p>
                <Button onClick={handleGenerate} disabled={generating || loading || batch?.posted || batch?.status === "PendingApproval"}>
                  {generating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ShieldCheck className="mr-2 h-4 w-4" />}
                  {batch ? "Regenerate Expected Schedule" : "Generate Expected Schedule"}
                </Button>
              </div>
            </CardContent>
          </Card>

          {loading ? (
            <div className="py-12 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" /></div>
          ) : !batch ? (
            <Card><CardContent className="py-12 text-center text-sm text-muted-foreground">
              No schedule exists for {periodLabel}. Generate the expected schedule to begin.
            </CardContent></Card>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <Metric label="Expected Recovery" value={batch.totalExpected} icon={Wallet} />
                <Metric label="Actual Remittance" value={batch.totalActual} icon={Landmark} />
                <Metric label="Headcount" value={String(batch.lines.length)} icon={CheckCircle2} count />
                <Metric label="Discrepancies" value={String(mismatches)} icon={AlertTriangle} count tone={mismatches > 0 ? "warn" : undefined} />
              </div>

              <Card>
                <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div>
                    <p className="text-sm font-semibold">{periodLabel}</p>
                    <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span className={`rounded-full px-2 py-0.5 font-medium ${statusClass(batch.status)}`}>{statusLabel(batch.status)}</span>
                      <span className="font-mono">{batch.batchNo}</span>
                      {batch.recoveryDate && <span>· Recovery date: {batch.recoveryDate}</span>}
                      {batch.uploadedFilename && <span>· {batch.uploadedFilename}</span>}
                      {batch.posted && <span className="inline-flex items-center gap-1 text-emerald-700"><Lock className="h-3 w-3" /> Locked</span>}
                    </p>
                    {batch.journal?.reference && (
                      <p className="mt-1 text-xs">Recovery journal: <strong className="font-mono">{batch.journal.reference}</strong></p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" onClick={() => void handleDownload("finance")}>
                      <Download className="mr-1.5 h-3.5 w-3.5" /> Finance Schedule
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => void handleDownload("detail")}>
                      <Download className="mr-1.5 h-3.5 w-3.5" /> Detailed Schedule
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => void handleDownload("template")}>
                      <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5" /> Upload Template
                    </Button>
                    <Button size="sm" variant="outline" disabled={uploading || batch.posted || batch.status === "PendingApproval"} onClick={() => fileRef.current?.click()}>
                      {uploading ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Upload className="mr-1.5 h-3.5 w-3.5" />}
                      Upload Finance Excel
                    </Button>
                    <input
                      ref={fileRef}
                      type="file"
                      accept=".xlsx"
                      className="hidden"
                      onChange={(event) => void handleUpload(event.target.files?.[0])}
                    />
                    {batch.uploadedAt && !batch.posted && (
                      <Button size="sm" variant="outline" onClick={() => void handleDownload("discrepancies")}>
                        <Download className="mr-1.5 h-3.5 w-3.5" /> Discrepancy Sheet
                      </Button>
                    )}
                    <Button
                      size="sm"
                      disabled={!batch.uploadedAt || batch.posted || batch.status === "PendingApproval" || processing}
                      onClick={() => {
                        setApproverId("");
                        setProcessDate(
                          batch.recoveryDate || `${selectedYear}-${String(selectedMonth).padStart(2, "0")}-01`,
                        );
                        setConfirmProcess(true);
                      }}
                    >
                      {processing ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="mr-1.5 h-3.5 w-3.5" />}
                      {batch.status === "PendingApproval" ? "Awaiting Approval" : "Submit for Approval"}
                    </Button>
                  </div>
                </CardContent>
              </Card>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative max-w-sm flex-1">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    className="pl-9"
                    placeholder="Search Staff ID or employee name…"
                    value={search}
                    onChange={(event) => { setSearch(event.target.value); setPage(1); }}
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  Expected: ₦{formatAmount(batch.totalExpected)} · Actual: ₦{formatAmount(batch.totalActual)}
                </p>
              </div>

              <div className="overflow-hidden rounded-lg border bg-card">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-primary">
                      <TableHead className="w-10" />
                      <TableHead className="!text-primary-foreground">Staff ID</TableHead>
                      <TableHead className="!text-primary-foreground">Employee Name</TableHead>
                      <TableHead className="text-right !text-primary-foreground">Monthly Savings</TableHead>
                      <TableHead className="text-right !text-primary-foreground">Target Savings</TableHead>
                      <TableHead className="text-right !text-primary-foreground">Loans</TableHead>
                      <TableHead className="text-right !text-primary-foreground">Purchases</TableHead>
                      <TableHead className="text-right !text-primary-foreground">Expected</TableHead>
                      <TableHead className="text-right !text-primary-foreground">Actual</TableHead>
                      <TableHead className="text-right !text-primary-foreground">Variance</TableHead>
                      <TableHead className="!text-primary-foreground">Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pagedLines.length === 0 ? (
                      <TableRow><TableCell colSpan={11} className="py-10 text-center text-muted-foreground">No active members in this schedule.</TableCell></TableRow>
                    ) : pagedLines.map((line) => (
                      <RecoveryLineRow
                        key={line.id}
                        line={line}
                        loanTypes={batch.loanTypes ?? []}
                        purchaseTypes={batch.purchaseTypes ?? ["Credit Purchase"]}
                        open={expanded.has(line.id)}
                        onToggle={() => toggle(line.id)}
                      />
                    ))}
                    {batch.unmatched.map((row) => (
                      <TableRow key={`unmatched-${row.id}`} className="bg-amber-50/60 hover:bg-amber-50">
                        <TableCell />
                        <TableCell className="font-mono text-xs">{row.staffId}</TableCell>
                        <TableCell>
                          <p className="text-sm font-medium">{row.employeeName || "Unknown employee"}</p>
                          <p className="text-[11px] text-muted-foreground">{row.reason}</p>
                        </TableCell>
                        <TableCell className="text-right text-muted-foreground">—</TableCell>
                        <TableCell className="text-right text-muted-foreground">—</TableCell>
                        <TableCell className="text-right text-muted-foreground">—</TableCell>
                        <TableCell className="text-right text-muted-foreground">—</TableCell>
                        <TableCell className="text-right text-muted-foreground">—</TableCell>
                        <TableCell className="text-right font-mono text-sm">₦{formatAmount(row.amount)}</TableCell>
                        <TableCell className="text-right font-mono text-xs text-emerald-700">+₦{formatAmount(row.amount)}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className="border-amber-300 bg-amber-100 text-amber-900">
                            {row.reason === "Member is not active" ? "Inactive" : "Unknown ID"}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="flex flex-col items-center justify-between gap-2 sm:flex-row">
                <p className="text-xs text-muted-foreground">
                  Showing {lines.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, lines.length)} of {lines.length} employees
                </p>
                <Pagination className="mx-0 w-auto">
                  <PaginationContent>
                    <PaginationItem><PaginationPrevious onClick={() => setPage((value) => Math.max(1, value - 1))} className={safePage === 1 ? "pointer-events-none opacity-50" : "cursor-pointer"} /></PaginationItem>
                    <PaginationItem><span className="px-3 text-xs text-muted-foreground">{safePage} / {totalPages}</span></PaginationItem>
                    <PaginationItem><PaginationNext onClick={() => setPage((value) => Math.min(totalPages, value + 1))} className={safePage === totalPages ? "pointer-events-none opacity-50" : "cursor-pointer"} /></PaginationItem>
                  </PaginationContent>
                </Pagination>
              </div>
            </>
          )}
        </TabsContent>

        <TabsContent value="pending" className="mt-4 space-y-3">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Pending Recoveries / Suspense</CardTitle>
              <CardDescription>
                Finance included staff IDs that could not be matched to active members. When the member record exists, allocate the amount from Recovery Suspense to their monthly savings.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Staff ID</TableHead>
                    <TableHead>Employee Name</TableHead>
                    <TableHead>Period</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead>Reason</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {unmatched.length === 0 ? (
                    <TableRow><TableCell colSpan={7} className="py-10 text-center text-muted-foreground">No pending recoveries.</TableCell></TableRow>
                  ) : unmatched.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="font-mono text-xs">{row.staffId}</TableCell>
                      <TableCell>{row.employeeName || "—"}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{row.batchNo ?? "—"}</TableCell>
                      <TableCell className="text-right font-mono text-sm">₦{formatAmount(row.amount)}</TableCell>
                      <TableCell className="text-xs">{row.reason}</TableCell>
                      <TableCell>
                        <Badge variant={row.status === "resolved" ? "secondary" : "outline"}>
                          {row.status === "resolved" ? `Resolved ${row.resolutionJournal ? `· ${row.resolutionJournal}` : ""}` : "Pending"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        {row.status === "pending" ? (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={resolvingId === row.id}
                            onClick={() => void handleResolve(row)}
                          >
                            {resolvingId === row.id && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                            Resolve to Savings
                          </Button>
                        ) : (
                          <span className="text-[11px] text-muted-foreground">Allocated</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="history" className="mt-4">
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Batch</TableHead>
                    <TableHead>Period</TableHead>
                    <TableHead>Tranche</TableHead>
                    <TableHead className="text-right">Expected</TableHead>
                    <TableHead className="text-right">Actual</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Journal</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {batches.length === 0 ? (
                    <TableRow><TableCell colSpan={8} className="py-10 text-center text-muted-foreground">No recovery history yet.</TableCell></TableRow>
                  ) : batches.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="font-mono text-xs">{row.batchNo}</TableCell>
                      <TableCell>{monthName(row.month)} {row.year ?? ""}</TableCell>
                      <TableCell className="text-xs">{row.tranche === "first" ? "First" : "Second"}</TableCell>
                      <TableCell className="text-right font-mono text-xs">₦{formatAmount(row.totalExpected)}</TableCell>
                      <TableCell className="text-right font-mono text-xs">₦{formatAmount(row.totalActual)}</TableCell>
                      <TableCell><Badge variant="outline" className={statusClass(row.status)}>{statusLabel(row.status)}</Badge></TableCell>
                      <TableCell className="font-mono text-xs">{row.journal?.reference ?? "—"}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1.5">
                          <Button size="sm" variant="outline" onClick={() => void openHistory(row)}>
                            Open
                          </Button>
                          {["Generated", "Uploaded", "Rejected"].includes(row.status) && !row.posted && (
                            <>
                              <Button size="sm" onClick={() => void resumeBatch(row)}>
                                Resume
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="text-destructive"
                                onClick={() => setDiscardTarget(row)}
                              >
                                Discard
                              </Button>
                            </>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <AlertDialog open={confirmProcess} onOpenChange={setConfirmProcess}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Submit recovery journal for approval</AlertDialogTitle>
            <AlertDialogDescription>
              This prepares the recovery journal for {periodLabel}. Under/over amounts are adjusted through members' monthly savings accounts, unknown IDs remain in Recovery Suspense, and the journal is sent to the selected approver. The period locks after approval.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-1.5 py-1">
            <Label>Approver</Label>
            <Select value={approverId} onValueChange={setApproverId}>
              <SelectTrigger><SelectValue placeholder="Select an approver" /></SelectTrigger>
              <SelectContent>
                {approvers.map((approver) => (
                  <SelectItem key={approver.userId} value={String(approver.userId)}>
                    {`${approver.firstName} ${approver.lastName}`.trim() || approver.staffId || approver.userId} · {approver.role}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {approvers.length === 0 && (
              <p className="text-xs text-muted-foreground">No other administrator or accountant account is available as approver.</p>
            )}
          </div>
          <div className="space-y-1.5 py-1">
            <Label>Recovery date (optional)</Label>
            <Input
              type="date"
              value={processDate}
              onChange={(event) => setProcessDate(event.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Used as the journal date and the date on any later suspense allocation. Leave blank to use the first day of the period.
            </p>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={processing}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(event) => { event.preventDefault(); void handlePost(); }}
              disabled={processing || !approverId}
            >
              {processing ? "Submitting..." : "Submit for Approval"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={Boolean(discardTarget)} onOpenChange={(open) => { if (!open) setDiscardTarget(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard recovery schedule?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes {discardTarget?.batchNo} and its expected lines from the recovery history. It cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={discardBusy}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(event) => { event.preventDefault(); void handleDiscard(); }}
              disabled={discardBusy}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {discardBusy ? "Discarding..." : "Discard Schedule"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-[97vw]">
          <SheetHeader>
            <SheetTitle>Recovery History · {historyDetail?.batchNo ?? ""}</SheetTitle>
            <SheetDescription>
              {historyDetail
                ? `${monthName(historyDetail.month)} ${historyDetail.year ?? ""} · ${historyDetail.tranche === "first" ? "First Tranche" : "Second Tranche"} · ${statusLabel(historyDetail.status)}${historyDetail.recoveryDate ? ` · Recovery date ${historyDetail.recoveryDate}` : ""}`
                : "Recovery period detail"}
            </SheetDescription>
          </SheetHeader>
          {historyDetail && (
            <div className="mt-4 space-y-4">
              <div className="grid gap-3 sm:grid-cols-4">
                <div className="rounded-lg border bg-muted/30 p-3">
                  <p className="text-[11px] text-muted-foreground">Recovery date</p>
                  <p className="font-mono text-base font-bold">{historyDetail.recoveryDate ?? "Period start"}</p>
                </div>
                <div className="rounded-lg border bg-muted/30 p-3">
                  <p className="text-[11px] text-muted-foreground">Expected</p>
                  <p className="font-mono text-base font-bold">₦{formatAmount(historyDetail.totalExpected)}</p>
                </div>
                <div className="rounded-lg border bg-muted/30 p-3">
                  <p className="text-[11px] text-muted-foreground">Actual remitted</p>
                  <p className="font-mono text-base font-bold">₦{formatAmount(historyDetail.totalActual)}</p>
                </div>
                <div className="rounded-lg border bg-muted/30 p-3">
                  <p className="text-[11px] text-muted-foreground">Journal</p>
                  <p className="font-mono text-sm font-semibold">{historyDetail.journal?.reference ?? "Not raised"}</p>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                Read-only snapshot. {historyDetail.uploadedFilename ? `Finance file: ${historyDetail.uploadedFilename}.` : "No finance file was uploaded."}
              </p>
              <div className="overflow-hidden rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-10" />
                      <TableHead>Staff ID</TableHead>
                      <TableHead>Employee Name</TableHead>
                      <TableHead className="text-right">Monthly Savings</TableHead>
                      <TableHead className="text-right">Target Savings</TableHead>
                      <TableHead className="text-right">Loans</TableHead>
                      <TableHead className="text-right">Purchases</TableHead>
                      <TableHead className="text-right">Expected</TableHead>
                      <TableHead className="text-right">Actual</TableHead>
                      <TableHead className="text-right">Variance</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {historyDetail.lines.map((line) => {
                      const loans = line.loanObligations.reduce((sum, item) => sum + Number(item.amount || 0), 0);
                      const purchases = line.creditObligations.reduce((sum, item) => sum + Number(item.amount || 0), 0);
                      const variance = Number(line.variance) || 0;
                      const open = expanded.has(line.id);
                      return (
                        <Fragment key={line.id}>
                          <TableRow className="cursor-pointer hover:bg-muted/40" onClick={() => toggle(line.id)}>
                            <TableCell>{open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}</TableCell>
                            <TableCell className="font-mono text-xs">{line.staffId}</TableCell>
                            <TableCell>{line.employeeName}</TableCell>
                            <TableCell className="text-right font-mono text-xs">₦{formatAmount(line.monthlySavings)}</TableCell>
                            <TableCell className="text-right font-mono text-xs">₦{formatAmount(line.targetSavings)}</TableCell>
                            <TableCell className="text-right font-mono text-xs">₦{formatAmount(loans)}</TableCell>
                            <TableCell className="text-right font-mono text-xs">₦{formatAmount(purchases)}</TableCell>
                            <TableCell className="text-right font-mono text-xs">₦{formatAmount(line.expected)}</TableCell>
                            <TableCell className="text-right font-mono text-xs">₦{formatAmount(line.actual)}</TableCell>
                            <TableCell className={`text-right font-mono text-xs ${variance < 0 ? "text-destructive" : variance > 0 ? "text-emerald-700" : ""}`}>
                              {variance > 0 ? "+" : ""}₦{formatAmount(Math.abs(variance))}
                            </TableCell>
                            <TableCell>
                              <Badge variant={line.classification === "match" ? "secondary" : "outline"}>
                                {line.classification === "match" ? "Match" : line.classification === "missing" ? "Missing" : line.classification === "over" ? "Over" : "Under"}
                              </Badge>
                            </TableCell>
                          </TableRow>
                          {open && (
                            <TableRow className="bg-muted/20 hover:bg-muted/20">
                              <TableCell colSpan={11}>
                                <div className="py-2">
                                  <RecoveryBreakdown
                                    line={line}
                                    loanTypes={historyDetail.loanTypes ?? []}
                                    purchaseTypes={historyDetail.purchaseTypes ?? ["Credit Purchase"]}
                                  />
                                </div>
                              </TableCell>
                            </TableRow>
                          )}
                        </Fragment>
                      );
                    })}
                    {historyDetail.unmatched.map((row) => (
                      <TableRow key={`history-unmatched-${row.id}`} className="bg-amber-50/60">
                        <TableCell />
                        <TableCell className="font-mono text-xs">{row.staffId}</TableCell>
                        <TableCell>{row.employeeName || "Unknown employee"}</TableCell>
                        <TableCell className="text-right text-muted-foreground">—</TableCell>
                        <TableCell className="text-right text-muted-foreground">—</TableCell>
                        <TableCell className="text-right text-muted-foreground">—</TableCell>
                        <TableCell className="text-right text-muted-foreground">—</TableCell>
                        <TableCell className="text-right text-muted-foreground">—</TableCell>
                        <TableCell className="text-right font-mono text-xs">₦{formatAmount(row.amount)}</TableCell>
                        <TableCell className="text-right font-mono text-xs text-emerald-700">+₦{formatAmount(row.amount)}</TableCell>
                        <TableCell><Badge variant="outline">{row.reason}</Badge></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function Metric({ label, value, icon: Icon, count = false, tone }: {
  label: string; value: string; icon: any; count?: boolean; tone?: "warn";
}) {
  return (
    <Card className={tone === "warn" ? "border-amber-300 bg-amber-50/60" : ""}>
      <CardContent className="flex items-start gap-3 p-4">
        <div className="rounded-lg bg-muted p-2"><Icon className="h-4 w-4 text-foreground/70" /></div>
        <div>
          <p className="text-[11px] text-muted-foreground">{label}</p>
          <p className="mt-0.5 font-mono text-lg font-bold">{count ? value : `₦${formatAmount(value)}`}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function RecoveryBreakdown({
  line,
  loanTypes,
  purchaseTypes,
}: {
  line: RecoveryLine;
  loanTypes: { id: string; label: string }[];
  purchaseTypes: string[];
}) {
  const sumObligations = (items: { type: string; amount: string }[], labels: string[]) =>
    labels.map((label) => ({
      label,
      amount: items
        .filter((item) => item.type === label)
        .reduce((sum, item) => sum + Number(item.amount || 0), 0),
    }));

  const loanLabels = Array.from(new Set([
    ...loanTypes.map((item) => item.label),
    ...line.loanObligations.map((item) => item.type),
  ]));
  const purchaseLabels = Array.from(new Set([
    ...purchaseTypes,
    ...line.creditObligations.map((item) => item.type),
  ]));
  const loans = sumObligations(line.loanObligations, loanLabels);
  const purchases = sumObligations(line.creditObligations, purchaseLabels);
  const savingsTotal = Number(line.monthlySavings || 0) + Number(line.targetSavings || 0);

  return (
    <div className="rounded-lg border bg-background p-3 text-xs">
      <p className="mb-2 font-semibold">Recovery breakdown</p>
      <div className="grid gap-3 md:grid-cols-3">
        <div>
          <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Savings</p>
          <div className="flex justify-between gap-3 py-0.5"><span>Monthly savings</span><span className="font-mono">₦{formatAmount(line.monthlySavings)}</span></div>
          <div className="flex justify-between gap-3 py-0.5"><span>Target savings</span><span className="font-mono">₦{formatAmount(line.targetSavings)}</span></div>
          <div className="mt-1 flex justify-between gap-3 border-t pt-1 font-medium"><span>Total savings</span><span className="font-mono">₦{formatAmount(savingsTotal)}</span></div>
        </div>
        <div>
          <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Loans</p>
          {loans.length === 0 ? (
            <p className="text-muted-foreground">No loan types configured.</p>
          ) : loans.map((item) => (
            <div key={item.label} className="flex justify-between gap-3 py-0.5">
              <span>{item.label}</span><span className="font-mono">₦{formatAmount(item.amount)}</span>
            </div>
          ))}
        </div>
        <div>
          <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Purchases</p>
          {purchases.map((item) => (
            <div key={item.label} className="flex justify-between gap-3 py-0.5">
              <span>{item.label}</span><span className="font-mono">₦{formatAmount(item.amount)}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="mt-3 flex justify-between gap-3 border-t pt-2 text-sm font-semibold">
        <span>Total expected recovery</span>
        <span className="font-mono">₦{formatAmount(line.expected)}</span>
      </div>
    </div>
  );
}

function RecoveryLineRow({
  line,
  loanTypes,
  purchaseTypes,
  open,
  onToggle,
}: {
  line: RecoveryLine;
  loanTypes: { id: string; label: string }[];
  purchaseTypes: string[];
  open: boolean;
  onToggle: () => void;
}) {
  const loans = line.loanObligations.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const purchases = line.creditObligations.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const status = line.classification === "match" ? "Match" : line.classification === "over" ? "Over" : line.missingFromUpload ? "Missing" : "Under";
  const variance = Number(line.variance) || 0;
  return (
    <>
      <TableRow className="cursor-pointer hover:bg-muted/40" onClick={onToggle}>
        <TableCell>{open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}</TableCell>
        <TableCell className="font-mono text-xs">{line.staffId}</TableCell>
        <TableCell className="text-sm font-medium">{line.employeeName}</TableCell>
        <TableCell className="text-right font-mono text-xs">₦{formatAmount(line.monthlySavings)}</TableCell>
        <TableCell className="text-right font-mono text-xs">₦{formatAmount(line.targetSavings)}</TableCell>
        <TableCell className="text-right font-mono text-xs">₦{formatAmount(loans)}</TableCell>
        <TableCell className="text-right font-mono text-xs">₦{formatAmount(purchases)}</TableCell>
        <TableCell className="text-right font-mono text-sm font-semibold">₦{formatAmount(line.expected)}</TableCell>
        <TableCell className="text-right font-mono text-sm">₦{formatAmount(line.actual)}</TableCell>
        <TableCell className={`text-right font-mono text-xs ${variance < 0 ? "text-destructive" : variance > 0 ? "text-emerald-700" : ""}`}>
          {variance > 0 ? "+" : ""}₦{formatAmount(Math.abs(variance))}
        </TableCell>
        <TableCell>
          <Badge variant={line.classification === "match" ? "secondary" : line.classification === "missing" ? "destructive" : "outline"}>{status}</Badge>
        </TableCell>
      </TableRow>
      {open && (
        <TableRow className="bg-muted/20 hover:bg-muted/20">
          <TableCell colSpan={11}>
            <div className="py-2">
              <RecoveryBreakdown line={line} loanTypes={loanTypes} purchaseTypes={purchaseTypes} />
            </div>
          </TableCell>
        </TableRow>
      )}
    </>
  );
}
