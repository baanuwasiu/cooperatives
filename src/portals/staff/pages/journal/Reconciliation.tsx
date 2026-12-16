import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle, ArrowLeft, CheckCircle2, ChevronRight, Download, FileSpreadsheet,
  Landmark, Loader2, Lock, Plus, Printer, RefreshCw, RotateCcw, Search, ShieldCheck,
  Trash2, Upload, Wallet,
} from "lucide-react";
import { toast } from "sonner";
import {
  autoMatchReconciliation, completeReconciliation, createBankJournal,
  discardReconciliation, downloadBankStatementTemplate, downloadReconciliationReport,
  getReconciliation, importBankStatement, listReconciliations, matchReconciliation,
  reopenReconciliation, undoReconciliationMatch,
  type BankStatementLine, type CashbookMatchLine, type ReconciliationDetail,
  type ReconciliationListItem, type ReconciliationMatch,
} from "@/shared/services/reconciliation";
import { listAdminUsers, type StaffUser } from "@/shared/services/staffUsers";
import { saveBlob } from "@/shared/services/recoveryRuns";
import { useAuth } from "@/shared/AuthContext";
import { useAccounts } from "@/portals/staff/context/AccountsContext";
import { formatAmount } from "@/shared/utils/formatAmount";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { Checkbox } from "@/shared/ui/checkbox";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/shared/ui/select";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/shared/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import {
  Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle,
} from "@/shared/ui/sheet";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/shared/ui/alert-dialog";

const BANK_LABEL: Record<string, string> = {
  Matched: "Matched",
  Unmatched: "Unmatched",
  JournalPending: "Journal pending",
  JournalRejected: "Journal rejected",
  JournalDraft: "Journal draft",
  JournalPosted: "Journal posted",
};

function periodDefaults() {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const start = `${year}-${String(month + 1).padStart(2, "0")}-01`;
  const end = new Date(year, month + 1, 0);
  return {
    start,
    end: `${year}-${String(month + 1).padStart(2, "0")}-${String(end.getDate()).padStart(2, "0")}`,
  };
}

function statusLabel(status: string) {
  return status === "InProgress" ? "In Progress" : status;
}

function statusClass(status: string) {
  if (status === "Reconciled") return "bg-emerald-100 text-emerald-800";
  return "bg-amber-100 text-amber-900";
}

function shortPeriod(start: string, end: string) {
  if (start === end) return start;
  return `${start} → ${end}`;
}

export default function Reconciliation() {
  const { user, roles } = useAuth();
  const { getAllAccounts } = useAccounts();
  const defaults = useMemo(periodDefaults, []);
  const canComplete = roles.includes("accountant") || Boolean((user as any)?.is_superuser);

  const [reconciliations, setReconciliations] = useState<ReconciliationListItem[]>([]);
  const [selected, setSelected] = useState<ReconciliationDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importForm, setImportForm] = useState({
    bankName: "",
    accountNumber: "",
    periodStart: defaults.start,
    periodEnd: defaults.end,
    openingBalance: "",
    closingBalance: "",
  });
  const [approvers, setApprovers] = useState<StaffUser[]>([]);
  const [autoMatching, setAutoMatching] = useState(false);
  const [matching, setMatching] = useState(false);
  const [selectedBankIds, setSelectedBankIds] = useState<Set<string>>(new Set());
  const [selectedCashIds, setSelectedCashIds] = useState<Set<string>>(new Set());
  const [journalLine, setJournalLine] = useState<BankStatementLine | null>(null);
  const [journalOpen, setJournalOpen] = useState(false);
  const [journalBusy, setJournalBusy] = useState(false);
  const [journalForm, setJournalForm] = useState({ contraAccountId: "", approverId: "" });
  const [journalNarration, setJournalNarration] = useState("");
  const [journalAccountSearch, setJournalAccountSearch] = useState("");
  const [completeOpen, setCompleteOpen] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [reopenOpen, setReopenOpen] = useState(false);
  const [reopenReason, setReopenReason] = useState("");
  const [reopening, setReopening] = useState(false);
  const [discardTarget, setDiscardTarget] = useState<ReconciliationListItem | null>(null);
  const [discarding, setDiscarding] = useState(false);
  const [reportBusy, setReportBusy] = useState(false);

  const accountOptions = useMemo(
    () => getAllAccounts().filter((account) => {
      if (!account._id || !account.isActive) return false;
      if (selected && account._id === selected.reconciliation.accountId) return false;
      return true;
    }),
    [getAllAccounts, selected],
  );
  const filteredAccounts = useMemo(() => {
    const q = journalAccountSearch.trim().toLowerCase();
    if (!q) return accountOptions.slice(0, 100);
    return accountOptions.filter((account) =>
      `${account.code} ${account.name}`.toLowerCase().includes(q),
    ).slice(0, 100);
  }, [accountOptions, journalAccountSearch]);

  async function loadList() {
    setRefreshing(true);
    try {
      setReconciliations(await listReconciliations());
    } catch (error: any) {
      toast.error("Could not load reconciliations", { description: error.message });
    } finally {
      setRefreshing(false);
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadList();
    listAdminUsers()
      .then((rows) => setApprovers(rows.filter((row) => String(row.userId) !== String(user?.id ?? ""))))
      .catch(() => setApprovers([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function openReconciliation(id: string) {
    try {
      const detail = await getReconciliation(id);
      setSelected(detail);
      setSelectedBankIds(new Set());
      setSelectedCashIds(new Set());
    } catch (error: any) {
      toast.error("Could not open reconciliation", { description: error.message });
    }
  }

  async function refreshSelected() {
    if (!selected) {
      await loadList();
      return;
    }
    try {
      setSelected(await getReconciliation(selected.reconciliation.id));
      setSelectedBankIds(new Set());
      setSelectedCashIds(new Set());
      await loadList();
    } catch (error: any) {
      toast.error("Could not refresh reconciliation", { description: error.message });
    }
  }

  async function handleImport() {
    if (!importFile) {
      toast.error("Choose the bank statement file");
      return;
    }
    setImporting(true);
    try {
      const detail = await importBankStatement(importForm, importFile);
      setSelected(detail);
      setSelectedBankIds(new Set());
      setSelectedCashIds(new Set());
      setImportOpen(false);
      setImportFile(null);
      await loadList();
      toast.success("Bank statement imported", {
        description: `${detail.summary.matchedGroupCount} exact match${detail.summary.matchedGroupCount === 1 ? "" : "es"} suggested automatically.`,
      });
    } catch (error: any) {
      toast.error("Could not import statement", { description: error.message });
    } finally {
      setImporting(false);
    }
  }

  async function handleAutoMatch() {
    if (!selected) return;
    setAutoMatching(true);
    try {
      const before = selected.summary.matchedGroupCount;
      const next = await autoMatchReconciliation(selected.reconciliation.id);
      setSelected(next);
      setSelectedBankIds(new Set());
      setSelectedCashIds(new Set());
      toast.success("Automatic matching complete", {
        description: `${next.summary.matchedGroupCount - before} new exact match${next.summary.matchedGroupCount - before === 1 ? "" : "es"} confirmed.`,
      });
    } catch (error: any) {
      toast.error("Could not auto-match", { description: error.message });
    } finally {
      setAutoMatching(false);
    }
  }

  async function handleMatch(bankIds: string[], cashIds: string[]) {
    if (!selected) return;
    setMatching(true);
    try {
      const next = await matchReconciliation(selected.reconciliation.id, bankIds, cashIds);
      setSelected(next);
      setSelectedBankIds(new Set());
      setSelectedCashIds(new Set());
      toast.success("Lines matched");
    } catch (error: any) {
      toast.error("Could not match lines", { description: error.message });
    } finally {
      setMatching(false);
    }
  }

  async function handleUndo(match: ReconciliationMatch) {
    if (!selected) return;
    try {
      const next = await undoReconciliationMatch(selected.reconciliation.id, match.id);
      setSelected(next);
      setSelectedBankIds(new Set());
      setSelectedCashIds(new Set());
      toast.success("Match undone");
    } catch (error: any) {
      toast.error("Could not undo match", { description: error.message });
    }
  }

  function openBankJournal(line: BankStatementLine) {
    setJournalLine(line);
    setJournalNarration(line.description);
    setJournalForm({ contraAccountId: "", approverId: "" });
    setJournalAccountSearch("");
    setJournalOpen(true);
  }

  async function handleBankJournal() {
    if (!selected || !journalLine) return;
    if (!journalForm.contraAccountId || !journalForm.approverId) {
      toast.error("Select the contra account and approver");
      return;
    }
    setJournalBusy(true);
    try {
      const next = await createBankJournal(selected.reconciliation.id, journalLine.id, {
        contraAccountId: journalForm.contraAccountId,
        approverId: journalForm.approverId,
        narration: journalNarration,
      });
      setSelected(next);
      setSelectedBankIds(new Set());
      setSelectedCashIds(new Set());
      setJournalOpen(false);
      setJournalLine(null);
      toast.success("Bank journal sent for approval", {
        description: "The bank line will match automatically when the journal is approved.",
      });
    } catch (error: any) {
      toast.error("Could not raise bank journal", { description: error.message });
    } finally {
      setJournalBusy(false);
    }
  }

  async function handleComplete() {
    if (!selected) return;
    setCompleting(true);
    try {
      const next = await completeReconciliation(selected.reconciliation.id);
      setSelected(next);
      setSelectedBankIds(new Set());
      setSelectedCashIds(new Set());
      setCompleteOpen(false);
      await loadList();
      toast.success("Reconciliation completed and locked");
    } catch (error: any) {
      toast.error("Could not complete reconciliation", { description: error.message });
    } finally {
      setCompleting(false);
    }
  }

  async function handleReopen() {
    if (!selected) return;
    if (!reopenReason.trim()) {
      toast.error("Enter a reason for reopening");
      return;
    }
    setReopening(true);
    try {
      const next = await reopenReconciliation(selected.reconciliation.id, reopenReason);
      setSelected(next);
      setSelectedBankIds(new Set());
      setSelectedCashIds(new Set());
      setReopenOpen(false);
      setReopenReason("");
      await loadList();
      toast.success("Reconciliation reopened");
    } catch (error: any) {
      toast.error("Could not reopen reconciliation", { description: error.message });
    } finally {
      setReopening(false);
    }
  }

  async function handleDiscard() {
    if (!discardTarget) return;
    setDiscarding(true);
    try {
      await discardReconciliation(discardTarget.id);
      const id = discardTarget.id;
      setDiscardTarget(null);
      if (selected?.reconciliation.id === id) setSelected(null);
      await loadList();
      toast.success("Reconciliation discarded");
    } catch (error: any) {
      toast.error("Could not discard reconciliation", { description: error.message });
    } finally {
      setDiscarding(false);
    }
  }

  async function handleTemplateDownload() {
    try {
      saveBlob(await downloadBankStatementTemplate(), "bank-statement-template.xlsx");
    } catch (error: any) {
      toast.error("Could not download template", { description: error.message });
    }
  }

  async function handleReportDownload() {
    if (!selected) return;
    setReportBusy(true);
    try {
      saveBlob(
        await downloadReconciliationReport(selected.reconciliation.id),
        `reconciliation-${selected.reconciliation.periodStart}-to-${selected.reconciliation.periodEnd}.xlsx`,
      );
      toast.success("Reconciliation report downloaded");
    } catch (error: any) {
      toast.error("Could not download report", { description: error.message });
    } finally {
      setReportBusy(false);
    }
  }

  function handlePrint() {
    if (!selected) return;
    printReconciliation(selected);
  }

  const toggle = (setter: React.Dispatch<React.SetStateAction<Set<string>>>, id: string) => {
    setter((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const bankUnmatched = useMemo(
    () => (selected?.bankLines ?? []).filter((line) => !line.matchId),
    [selected],
  );
  const cashUnmatched = useMemo(
    () => (selected?.cashbookLines ?? []).filter((line) => !line.matched),
    [selected],
  );
  const bankById = useMemo(
    () => new Map((selected?.bankLines ?? []).map((line) => [line.id, line])),
    [selected],
  );
  const cashById = useMemo(
    () => new Map((selected?.cashbookLines ?? []).map((line) => [line.id, line])),
    [selected],
  );
  const selectedBankTotal = Array.from(selectedBankIds).reduce(
    (sum, id) => sum + Number(bankById.get(id)?.net ?? 0), 0,
  );
  const selectedCashTotal = Array.from(selectedCashIds).reduce(
    (sum, id) => sum + Number(cashById.get(id)?.net ?? 0), 0,
  );
  const canMatchSelected = selectedBankIds.size > 0 && selectedCashIds.size > 0
    && Math.abs(selectedBankTotal - selectedCashTotal) < 0.005;

  const data = selected;
  const recon = data?.reconciliation;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Reconciliation</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Reconcile imported bank statements against the organisation Cash Book.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {selected && (
            <Button variant="outline" onClick={() => setSelected(null)}>
              <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to History
            </Button>
          )}
          <Button variant="outline" onClick={() => void refreshSelected()} disabled={refreshing}>
            {refreshing ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-1.5 h-4 w-4" />}
            Refresh
          </Button>
          {!selected && (
            <Button onClick={() => setImportOpen(true)}>
              <Plus className="mr-1.5 h-4 w-4" /> New Reconciliation
            </Button>
          )}
        </div>
      </div>

      {!selected ? (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Reconciliation History</CardTitle>
            <CardDescription>
              One reconciliation per bank statement period. Completed periods are locked; only an accountant can reopen them.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Period</TableHead>
                  <TableHead>Bank Account</TableHead>
                  <TableHead className="text-right">Bank Closing</TableHead>
                  <TableHead className="text-right">Cash Book</TableHead>
                  <TableHead className="text-right">Difference</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Completed</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow><TableCell colSpan={8} className="py-10 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" /></TableCell></TableRow>
                ) : reconciliations.length === 0 ? (
                  <TableRow><TableCell colSpan={8} className="py-10 text-center text-sm text-muted-foreground">No bank statements have been reconciled yet.</TableCell></TableRow>
                ) : reconciliations.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="text-sm">{shortPeriod(row.periodStart, row.periodEnd)}</TableCell>
                    <TableCell>
                      <p className="text-sm font-medium">{row.bankName || "Bank account"}</p>
                      <p className="font-mono text-[11px] text-muted-foreground">{row.accountNumber || row.accountCode}</p>
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs">₦{formatAmount(row.summary.bankClosing)}</TableCell>
                    <TableCell className="text-right font-mono text-xs">₦{formatAmount(row.summary.cashbookClosing)}</TableCell>
                    <TableCell className={`text-right font-mono text-xs ${Number(row.summary.difference) === 0 ? "text-emerald-700" : "text-destructive"}`}>
                      ₦{formatAmount(row.summary.difference)}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className={statusClass(row.status)}>{statusLabel(row.status)}</Badge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {row.completedBy ? `${row.completedBy} · ${row.completedAt?.slice(0, 10) ?? ""}` : "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        <Button size="sm" variant="outline" onClick={() => void openReconciliation(row.id)}>
                          Open
                        </Button>
                        {row.status === "InProgress" && (
                          <Button size="sm" variant="outline" className="text-destructive" onClick={() => setDiscardTarget(row)}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : (
        <>
          <Card>
            <CardContent className="p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-semibold">
                      {shortPeriod(recon!.periodStart, recon!.periodEnd)}
                    </h2>
                    <Badge variant="outline" className={statusClass(recon!.status)}>{statusLabel(recon!.status)}</Badge>
                    {recon!.status === "Reconciled" && <Lock className="h-3.5 w-3.5 text-emerald-700" />}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {recon!.accountCode} {recon!.accountName}
                    {recon!.bankName ? ` · ${recon!.bankName}` : ""}
                    {recon!.accountNumber ? ` · ${recon!.accountNumber}` : ""}
                    {recon!.statementFilename ? ` · ${recon!.statementFilename}` : ""}
                  </p>
                  {recon!.completedBy && (
                    <p className="mt-1 text-xs text-emerald-700">
                      Reconciled by {recon!.completedBy} on {recon!.completedAt?.slice(0, 10)}
                    </p>
                  )}
                  {recon!.reopenedAt && (
                    <p className="mt-1 text-xs text-amber-700">
                      Reopened on {recon!.reopenedAt.slice(0, 10)} — {recon!.reopenReason}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => void handleAutoMatch()} disabled={autoMatching || recon!.status === "Reconciled"}>
                    {autoMatching ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="mr-1.5 h-3.5 w-3.5" />}
                    Auto-match exact
                  </Button>
                  {recon!.status === "Reconciled" && canComplete && (
                    <Button size="sm" variant="outline" onClick={() => setReopenOpen(true)}>
                      <RotateCcw className="mr-1.5 h-3.5 w-3.5" /> Reopen
                    </Button>
                  )}
                  {recon!.status === "InProgress" && (
                    <Button
                      size="sm"
                      disabled={!data!.summary.readyToComplete || !canComplete || completing}
                      onClick={() => setCompleteOpen(true)}
                    >
                      <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                      Complete Reconciliation
                    </Button>
                  )}
                  <Button size="sm" variant="outline" onClick={() => void handleReportDownload()} disabled={reportBusy}>
                    {reportBusy ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Download className="mr-1.5 h-3.5 w-3.5" />}
                    Report
                  </Button>
                  <Button size="sm" variant="outline" onClick={handlePrint}>
                    <Printer className="mr-1.5 h-3.5 w-3.5" /> Print
                  </Button>
                </div>
              </div>
              {!canComplete && recon!.status === "InProgress" && (
                <p className="mt-3 rounded-md bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
                  Only an accountant can complete or reopen a reconciliation.
                </p>
              )}
            </CardContent>
          </Card>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <SummaryCard label="Bank Statement Closing" value={data!.summary.bankClosing} />
            <SummaryCard label="Cash Book Balance" value={data!.summary.cashbookClosing} />
            <SummaryCard
              label="Reconciliation Difference"
              value={data!.summary.difference}
              tone={Number(data!.summary.difference) === 0 ? "ok" : "bad"}
            />
            <SummaryCard
              label="Unmatched Items"
              value={`${data!.summary.unmatchedBankCount} bank · ${data!.summary.unmatchedCashbookCount} cash`}
              text
              tone={data!.summary.unmatchedBankCount === 0 ? "ok" : "warn"}
            />
          </div>

          {Number(data!.summary.statementDifference) !== 0 && (
            <div className="flex gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              The imported statement does not balance: opening balance plus transactions differs from closing balance by ₦{formatAmount(data!.summary.statementDifference)}.
            </div>
          )}

          <Tabs defaultValue="match">
            <TabsList>
              <TabsTrigger value="match">
                Match Items
                {(bankUnmatched.length + cashUnmatched.length) > 0 && (
                  <span className="ml-1.5 rounded-full bg-primary/10 px-1.5 text-[10px]">{bankUnmatched.length + cashUnmatched.length}</span>
                )}
              </TabsTrigger>
              <TabsTrigger value="matched">Matched</TabsTrigger>
              <TabsTrigger value="report">Report</TabsTrigger>
            </TabsList>

            <TabsContent value="match" className="mt-4 space-y-4">
              {data!.suggestions.length > 0 && (
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm">Suggested Matches</CardTitle>
                    <CardDescription>
                      These are suggestions only. Confirm each one, or use the tables below for group matching.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {data!.suggestions.map((suggestion) => {
                      const bank = bankById.get(suggestion.bankLineId);
                      const cash = cashById.get(suggestion.cashbookLineId);
                      if (!bank || !cash) return null;
                      return (
                        <div key={`${suggestion.bankLineId}-${suggestion.cashbookLineId}`} className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2 text-sm">
                              <span className="font-mono text-xs text-muted-foreground">{bank.date}</span>
                              <span className="font-medium">₦{formatAmount(suggestion.amount)}</span>
                              <Badge variant="secondary">{suggestion.reason}</Badge>
                            </div>
                            <p className="mt-1 truncate text-xs text-muted-foreground">
                              Bank: {bank.description} ↔ Cash Book: {cash.entryNo} {cash.narration}
                            </p>
                          </div>
                          <Button size="sm" variant="outline" disabled={matching} onClick={() => void handleMatch([bank.id], [cash.id])}>
                            Accept
                          </Button>
                        </div>
                      );
                    })}
                  </CardContent>
                </Card>
              )}

              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm">Bank Statement</CardTitle>
                  <CardDescription>
                    {bankUnmatched.length} unmatched. Bank-only items can raise a journal for approval.
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-9" />
                        <TableHead>Date</TableHead>
                        <TableHead>Description</TableHead>
                        <TableHead>Reference</TableHead>
                        <TableHead className="text-right">Money In</TableHead>
                        <TableHead className="text-right">Money Out</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {bankUnmatched.length === 0 ? (
                        <TableRow><TableCell colSpan={8} className="py-8 text-center text-sm text-muted-foreground">All bank statement lines are matched.</TableCell></TableRow>
                      ) : bankUnmatched.map((line) => {
                        const selectable = line.status === "Unmatched" && !line.journal;
                        return (
                          <TableRow key={line.id}>
                            <TableCell>
                              <Checkbox
                                checked={selectedBankIds.has(line.id)}
                                disabled={!selectable || recon!.status === "Reconciled"}
                                onCheckedChange={() => toggle(setSelectedBankIds, line.id)}
                              />
                            </TableCell>
                            <TableCell className="font-mono text-xs">{line.date}</TableCell>
                            <TableCell>
                              <p className="text-sm">{line.description}</p>
                              {line.journal && (
                                <p className="mt-0.5 text-[11px] text-muted-foreground">
                                  Journal {line.journal.reference} · {line.journal.status}
                                </p>
                              )}
                            </TableCell>
                            <TableCell className="font-mono text-xs">{line.reference || "—"}</TableCell>
                            <TableCell className="text-right font-mono text-xs text-emerald-700">₦{formatAmount(line.moneyIn)}</TableCell>
                            <TableCell className="text-right font-mono text-xs text-destructive">₦{formatAmount(line.moneyOut)}</TableCell>
                            <TableCell>
                              <Badge variant="outline">{BANK_LABEL[line.status] ?? line.status}</Badge>
                            </TableCell>
                            <TableCell className="text-right">
                              {["Unmatched", "JournalRejected"].includes(line.status) && recon!.status === "InProgress" && (
                                <Button size="sm" variant="outline" onClick={() => openBankJournal(line)}>
                                  {line.status === "JournalRejected" ? "Replace journal" : "Raise journal"}
                                </Button>
                              )}
                              {line.status === "JournalPending" && (
                                <span className="text-[11px] text-muted-foreground">Awaiting approval</span>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm">Cash Book</CardTitle>
                  <CardDescription>
                    Cash Book lines not yet matched. Items left here are timing differences and can be carried forward.
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-9" />
                        <TableHead>Date</TableHead>
                        <TableHead>Entry</TableHead>
                        <TableHead>Narration</TableHead>
                        <TableHead className="text-right">Debit</TableHead>
                        <TableHead className="text-right">Credit</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {cashUnmatched.length === 0 ? (
                        <TableRow><TableCell colSpan={7} className="py-8 text-center text-sm text-muted-foreground">No unmatched Cash Book lines.</TableCell></TableRow>
                      ) : cashUnmatched.map((line) => (
                        <TableRow key={line.id}>
                          <TableCell>
                            <Checkbox
                              checked={selectedCashIds.has(line.id)}
                              disabled={recon!.status === "Reconciled"}
                              onCheckedChange={() => toggle(setSelectedCashIds, line.id)}
                            />
                          </TableCell>
                          <TableCell className="font-mono text-xs">{line.date}</TableCell>
                          <TableCell className="font-mono text-xs">{line.entryNo}</TableCell>
                          <TableCell>
                            <p className="text-sm">{line.narration}</p>
                            {line.particular && line.particular !== line.narration && (
                              <p className="text-[11px] text-muted-foreground">{line.particular}</p>
                            )}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs">₦{formatAmount(line.debit)}</TableCell>
                          <TableCell className="text-right font-mono text-xs">₦{formatAmount(line.credit)}</TableCell>
                          <TableCell><Badge variant="outline">Unmatched</Badge></TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>

              <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-background p-3 shadow-sm">
                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <span>Selected bank: <strong className="font-mono">₦{formatAmount(selectedBankTotal)}</strong></span>
                  <span>Selected Cash Book: <strong className="font-mono">₦{formatAmount(selectedCashTotal)}</strong></span>
                  <span className={Math.abs(selectedBankTotal - selectedCashTotal) < 0.005 ? "text-emerald-700" : "text-destructive"}>
                    Difference: <strong className="font-mono">₦{formatAmount(selectedBankTotal - selectedCashTotal)}</strong>
                  </span>
                </div>
                <Button
                  disabled={!canMatchSelected || matching || recon!.status === "Reconciled"}
                  onClick={() => void handleMatch(Array.from(selectedBankIds), Array.from(selectedCashIds))}
                >
                  {matching && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                  Match Selected
                </Button>
              </div>
            </TabsContent>

            <TabsContent value="matched" className="mt-4">
              <Card>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Bank Line(s)</TableHead>
                        <TableHead>Cash Book Line(s)</TableHead>
                        <TableHead className="text-right">Amount</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Created By</TableHead>
                        <TableHead />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data!.matches.length === 0 ? (
                        <TableRow><TableCell colSpan={6} className="py-10 text-center text-sm text-muted-foreground">No matches yet.</TableCell></TableRow>
                      ) : data!.matches.map((match) => (
                        <TableRow key={match.id}>
                          <TableCell className="text-xs">
                            {match.bankLineIds.map((id) => {
                              const line = bankById.get(id);
                              return line ? <p key={id}>{line.date} · {line.description}</p> : null;
                            })}
                          </TableCell>
                          <TableCell className="text-xs">
                            {match.cashbookLineIds.map((id) => {
                              const line = cashById.get(id);
                              return line ? <p key={id}>{line.date} · {line.entryNo}</p> : null;
                            })}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs">₦{formatAmount(match.total)}</TableCell>
                          <TableCell><Badge variant="outline">{match.kind}</Badge></TableCell>
                          <TableCell className="text-xs text-muted-foreground">{match.createdBy || "—"}</TableCell>
                          <TableCell className="text-right">
                            {match.kind !== "BankJournal" && recon!.status === "InProgress" && (
                              <Button size="sm" variant="outline" onClick={() => void handleUndo(match)}>
                                Undo
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="report" className="mt-4">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Reconciliation Statement</CardTitle>
                  <CardDescription>
                    {recon!.accountCode} {recon!.accountName} · {shortPeriod(recon!.periodStart, recon!.periodEnd)}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-5">
                  <div className="rounded-lg border bg-muted/20 p-4">
                    <div className="space-y-1.5 text-sm">
                      <ReportLine label="Bank statement opening balance" value={data!.summary.bankOpening} />
                      <ReportLine label="Cash Book opening balance" value={data!.summary.cashbookOpening} />
                      <div className="my-2 border-t" />
                      <ReportLine label="Bank statement closing balance" value={data!.summary.bankClosing} />
                      <ReportLine label="Add: Cash Book receipts not yet on statement" value={data!.summary.outstandingReceipts} />
                      <ReportLine label="Less: Cash Book payments not yet on statement" value={data!.summary.outstandingPayments} negative />
                      <ReportLine label="Less: Bank-only receipts not yet in Cash Book" value={data!.summary.bankOnlyReceipts} negative />
                      <ReportLine label="Add: Bank-only payments not yet in Cash Book" value={data!.summary.bankOnlyPayments} />
                      <div className="my-2 border-t" />
                      <ReportLine label="Reconciled Cash Book balance" value={data!.summary.reconciledCashbookBalance} strong />
                      <ReportLine label="Cash Book balance" value={data!.summary.cashbookClosing} />
                      <ReportLine label="Difference" value={data!.summary.difference} strong tone={Number(data!.summary.difference) === 0 ? "ok" : "bad"} />
                      <ReportLine label="Statement arithmetic difference" value={data!.summary.statementDifference} tone={Number(data!.summary.statementDifference) === 0 ? "ok" : "bad"} />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" onClick={() => void handleReportDownload()} disabled={reportBusy}>
                      {reportBusy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Download className="mr-1.5 h-4 w-4" />}
                      Download Excel Report
                    </Button>
                    <Button variant="outline" onClick={handlePrint}>
                      <Printer className="mr-1.5 h-4 w-4" /> Print Report
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </>
      )}

      <Sheet open={importOpen} onOpenChange={setImportOpen}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
          <SheetHeader>
            <SheetTitle>Import Bank Statement</SheetTitle>
            <SheetDescription>
              Import the statement for the organisation Cash Book. Excel or CSV only.
            </SheetDescription>
          </SheetHeader>
          <div className="mt-5 space-y-4">
            <div className="space-y-1.5">
              <Label>Bank name (optional)</Label>
              <Input value={importForm.bankName} onChange={(event) => setImportForm((p) => ({ ...p, bankName: event.target.value }))} placeholder="e.g. First Bank" />
            </div>
            <div className="space-y-1.5">
              <Label>Account number (optional)</Label>
              <Input value={importForm.accountNumber} onChange={(event) => setImportForm((p) => ({ ...p, accountNumber: event.target.value }))} placeholder="Account number" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Period start</Label>
                <Input type="date" value={importForm.periodStart} onChange={(event) => setImportForm((p) => ({ ...p, periodStart: event.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label>Period end</Label>
                <Input type="date" value={importForm.periodEnd} onChange={(event) => setImportForm((p) => ({ ...p, periodEnd: event.target.value }))} />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Opening balance</Label>
                <Input inputMode="decimal" value={importForm.openingBalance} onChange={(event) => setImportForm((p) => ({ ...p, openingBalance: event.target.value }))} placeholder="0.00" />
              </div>
              <div className="space-y-1.5">
                <Label>Closing balance</Label>
                <Input inputMode="decimal" value={importForm.closingBalance} onChange={(event) => setImportForm((p) => ({ ...p, closingBalance: event.target.value }))} placeholder="0.00" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Statement file</Label>
              <Input type="file" accept=".xlsx,.csv" onChange={(event) => setImportFile(event.target.files?.[0] ?? null)} />
              <p className="text-xs text-muted-foreground">Columns: Date, Description, Reference, Money In, Money Out, Balance.</p>
            </div>
            <Button variant="outline" className="w-full" onClick={() => void handleTemplateDownload()}>
              <FileSpreadsheet className="mr-2 h-4 w-4" /> Download Statement Template
            </Button>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setImportOpen(false)} disabled={importing}>Cancel</Button>
              <Button onClick={() => void handleImport()} disabled={importing || !importFile}>
                {importing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Import Statement
              </Button>
            </div>
          </div>
        </SheetContent>
      </Sheet>

      <Sheet open={journalOpen} onOpenChange={setJournalOpen}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
          <SheetHeader>
            <SheetTitle>Raise Bank Journal</SheetTitle>
            <SheetDescription>
              {journalLine ? `${journalLine.date} · ${journalLine.description}` : "Bank-only statement item"}
            </SheetDescription>
          </SheetHeader>
          {journalLine && (
            <div className="mt-5 space-y-4">
              <div className="rounded-lg border bg-muted/30 p-3 text-sm">
                <div className="flex justify-between gap-3">
                  <span>Amount</span>
                  <span className="font-mono font-semibold">₦{formatAmount(journalLine.moneyIn !== "0.00" ? journalLine.moneyIn : journalLine.moneyOut)}</span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {journalLine.moneyIn !== "0.00" ? "Receipt: Dr Cash Book / Cr selected contra account." : "Payment: Dr selected contra account / Cr Cash Book."}
                </p>
              </div>
              <div className="space-y-1.5">
                <Label>Contra account</Label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input className="pl-9" placeholder="Search account code or name…" value={journalAccountSearch} onChange={(event) => setJournalAccountSearch(event.target.value)} />
                </div>
                <Select value={journalForm.contraAccountId} onValueChange={(value) => setJournalForm((p) => ({ ...p, contraAccountId: value }))}>
                  <SelectTrigger><SelectValue placeholder="Select contra account" /></SelectTrigger>
                  <SelectContent>
                    {filteredAccounts.map((account) => (
                      <SelectItem key={account._id} value={account._id!}>
                        {account.code} — {account.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Approver</Label>
                <Select value={journalForm.approverId} onValueChange={(value) => setJournalForm((p) => ({ ...p, approverId: value }))}>
                  <SelectTrigger><SelectValue placeholder="Select approver" /></SelectTrigger>
                  <SelectContent>
                    {approvers.map((approver) => (
                      <SelectItem key={approver.userId} value={String(approver.userId)}>
                        {`${approver.firstName} ${approver.lastName}`.trim() || approver.staffId || approver.userId} · {approver.role}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Narration (optional)</Label>
                <Input value={journalNarration} onChange={(event) => setJournalNarration(event.target.value)} />
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setJournalOpen(false)} disabled={journalBusy}>Cancel</Button>
                <Button onClick={() => void handleBankJournal()} disabled={journalBusy}>
                  {journalBusy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Send Journal for Approval
                </Button>
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>

      <AlertDialog open={completeOpen} onOpenChange={setCompleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Complete and lock this reconciliation?</AlertDialogTitle>
            <AlertDialogDescription>
              All bank statement lines are matched and the difference is zero. Once completed, the period is locked; only an accountant can reopen it with a reason.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={completing}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={(event) => { event.preventDefault(); void handleComplete(); }} disabled={completing}>
              {completing ? "Completing..." : "Complete Reconciliation"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={reopenOpen} onOpenChange={setReopenOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reopen this reconciliation?</AlertDialogTitle>
            <AlertDialogDescription>
              Reopening unlocks the statement for corrections. Existing matches are retained.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-1.5">
            <Label>Reason</Label>
            <Input value={reopenReason} onChange={(event) => setReopenReason(event.target.value)} placeholder="Why is the period being reopened?" />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={reopening}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={(event) => { event.preventDefault(); void handleReopen(); }} disabled={reopening || !reopenReason.trim()}>
              {reopening ? "Reopening..." : "Reopen"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={Boolean(discardTarget)} onOpenChange={(open) => { if (!open) setDiscardTarget(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard reconciliation?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the statement and its matches for {discardTarget ? shortPeriod(discardTarget.periodStart, discardTarget.periodEnd) : "this period"}. It cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={discarding}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={(event) => { event.preventDefault(); void handleDiscard(); }} disabled={discarding} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {discarding ? "Discarding..." : "Discard Reconciliation"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function SummaryCard({ label, value, text = false, tone }: {
  label: string; value: string; text?: boolean; tone?: "ok" | "bad" | "warn";
}) {
  const toneClass = tone === "ok" ? "border-emerald-200 bg-emerald-50/50"
    : tone === "bad" ? "border-red-200 bg-red-50/50"
    : tone === "warn" ? "border-amber-200 bg-amber-50/50" : "";
  return (
    <Card className={toneClass}>
      <CardContent className="p-4">
        <p className="text-[11px] text-muted-foreground">{label}</p>
        <p className="mt-1 font-mono text-lg font-bold">{text ? value : `₦${formatAmount(value)}`}</p>
      </CardContent>
    </Card>
  );
}

function ReportLine({ label, value, negative = false, strong = false, tone }: {
  label: string; value: string; negative?: boolean; strong?: boolean; tone?: "ok" | "bad";
}) {
  return (
    <div className={`flex justify-between gap-4 ${strong ? "font-semibold" : ""}`}>
      <span className={tone === "bad" ? "text-destructive" : ""}>{label}</span>
      <span className={`font-mono ${negative ? "text-destructive" : tone === "ok" ? "text-emerald-700" : tone === "bad" ? "text-destructive" : ""}`}>
        {negative ? "−" : ""}₦{formatAmount(value)}
      </span>
    </div>
  );
}

function esc(value: unknown) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;",
  }[char] as string));
}

function printReconciliation(detail: ReconciliationDetail) {
  const r = detail.reconciliation;
  const s = detail.summary;
  const bankRows = detail.bankLines.map((line) => `
    <tr>
      <td>${esc(line.date)}</td>
      <td>${esc(line.description)}${line.reference ? `<br><small>${esc(line.reference)}</small>` : ""}</td>
      <td class="num">${esc(formatAmount(line.moneyIn))}</td>
      <td class="num">${esc(formatAmount(line.moneyOut))}</td>
      <td>${esc(BANK_LABEL[line.status] ?? line.status)}</td>
    </tr>`).join("");
  const cashRows = detail.cashbookLines.map((line) => `
    <tr>
      <td>${esc(line.date)}</td>
      <td>${esc(line.entryNo)}</td>
      <td>${esc(line.narration)}</td>
      <td class="num">${esc(formatAmount(line.debit))}</td>
      <td class="num">${esc(formatAmount(line.credit))}</td>
      <td>${line.matched ? "Matched" : "Outstanding"}</td>
    </tr>`).join("");
  const html = `<!doctype html>
<html><head><title>Bank Reconciliation ${esc(r.periodStart)} to ${esc(r.periodEnd)}</title>
<style>
  body { font-family: Arial, sans-serif; margin: 32px; color: #111; font-size: 12px; }
  h1 { font-size: 20px; margin: 0 0 4px; } h2 { font-size: 14px; margin: 24px 0 8px; }
  .muted { color: #555; } table { width: 100%; border-collapse: collapse; margin-top: 8px; }
  th, td { border: 1px solid #bbb; padding: 5px 6px; text-align: left; vertical-align: top; }
  th { background: #eee; } .num { text-align: right; font-variant-numeric: tabular-nums; }
  .summary td:first-child { width: 68%; } .summary td:last-child { text-align: right; font-variant-numeric: tabular-nums; }
  .strong { font-weight: bold; } .muted-note { margin-top: 8px; color: #555; }
</style></head><body>
  <h1>Bank Reconciliation</h1>
  <p class="muted">${esc(r.accountCode)} ${esc(r.accountName)} · ${esc(r.bankName)} ${esc(r.accountNumber)}</p>
  <p class="muted">Period ${esc(shortPeriod(r.periodStart, r.periodEnd))} · ${esc(statusLabel(r.status))}${r.completedBy ? ` · Completed by ${esc(r.completedBy)}` : ""}</p>

  <h2>Reconciliation Summary</h2>
  <table class="summary">
    <tr><td>Bank statement opening balance</td><td>${esc(formatAmount(s.bankOpening))}</td></tr>
    <tr><td>Cash Book opening balance</td><td>${esc(formatAmount(s.cashbookOpening))}</td></tr>
    <tr><td>Bank statement closing balance</td><td>${esc(formatAmount(s.bankClosing))}</td></tr>
    <tr><td>Add: Cash Book receipts not yet on statement</td><td>${esc(formatAmount(s.outstandingReceipts))}</td></tr>
    <tr><td>Less: Cash Book payments not yet on statement</td><td>−${esc(formatAmount(s.outstandingPayments))}</td></tr>
    <tr><td>Less: Bank-only receipts not yet in Cash Book</td><td>−${esc(formatAmount(s.bankOnlyReceipts))}</td></tr>
    <tr><td>Add: Bank-only payments not yet in Cash Book</td><td>${esc(formatAmount(s.bankOnlyPayments))}</td></tr>
    <tr class="strong"><td>Reconciled Cash Book balance</td><td>${esc(formatAmount(s.reconciledCashbookBalance))}</td></tr>
    <tr><td>Cash Book balance</td><td>${esc(formatAmount(s.cashbookClosing))}</td></tr>
    <tr class="strong"><td>Difference</td><td>${esc(formatAmount(s.difference))}</td></tr>
  </table>

  <h2>Bank Statement</h2>
  <table><thead><tr><th>Date</th><th>Description / Reference</th><th class="num">Money In</th><th class="num">Money Out</th><th>Status</th></tr></thead><tbody>${bankRows}</tbody></table>

  <h2>Cash Book</h2>
  <table><thead><tr><th>Date</th><th>Entry</th><th>Narration</th><th class="num">Debit</th><th class="num">Credit</th><th>Status</th></tr></thead><tbody>${cashRows}</tbody></table>
  <p class="muted-note">Generated from the reconciliation workspace. Statement file: ${esc(r.statementFilename || "—")}.</p>
</body></html>`;
  const win = window.open("", "_blank", "width=1100,height=800");
  if (!win) {
    toast.error("Popup blocked", { description: "Allow popups for this site to print the report." });
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
  window.setTimeout(() => win.print(), 350);
}
