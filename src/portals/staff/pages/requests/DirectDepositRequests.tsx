import { useState, useMemo, useEffect, useCallback } from "react";
import {
  listDirectDepositRequests,
  confirmDirectDepositRequest,
  rejectDirectDepositRequest,
  type DirectDepositRow,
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
import { CheckCircle, XCircle, Search, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/shared/lib/utils";
import { formatAmount } from "@/shared/utils/formatAmount";
import { listAdminUsers, type StaffUser } from "@/shared/services/staffUsers";

type StatusFilter = "Pending" | "Fulfilled" | "Rejected" | "All";

function StatusBadge({ status }: { status: string }) {
  switch (status) {
    case "Pending":
      return <Badge variant="outline" className="border-yellow-500 text-yellow-600 bg-yellow-50">Pending</Badge>;
    case "Fulfilled":
      return <Badge variant="outline" className="border-green-600 text-green-700 bg-green-50">Confirmed</Badge>;
    case "Rejected":
      return <Badge variant="outline" className="border-destructive text-destructive bg-destructive/5">Rejected</Badge>;
    default:
      return <Badge variant="outline">{status}</Badge>;
  }
}

function DepositToBadge({ depositTo }: { depositTo: string }) {
  return depositTo === "special-deposit"
    ? <Badge variant="secondary" className="text-xs">Special Deposit</Badge>
    : <Badge variant="outline" className="text-xs">Monthly Savings</Badge>;
}

export default function DirectDepositRequests() {
  const { toast } = useToast();
  const { user } = useAuth();
  const [requests, setRequests] = useState<DirectDepositRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<DirectDepositRow | null>(null);
  const [confirmAction, setConfirmAction] = useState<"confirm" | "reject" | null>(null);
  const [actionRemarks, setActionRemarks] = useState("");
  const [busy, setBusy] = useState(false);
  const [approvers, setApprovers] = useState<StaffUser[]>([]);
  const [approverId, setApproverId] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("Pending");

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setRequests(await listDirectDepositRequests());
    } catch (e) {
      toast({ title: "Failed to load", description: (e as Error).message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    listAdminUsers().then(setApprovers).catch(() => setApprovers([]));
  }, []);

  const filtered = useMemo(() => {
    let list = [...requests];
    if (statusFilter !== "All") list = list.filter((r) => r.status === statusFilter);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (r) =>
          r.id.toLowerCase().includes(q) ||
          (r.payload.staffId ?? "").toLowerCase().includes(q) ||
          (r.payload.fullName ?? "").toLowerCase().includes(q) ||
          (r.payload.bankReference ?? "").toLowerCase().includes(q)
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
    if (confirmAction === "confirm" && !approverId) {
      toast({ title: "Select an approver", description: "Choose who should approve the deposit journal.", variant: "destructive" });
      return;
    }
    setBusy(true);
    try {
      if (confirmAction === "confirm") {
        await confirmDirectDepositRequest(selected.id, user.id, actionRemarks, approverId);
        toast({
          title: "Deposit Confirmed",
          description: `${selected.payload.fullName}'s deposit of ₦${formatAmount(selected.payload.amount)} confirmed. Journal request sent to ${approvers.find((a) => a.userId === approverId)?.firstName ?? "the approver"}.`,
        });
      } else {
        await rejectDirectDepositRequest(selected.id, user.id, actionRemarks);
        toast({ title: "Deposit Rejected", description: `${selected.payload.fullName}'s deposit claim rejected.`, variant: "destructive" });
      }
      setSelected(null);
      setActionRemarks("");
      setApproverId("");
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
        <h1 className="text-2xl font-bold text-foreground">Direct Deposit Requests</h1>
        <p className="text-sm text-muted-foreground mt-1">
          {pendingCount} pending deposit{pendingCount !== 1 ? "s" : ""} awaiting verification
        </p>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-[200px]">
          <Label className="text-xs text-muted-foreground mb-1 block">Search</Label>
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input placeholder="ID, Staff ID, Name or Bank Ref…" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9 h-9" />
          </div>
        </div>
        <div className="w-[150px]">
          <Label className="text-xs text-muted-foreground mb-1 block">Status</Label>
          <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as StatusFilter)}>
            <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="Pending">Pending</SelectItem>
              <SelectItem value="Fulfilled">Confirmed</SelectItem>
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
              <TableHead>Deposit To</TableHead>
              <TableHead className="text-right">Amount (₦)</TableHead>
              <TableHead>Deposit Date</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && (
              <TableRow><TableCell colSpan={7} className="text-center py-10 text-muted-foreground">Loading…</TableCell></TableRow>
            )}
            {!loading && paginatedRows.length === 0 && (
              <TableRow><TableCell colSpan={7} className="text-center py-10 text-muted-foreground">No direct deposit requests match your filters.</TableCell></TableRow>
            )}
            {paginatedRows.map((r) => (
              <TableRow key={r.id} className={cn("cursor-pointer", r.status === "Pending" && "bg-yellow-50/40 hover:bg-yellow-50/70")} onClick={() => setSelected(r)}>
                <TableCell className="font-mono text-xs">{r.id.slice(0, 8).toUpperCase()}</TableCell>
                <TableCell>{r.payload.staffId}</TableCell>
                <TableCell className="font-medium">{r.payload.fullName}</TableCell>
                <TableCell><DepositToBadge depositTo={r.payload.depositTo} /></TableCell>
                <TableCell className="text-right font-medium">{formatAmount(r.payload.amount ?? 0)}</TableCell>
                <TableCell>{r.payload.depositDate}</TableCell>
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
          <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Direct Deposit — {selected.id.slice(0, 8).toUpperCase()}</DialogTitle>
              <DialogDescription>Submitted {new Date(selected.createdAt).toLocaleString("en-GB")}</DialogDescription>
            </DialogHeader>

            <div className="space-y-5 text-sm">
              <div>
                <h3 className="font-semibold text-foreground mb-3">Member Details</h3>
                <div className="grid grid-cols-2 gap-x-6 gap-y-2">
                  <div><span className="text-muted-foreground">Staff ID:</span> <span className="font-medium">{selected.payload.staffId}</span></div>
                  <div><span className="text-muted-foreground">Full Name:</span> <span className="font-medium">{selected.payload.fullName}</span></div>
                  <div><span className="text-muted-foreground">Phone:</span> <span className="font-medium">{selected.payload.phone}</span></div>
                  <div><span className="text-muted-foreground">Location:</span> <span className="font-medium">{selected.payload.location}</span></div>
                </div>
              </div>

              <Separator />

              <div>
                <h3 className="font-semibold text-foreground mb-3">Deposit Details</h3>
                <div className="grid grid-cols-2 gap-x-6 gap-y-3">
                  <div><span className="text-muted-foreground">Amount:</span> <span className="font-bold text-lg text-foreground">₦{formatAmount(selected.payload.amount)}</span></div>
                  <div><span className="text-muted-foreground">Deposit Date:</span> <span className="font-medium">{selected.payload.depositDate}</span></div>
                  <div><span className="text-muted-foreground">Deposit To:</span> <DepositToBadge depositTo={selected.payload.depositTo} /></div>
                  <div><span className="text-muted-foreground">Bank:</span> <span className="font-medium">{selected.payload.bankName}</span></div>
                  <div className="col-span-2"><span className="text-muted-foreground">Bank Reference:</span> <span className="font-mono font-medium text-foreground">{selected.payload.bankReference}</span></div>
                </div>
              </div>

              <Separator />

              <div>
                <h3 className="font-semibold text-foreground mb-2">Purpose of Deposit</h3>
                <div className="rounded-md border bg-muted/30 p-3"><p className="text-foreground">{selected.payload.purpose}</p></div>
              </div>

              {selected.status === "Pending" && (
                <>
                  <Separator />
                </>
              )}

              {selected.reviewerNotes && (
                <>
                  <Separator />
                  <div>
                    <h3 className="font-semibold text-foreground mb-1">Remarks</h3>
                    <p className="text-muted-foreground">{selected.reviewerNotes}</p>
                  </div>
                </>
              )}

              <Separator />
              <div className="flex items-center gap-2"><span className="text-muted-foreground">Status:</span><StatusBadge status={selected.status} /></div>
            </div>

            {selected.status === "Pending" && (
              <DialogFooter className="flex-col sm:flex-row gap-2 mt-4">
                <Button variant="default" className="gap-1.5" onClick={() => { setConfirmAction("confirm"); setActionRemarks(""); }} disabled={busy}>
                  <CheckCircle className="h-4 w-4" /> Confirm Deposit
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
              {confirmAction === "confirm" ? "Confirm Direct Deposit" : "Reject Direct Deposit"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmAction === "confirm"
                ? <>Confirm that <span className="font-medium">{selected?.payload.fullName}</span>'s deposit of <span className="font-medium">₦{formatAmount(selected?.payload.amount ?? 0)}</span> has been verified? A journal request will be sent to the approver you select below.</>
                : `Are you sure you want to reject ${selected?.payload.fullName}'s direct deposit claim?`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {confirmAction === "confirm" && (
            <div className="py-2">
              <Label className="text-sm">Send Journal to Approver *</Label>
              <Select value={approverId} onValueChange={setApproverId}>
                <SelectTrigger className="mt-1"><SelectValue placeholder="Select approver" /></SelectTrigger>
                <SelectContent>
                  {approvers
                    .filter((a) => String(a.userId) !== String(user?.id ?? ""))
                    .map((a) => (
                      <SelectItem key={a.userId} value={a.userId}>
                        {a.firstName} {a.lastName}{a.staffId ? ` (${a.staffId})` : ""}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="py-2">
            <Label className="text-sm">Remarks {confirmAction === "confirm" ? "(optional)" : "(reason for rejection)"}</Label>
            <Textarea
              placeholder={confirmAction === "confirm" ? "Optional verification remark" : "Reason for rejection…"}
              value={actionRemarks}
              onChange={(e) => setActionRemarks(e.target.value)}
              className="mt-1"
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={executeAction}
              disabled={busy || (confirmAction === "confirm" && !approverId)}
              className={cn(confirmAction === "reject" && "bg-destructive text-destructive-foreground hover:bg-destructive/90")}
            >
              {confirmAction === "confirm" ? "Confirm Deposit" : "Reject"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
