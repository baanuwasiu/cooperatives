import { resolveImageUrl } from "@/shared/services/uploads";
import { useState, useMemo, useEffect, useCallback } from "react";
import { isJournalPosted, journalsForSource } from "@/shared/services/postingRules";
import {
  listRegistrationRequests,
  approveRegistrationRequest,
  rejectRegistrationRequest,
  setRegistrationFeePaid,
  type RegistrationRequestRow,
} from "@/shared/services/requests";
import { useAuth } from "@/shared/AuthContext";
import { useToast } from "@/shared/hooks/use-toast";
import {
  Table, TableHeader, TableBody, TableRow, TableHead, TableCell,
} from "@/shared/ui/table";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/shared/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/shared/ui/alert-dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/shared/ui/select";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Badge } from "@/shared/ui/badge";
import { Label } from "@/shared/ui/label";
import { Separator } from "@/shared/ui/separator";
import { Textarea } from "@/shared/ui/textarea";
import { Avatar, AvatarImage, AvatarFallback } from "@/shared/ui/avatar";
import { Checkbox } from "@/shared/ui/checkbox";
import {
  CheckCircle, XCircle, Search, ChevronLeft, ChevronRight, Loader2,
} from "lucide-react";
import { cn } from "@/shared/lib/utils";
import { formatAmount } from "@/shared/utils/formatAmount";
import { supabase } from "@/shared/integrations/supabase/client";
import { useActivity } from "@/portals/staff/context/ActivityContext";
import ReverseTransactionButton from "@/portals/staff/components/ReverseTransactionButton";

type StatusFilter = "Pending" | "Approved" | "Rejected" | "all";

function StatusBadge({ status }: { status: string }) {
  switch (status) {
    case "Pending":
      return <Badge variant="outline" className="border-yellow-500 text-yellow-600 bg-yellow-50">Pending</Badge>;
    case "Approved":
      return <Badge variant="outline" className="border-green-600 text-green-700 bg-green-50">Approved</Badge>;
    case "Rejected":
      return <Badge variant="outline" className="border-destructive text-destructive bg-destructive/5">Rejected</Badge>;
    default:
      return null;
  }
}

export default function RegistrationRequests() {
  const {triggerRefresh} = useActivity();
  const { toast } = useToast();
  const { user, member } = useAuth();
  const [requests, setRequests] = useState<RegistrationRequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<RegistrationRequestRow | null>(null);
  const [confirmAction, setConfirmAction] = useState<"approve" | "reject" | null>(null);
  const [actionRemarks, setActionRemarks] = useState("");
  const [working, setWorking] = useState(false);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [registrationJournalPosted, setRegistrationJournalPosted] = useState(false);

  // Resolve a signed URL for the selected applicant's photo (private bucket).
  useEffect(() => {
    let active = true;
    setRegistrationJournalPosted(false);
    if (!selected || selected.status !== "Approved") return () => { active = false; };
    journalsForSource(selected.id)
      .then((journals) => { if (active) setRegistrationJournalPosted(journals.some((journal) => isJournalPosted(journal.status))); })
      .catch(() => { if (active) setRegistrationJournalPosted(true); });
    return () => { active = false; };
  }, [selected]);

  useEffect(() => {
    let active = true;
    // `imageUrl` is stored as a full URL by the upload service. Older rows may hold a bare
    // storage path, which `resolveImageUrl` still turns into something renderable.
    setPhotoUrl(resolveImageUrl(selected?.payload.imageUrl));
    return () => { active = false; };
  }, [selected]);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("Pending");

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await listRegistrationRequests();
      setRequests(rows);
    } catch (e: any) {
      toast({ title: "Failed to load", description: e?.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => { reload(); }, [reload]);

  const filtered = useMemo(() => {
    let list = [...requests];
    if (statusFilter !== "all") list = list.filter((r) => r.status === statusFilter);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter((r) => {
        const p = r.payload;
        return (
          r.id.toLowerCase().includes(q) ||
          (r.reference ?? "").toLowerCase().includes(q) ||
          (p.staffId ?? "").toLowerCase().includes(q) ||
          (p.fullName ?? "").toLowerCase().includes(q) ||
          (p.email ?? "").toLowerCase().includes(q)
        );
      });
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

  const toggleMembershipFee = async (req: RegistrationRequestRow, checked: boolean) => {
    try {
      await setRegistrationFeePaid(req.id, req.payload, checked);
      setRequests((prev) =>
        prev.map((r) =>
          r.id === req.id ? { ...r, payload: { ...r.payload, membershipFeePaid: checked } } : r,
        ),
      );
      if (selected?.id === req.id) {
        setSelected((prev) =>
          prev ? { ...prev, payload: { ...prev.payload, membershipFeePaid: checked } } : prev,
        );
      }
      toast({
        title: checked ? "Membership Fee Confirmed" : "Membership Fee Unchecked",
        description: checked ? "Membership fee has been marked as paid." : "Membership fee mark removed.",
      });
    } catch (e: any) {
      toast({ title: "Update failed", description: e?.message, variant: "destructive" });
    }
  };

  const executeAction = async () => {
    if (!selected || !confirmAction || !user) return;
    setWorking(true);
    try {
      if (confirmAction === "approve") {
        const res = await approveRegistrationRequest(selected, user.id, actionRemarks.trim() || undefined);
        toast({
          title: "Registration Approved",
          description: res?.provisioningWarning
            ? `${selected.payload.fullName} approved. Note: ${res.provisioningWarning}`
            : `${selected.payload.fullName}'s registration has been approved.`,
          variant: res?.provisioningWarning ? "destructive" : undefined,
        });
      } else {
        await rejectRegistrationRequest(selected.id, user.id, actionRemarks.trim() || "Rejected by administrator.");
        toast({ title: "Registration Rejected", description: `${selected.payload.fullName}'s registration has been rejected.`, variant: "destructive" });
      }
      setConfirmAction(null);
      setSelected(null);
      setActionRemarks("");
      await reload();
      triggerRefresh();
    } catch (e: any) {
      toast({ title: "Action failed", description: e?.message, variant: "destructive" });
    } finally {
      setWorking(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">New Member Registration Requests</h1>
        <p className="text-sm text-muted-foreground mt-1">
          {pendingCount} pending request{pendingCount !== 1 ? "s" : ""} awaiting review
        </p>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-[200px]">
          <Label className="text-xs text-muted-foreground mb-1 block">Search</Label>
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="ID, Staff ID, Name or Email…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-9"
            />
          </div>
        </div>
        <div className="w-[150px]">
          <Label className="text-xs text-muted-foreground mb-1 block">Status</Label>
          <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as StatusFilter)}>
            <SelectTrigger className="h-9">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="Pending">Pending</SelectItem>
              <SelectItem value="Approved">Approved</SelectItem>
              <SelectItem value="Rejected">Rejected</SelectItem>
              <SelectItem value="all">All</SelectItem>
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
              <TableHead>Full Name</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Location</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Fee Paid</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && (
              <TableRow>
                <TableCell colSpan={8} className="text-center py-10 text-muted-foreground">
                  <Loader2 className="inline animate-spin mr-2 h-4 w-4" /> Loading…
                </TableCell>
              </TableRow>
            )}
            {!loading && paginatedRows.length === 0 && (
              <TableRow>
                <TableCell colSpan={8} className="text-center py-10 text-muted-foreground">
                  No registration requests match your filters.
                </TableCell>
              </TableRow>
            )}
            {!loading && paginatedRows.map((r) => {
              const p = r.payload;
              return (
                <TableRow
                  key={r.id}
                  className={cn(
                    "cursor-pointer",
                    r.status === "Pending" && "bg-yellow-50/40 hover:bg-yellow-50/70",
                  )}
                  onClick={() => setSelected(r)}
                >
                  <TableCell className="font-mono text-xs">{r.reference ?? r.id.slice(0, 8).toUpperCase()}</TableCell>
                  <TableCell>{p.staffId}</TableCell>
                  <TableCell className="font-medium">{p.fullName}</TableCell>
                  <TableCell>{p.email}</TableCell>
                  <TableCell>{p.location}</TableCell>
                  <TableCell>{r.createdAt.split("T")[0]}</TableCell>
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <Checkbox
                      checked={!!p.membershipFeePaid}
                      onCheckedChange={(checked) => toggleMembershipFee(r, !!checked)}
                    />
                  </TableCell>
                  <TableCell><StatusBadge status={r.status} /></TableCell>
                </TableRow>
              );
            })}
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
            <Button variant="outline" size="icon" className="h-7 w-7" disabled={currentPage <= 1} onClick={() => setCurrentPage((p) => p - 1)}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="icon" className="h-7 w-7" disabled={currentPage >= totalPages} onClick={() => setCurrentPage((p) => p + 1)}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        )}
      </div>

      <Dialog open={!!selected} onOpenChange={(open) => { if (!open) setSelected(null); }}>
        {selected && (
          <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Registration Request — {selected.reference ?? selected.id.slice(0, 8).toUpperCase()}</DialogTitle>
              <DialogDescription>Submitted on {selected.createdAt.split("T")[0]}</DialogDescription>
            </DialogHeader>

            <div className="space-y-5 text-sm">
              <div>
                <h3 className="font-semibold text-foreground mb-3">Section A — Personal Details</h3>
                <div className="flex gap-4">
                  <Avatar className="h-20 w-20 rounded-lg">
                    {photoUrl && (
                      <AvatarImage src={photoUrl} alt={selected.payload.fullName} />
                    )}
                    <AvatarFallback className="rounded-lg text-lg">
                      {selected.payload.fullName.split(" ").map((n) => n[0]).join("")}
                    </AvatarFallback>
                  </Avatar>
                  <div className="grid grid-cols-2 gap-x-6 gap-y-2 flex-1">
                    <div><span className="text-muted-foreground">Staff ID:</span> <span className="font-medium">{selected.payload.staffId}</span></div>
                    <div><span className="text-muted-foreground">Full Name:</span> <span className="font-medium">{selected.payload.fullName}</span></div>
                    <div><span className="text-muted-foreground">Gender:</span> <span className="font-medium">{selected.payload.gender || "—"}</span></div>
                    <div><span className="text-muted-foreground">Phone:</span> <span className="font-medium">{selected.payload.phone}</span></div>
                    <div className="col-span-2"><span className="text-muted-foreground">Email:</span> <span className="font-medium">{selected.payload.email}</span></div>
                    <div className="col-span-2"><span className="text-muted-foreground">Location:</span> <span className="font-medium">{selected.payload.location}</span></div>
                  </div>
                </div>
              </div>

              <Separator />

              <div>
                <h3 className="font-semibold text-foreground mb-2">Section B — Contribution Settings</h3>
                <div className="grid grid-cols-2 gap-x-6 gap-y-2">
                  <div>
                    <span className="text-muted-foreground">Tranche 1:</span>{" "}
                    {selected.payload.savingsTranche.tranche1.enabled ? (
                      <span className="font-medium">₦{formatAmount(selected.payload.savingsTranche.tranche1.amount)}</span>
                    ) : (
                      <span className="text-muted-foreground italic">Disabled</span>
                    )}
                  </div>
                  <div>
                    <span className="text-muted-foreground">Tranche 2:</span>{" "}
                    {selected.payload.savingsTranche.tranche2.enabled ? (
                      <span className="font-medium">₦{formatAmount(selected.payload.savingsTranche.tranche2.amount)}</span>
                    ) : (
                      <span className="text-muted-foreground italic">Disabled</span>
                    )}
                  </div>
                  <div className="col-span-2">
                    <span className="text-muted-foreground">Target Savings:</span>{" "}
                    {selected.payload.savingsTranche.targetSavings.enabled ? (
                      <span className="font-medium">
                        Enabled — Target Date: {selected.payload.savingsTranche.targetSavings.targetDate || "Not set"}
                      </span>
                    ) : (
                      <span className="text-muted-foreground italic">Disabled</span>
                    )}
                  </div>
                </div>
              </div>

              <Separator />

              <div>
                <h3 className="font-semibold text-foreground mb-2">Section C — Next of Kin</h3>
                <div className="grid grid-cols-2 gap-x-6 gap-y-2">
                  <div><span className="text-muted-foreground">Name:</span> <span className="font-medium">{selected.payload.nextOfKin.name}</span></div>
                  <div><span className="text-muted-foreground">Relationship:</span> <span className="font-medium">{selected.payload.nextOfKin.relationship}</span></div>
                  <div><span className="text-muted-foreground">Phone:</span> <span className="font-medium">{selected.payload.nextOfKin.phone}</span></div>
                  <div><span className="text-muted-foreground">Email:</span> <span className="font-medium">{selected.payload.nextOfKin.email || "—"}</span></div>
                </div>
              </div>

              <Separator />

              <div className="flex items-center gap-3">
                <Checkbox
                  id="membership-fee"
                  checked={!!selected.payload.membershipFeePaid}
                  onCheckedChange={(checked) => toggleMembershipFee(selected, !!checked)}
                />
                <Label htmlFor="membership-fee" className="text-sm font-medium cursor-pointer">
                  Membership fee paid
                </Label>
                {selected.payload.membershipFeePaid && (
                  <Badge variant="outline" className="border-green-600 text-green-700 bg-green-50 ml-1">Confirmed</Badge>
                )}
                {selected.payload.paymentReference && (
                  <span className="text-xs text-muted-foreground ml-2">Ref: {selected.payload.paymentReference}</span>
                )}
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
                <Button
                  variant="default"
                  className="gap-1.5"
                  disabled={!selected.payload.membershipFeePaid}
                  onClick={() => { setConfirmAction("approve"); setActionRemarks(""); }}
                >
                  <CheckCircle className="h-4 w-4" /> Approve
                </Button>
                <Button
                  variant="destructive"
                  className="gap-1.5"
                  onClick={() => { setConfirmAction("reject"); setActionRemarks(""); }}
                >
                  <XCircle className="h-4 w-4" /> Reject
                </Button>
              </DialogFooter>
            )}
            {selected.status === "Approved" && (
              registrationJournalPosted ? (
                <p className="text-sm text-muted-foreground">This registration fee journal is posted. Reverse it only after arranging any refund and recording it with a separate journal; the automatic registration reversal is unavailable.</p>
              ) : (
                <ReverseTransactionButton
                  kind="registration"
                  requestId={selected.id}
                  onDone={() => { setSelected(null); reload(); triggerRefresh(); }}
                />
              )
            )}
          </DialogContent>
        )}
      </Dialog>

      <AlertDialog open={!!confirmAction} onOpenChange={(open) => { if (!open) setConfirmAction(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmAction === "approve" && "Approve Registration"}
              {confirmAction === "reject" && "Reject Registration"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmAction === "approve" && `Approve ${selected?.payload.fullName}'s registration? A member record and deduction instructions will be created.`}
              {confirmAction === "reject" && `Reject ${selected?.payload.fullName}'s registration?`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="py-2">
            <Label className="text-sm">Remarks {confirmAction === "reject" ? "(required)" : "(optional)"}</Label>
            <Textarea
              placeholder="Add remarks…"
              value={actionRemarks}
              onChange={(e) => setActionRemarks(e.target.value)}
              className="mt-1"
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={working}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={working || (confirmAction === "reject" && !actionRemarks.trim())}
              onClick={(e) => { e.preventDefault(); executeAction(); }}
            >
              {working ? (<><Loader2 className="inline animate-spin mr-2 h-4 w-4" /> Working…</>) : "Confirm"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
