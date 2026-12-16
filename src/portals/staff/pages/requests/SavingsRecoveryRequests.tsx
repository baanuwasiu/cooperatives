import { useState, useMemo, useEffect, useCallback } from "react";
import {
  listSavingsRecoveryRequests,
  approveSavingsRecoveryRequest,
  rejectSavingsRecoveryRequest,
  type SavingsRecoveryRow,
} from "@/shared/services/requests";
import { useAuth } from "@/shared/AuthContext";
import { useToast } from "@/shared/hooks/use-toast";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/shared/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/shared/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/shared/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Badge } from "@/shared/ui/badge";
import { Label } from "@/shared/ui/label";
import { Separator } from "@/shared/ui/separator";
import { Textarea } from "@/shared/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { CheckCircle, XCircle, Search, ChevronLeft, ChevronRight, CalendarClock } from "lucide-react";
import { cn } from "@/shared/lib/utils";
import { formatAmount } from "@/shared/utils/formatAmount";

type StatusFilter = "Pending" | "Approved" | "Rejected" | "All";

function StatusBadge({ status }: { status: string }) {
  switch (status) {
    case "Pending":
      return <Badge variant="outline" className="border-yellow-500 text-yellow-600 bg-yellow-50">Pending</Badge>;
    case "Approved":
      return <Badge variant="outline" className="border-green-600 text-green-700 bg-green-50">Approved</Badge>;
    case "Rejected":
      return <Badge variant="outline" className="border-destructive text-destructive bg-destructive/5">Rejected</Badge>;
    default:
      return <Badge variant="outline">{status}</Badge>;
  }
}

function TrancheBadge({ tranche }: { tranche: "first" | "second" }) {
  return (
    <Badge variant="outline" className={cn(
      tranche === "first" ? "border-blue-500 text-blue-600 bg-blue-50" : "border-purple-500 text-purple-600 bg-purple-50"
    )}>
      {tranche === "first" ? "1st Tranche" : "2nd Tranche"}
    </Badge>
  );
}

function ValueCell({ current, proposed, prefix = "₦" }: { current: number; proposed: number; prefix?: string }) {
  const changed = current !== proposed;
  return (
    <span className={cn(changed && "font-semibold text-amber-700 bg-amber-50 px-1 rounded")}>
      {prefix}{formatAmount(proposed)}
      {changed && <span className="text-xs text-muted-foreground ml-1">(was {prefix}{formatAmount(current)})</span>}
    </span>
  );
}

function getNextRecoveryDates() {
  const now = new Date();
  const y = now.getFullYear(); const m = now.getMonth();
  const first = new Date(y, m, 5); const second = new Date(y, m, 23);
  const next1st = now > first ? new Date(y, m + 1, 5) : first;
  const next2nd = now > second ? new Date(y, m + 1, 23) : second;
  const fmt = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  const deadlineFmt = (d: Date) => { const dl = new Date(d); dl.setDate(dl.getDate() - 7); return fmt(dl); };
  return { next1st: fmt(next1st), deadline1st: deadlineFmt(next1st), next2nd: fmt(next2nd), deadline2nd: deadlineFmt(next2nd) };
}

export default function SavingsRecoveryRequests() {
  const { toast } = useToast();
  const { user } = useAuth();
  const [requests, setRequests] = useState<SavingsRecoveryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<SavingsRecoveryRow | null>(null);
  const [confirmAction, setConfirmAction] = useState<"approve" | "reject" | null>(null);
  const [actionRemarks, setActionRemarks] = useState("");
  const [busy, setBusy] = useState(false);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("Pending");

  const recoveryDates = useMemo(() => getNextRecoveryDates(), []);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setRequests(await listSavingsRecoveryRequests());
    } catch (e) {
      toast({ title: "Failed to load", description: (e as Error).message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => { void refresh(); }, [refresh]);

  const filtered = useMemo(() => {
    let list = [...requests];
    if (statusFilter !== "All") list = list.filter((r) => r.status === statusFilter);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (r) =>
          r.id.toLowerCase().includes(q) ||
          (r.payload.staffId ?? "").toLowerCase().includes(q) ||
          (r.payload.fullName ?? "").toLowerCase().includes(q)
      );
    }
    return list;
  }, [requests, statusFilter, search]);

  const PAGE_SIZE = 10;
  const [currentPage, setCurrentPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  useEffect(() => { setCurrentPage(1); }, [statusFilter, search]);
  const paginatedRows = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, currentPage]);

  const pendingCount = requests.filter((r) => r.status === "Pending").length;

  const executeAction = async () => {
    if (!selected || !confirmAction || !user?.id) return;
    setBusy(true);
    try {
      if (confirmAction === "approve") {
        await approveSavingsRecoveryRequest(selected, user.id, actionRemarks);
        toast({ title: "Request Approved", description: `${selected.payload.fullName}'s recovery change approved.` });
      } else {
        await rejectSavingsRecoveryRequest(selected.id, user.id, actionRemarks);
        toast({ title: "Request Rejected", description: `${selected.payload.fullName}'s recovery change rejected.`, variant: "destructive" });
      }
      setSelected(null);
      setActionRemarks("");
      setConfirmAction(null);
      await refresh();
    } catch (e) {
      toast({ title: "Action failed", description: (e as Error).message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Savings Recovery Changes</h1>
        <p className="text-sm text-muted-foreground mt-1">
          {pendingCount} pending request{pendingCount !== 1 ? "s" : ""} awaiting review
        </p>
      </div>

      <div className="rounded-lg border bg-muted/30 p-4 flex flex-wrap gap-6 items-start">
        <CalendarClock className="h-5 w-5 text-primary mt-0.5" />
        <div className="space-y-1 text-sm">
          <p className="font-semibold text-foreground">Upcoming Recovery Dates</p>
          <p className="text-muted-foreground"><span className="font-medium text-foreground">1st Tranche:</span> {recoveryDates.next1st}<span className="text-xs ml-1">(deadline: {recoveryDates.deadline1st})</span></p>
          <p className="text-muted-foreground"><span className="font-medium text-foreground">2nd Tranche:</span> {recoveryDates.next2nd}<span className="text-xs ml-1">(deadline: {recoveryDates.deadline2nd})</span></p>
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-[200px]">
          <Label className="text-xs text-muted-foreground mb-1 block">Search</Label>
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input placeholder="ID, Staff ID or Name…" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9 h-9" />
          </div>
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

      <div className="rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Request ID</TableHead>
              <TableHead>Staff ID</TableHead>
              <TableHead>Member Name</TableHead>
              <TableHead>Target Tranche</TableHead>
              <TableHead>Request Date</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && (
              <TableRow><TableCell colSpan={6} className="text-center py-10 text-muted-foreground">Loading…</TableCell></TableRow>
            )}
            {!loading && paginatedRows.length === 0 && (
              <TableRow><TableCell colSpan={6} className="text-center py-10 text-muted-foreground">No recovery change requests match your filters.</TableCell></TableRow>
            )}
            {paginatedRows.map((r) => (
              <TableRow key={r.id} className={cn("cursor-pointer", r.status === "Pending" && "bg-yellow-50/40 hover:bg-yellow-50/70")} onClick={() => setSelected(r)}>
                <TableCell className="font-mono text-xs">{r.id.slice(0, 8).toUpperCase()}</TableCell>
                <TableCell>{r.payload.staffId}</TableCell>
                <TableCell className="font-medium">{r.payload.fullName}</TableCell>
                <TableCell><TrancheBadge tranche={r.payload.targetTranche} /></TableCell>
                <TableCell>{new Date(r.createdAt).toLocaleDateString("en-GB")}</TableCell>
                <TableCell><StatusBadge status={r.status} /></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <div className="rounded-md border bg-muted/40 px-4 py-2.5 flex items-center justify-between gap-2">
        <span className="text-sm text-muted-foreground">
          {filtered.length} request{filtered.length !== 1 ? "s" : ""}
          {filtered.length > PAGE_SIZE && <span> · Page {currentPage} of {totalPages}</span>}
        </span>
        {totalPages > 1 && (
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon" className="h-7 w-7" disabled={currentPage <= 1} onClick={() => setCurrentPage((p) => p - 1)}><ChevronLeft className="h-4 w-4" /></Button>
            <Button variant="outline" size="icon" className="h-7 w-7" disabled={currentPage >= totalPages} onClick={() => setCurrentPage((p) => p + 1)}><ChevronRight className="h-4 w-4" /></Button>
          </div>
        )}
      </div>

      <Dialog open={!!selected} onOpenChange={(open) => { if (!open) setSelected(null); }}>
        {selected && (
          <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Recovery Change Request — {selected.id.slice(0, 8).toUpperCase()}</DialogTitle>
              <DialogDescription>
                Submitted {new Date(selected.createdAt).toLocaleString("en-GB")} by {selected.payload.fullName} (Staff ID: {selected.payload.staffId})
                {" · "}Applies to <TrancheBadge tranche={selected.payload.targetTranche} />
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-5 text-sm">
              <div>
                <h3 className="text-base font-semibold text-foreground mb-3">Monthly Savings</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Card>
                    <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Current</CardTitle></CardHeader>
                    <CardContent className="space-y-1">
                      <p>Tranche 1: ₦{formatAmount(selected.payload.currentSettings.monthlySavings.tranche1)}</p>
                      <p>Tranche 2: ₦{formatAmount(selected.payload.currentSettings.monthlySavings.tranche2)}</p>
                    </CardContent>
                  </Card>
                  <Card className="border-amber-200 bg-amber-50/30">
                    <CardHeader className="pb-2"><CardTitle className="text-sm text-amber-700">Proposed</CardTitle></CardHeader>
                    <CardContent className="space-y-1">
                      <p>Tranche 1: <ValueCell current={selected.payload.currentSettings.monthlySavings.tranche1} proposed={selected.payload.proposedSettings.monthlySavings.tranche1} /></p>
                      <p>Tranche 2: <ValueCell current={selected.payload.currentSettings.monthlySavings.tranche2} proposed={selected.payload.proposedSettings.monthlySavings.tranche2} /></p>
                    </CardContent>
                  </Card>
                </div>
              </div>

              <Separator />

              <div>
                <h3 className="text-base font-semibold text-foreground mb-3">Target Savings</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Card>
                    <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Current</CardTitle></CardHeader>
                    <CardContent className="space-y-1">
                      {selected.payload.currentSettings.targetSavings.enabled ? (
                        <>
                          <p>Amount: ₦{formatAmount(selected.payload.currentSettings.targetSavings.amount || 0)}</p>
                          <p>Target Date: {selected.payload.currentSettings.targetSavings.targetDate || "—"}</p>
                        </>
                      ) : <p className="text-muted-foreground italic">Disabled</p>}
                    </CardContent>
                  </Card>
                  <Card className="border-amber-200 bg-amber-50/30">
                    <CardHeader className="pb-2"><CardTitle className="text-sm text-amber-700">Proposed</CardTitle></CardHeader>
                    <CardContent className="space-y-1">
                      {selected.payload.proposedSettings.targetSavings.enabled ? (
                        <>
                          <p>Amount: <ValueCell current={selected.payload.currentSettings.targetSavings.amount || 0} proposed={selected.payload.proposedSettings.targetSavings.amount || 0} /></p>
                          <p>Target Date: {selected.payload.proposedSettings.targetSavings.targetDate || "—"}</p>
                        </>
                      ) : <p className="text-muted-foreground italic">Disabled</p>}
                    </CardContent>
                  </Card>
                </div>
              </div>

              {selected.reviewerNotes && (
                <>
                  <Separator />
                  <div>
                    <h3 className="font-semibold text-foreground mb-1">Remarks</h3>
                    <p className="text-muted-foreground">{selected.reviewerNotes}</p>
                  </div>
                </>
              )}
            </div>

            {selected.status === "Pending" && (
              <DialogFooter className="flex-col sm:flex-row gap-2 mt-4">
                <Button variant="default" className="gap-1.5" onClick={() => { setConfirmAction("approve"); setActionRemarks(""); }} disabled={busy}>
                  <CheckCircle className="h-4 w-4" /> Approve
                </Button>
                <Button variant="destructive" className="gap-1.5" onClick={() => { setConfirmAction("reject"); setActionRemarks(""); }} disabled={busy}>
                  <XCircle className="h-4 w-4" /> Reject
                </Button>
              </DialogFooter>
            )}
          </DialogContent>
        )}
      </Dialog>

      <AlertDialog open={!!confirmAction} onOpenChange={(open) => { if (!open) setConfirmAction(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmAction === "approve" ? "Approve Recovery Change" : "Reject Recovery Change"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmAction === "approve"
                ? `Approve ${selected?.payload.fullName}'s recovery settings change for the ${selected?.payload.targetTranche} tranche? Deduction instructions will be updated.`
                : `Reject ${selected?.payload.fullName}'s recovery settings change?`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="py-2">
            <Label className="text-sm">Remarks (optional)</Label>
            <Textarea placeholder="Add remarks…" value={actionRemarks} onChange={(e) => setActionRemarks(e.target.value)} className="mt-1" />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={executeAction} disabled={busy} className={cn(confirmAction === "reject" && "bg-destructive text-destructive-foreground hover:bg-destructive/90")}>
              {confirmAction === "approve" ? "Approve" : "Reject"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
