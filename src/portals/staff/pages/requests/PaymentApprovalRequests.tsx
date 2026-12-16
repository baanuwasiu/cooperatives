import { useState, useMemo, useEffect, useCallback } from "react";
import { formatAmount } from "@/shared/utils/formatAmount";
import { useToast } from "@/shared/hooks/use-toast";
import { useAuth } from "@/shared/AuthContext";
import {
  listPaymentRequests,
  approvePaymentRequest,
  rejectPaymentRequest,
  redirectPaymentRequest,
  deletePaymentRequest,
  type PaymentRequestRow,
  type RequestStatus,
} from "@/shared/services/requests";
import { listAdminUsers, type StaffUser } from "@/shared/services/staffUsers";
import {
  Table, TableHeader, TableBody, TableRow, TableHead, TableCell,
} from "@/shared/ui/table";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/shared/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/shared/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Badge } from "@/shared/ui/badge";
import { Label } from "@/shared/ui/label";
import { Textarea } from "@/shared/ui/textarea";
import {
  Search, CheckCircle, XCircle, Send, Eye, Warehouse, Banknote, Loader2,
} from "lucide-react";

function TypeBadge({ type }: { type: string }) {
  if (type === "software") {
    return <Badge variant="outline" className="border-emerald-600 text-emerald-700 bg-emerald-50">Software</Badge>;
  }
  if (type === "membership-exit") {
    return <Badge variant="outline" className="border-slate-500 text-slate-700 bg-slate-50">Membership Exit</Badge>;
  }
  if (type === "cash-advance") {
    return <Badge variant="outline" className="border-purple-500 text-purple-600 bg-purple-50"><Banknote className="h-3 w-3 mr-1" />Cash Advance</Badge>;
  }
  return <Badge variant="outline" className="border-blue-500 text-blue-600 bg-blue-50"><Warehouse className="h-3 w-3 mr-1" />Vendor/Expense</Badge>;
}

function StatusBadge({ status }: { status: RequestStatus }) {
  switch (status) {
    case "Pending":
      return <Badge variant="outline" className="border-amber-500 text-amber-600 bg-amber-50">Pending</Badge>;
    case "Approved":
      return <Badge className="bg-green-600 text-white">Verified</Badge>;
    case "Rejected":
      return <Badge variant="destructive">Rejected</Badge>;
    default:
      return <Badge variant="outline">{status}</Badge>;
  }
}

export default function PaymentApprovalRequests() {
  const { toast } = useToast();
  const { user, member } = useAuth();
  const actorId = user?.id ?? "";
  const actorName = member
    ? `${member.other_names ?? ""} ${member.surname ?? ""}`.trim()
    : (user?.email ?? "User");

  const [requests, setRequests] = useState<PaymentRequestRow[]>([]);
  const [administrators, setAdministrators] = useState<StaffUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState("assigned");
  const [busy, setBusy] = useState(false);

  // Action states
  const [actionTarget, setActionTarget] = useState<PaymentRequestRow | null>(null);
  const [actionType, setActionType] = useState<"approve" | "reject" | "redirect" | "view" | null>(null);
  const [comment, setComment] = useState("");
  const [redirectTo, setRedirectTo] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setRequests(await listPaymentRequests());
    } catch (e) {
      toast({ title: "Failed to load", description: (e as Error).message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => {
    listAdminUsers().then(setAdministrators).catch(() => {});
  }, []);

  const assignedToMe = useMemo(() => {
    let list = requests.filter(
      (r) => String(r.payload.verifierId ?? "") === String(actorId) && r.status === "Pending",
    );
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (r) =>
          r.payload.description.toLowerCase().includes(q) ||
          r.payload.createdByName.toLowerCase().includes(q),
      );
    }
    return list;
  }, [requests, search, actorId]);

  const mySubmissions = useMemo(() => {
    let list = requests.filter((r) => r.payload.createdBy === actorId);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (r) =>
          r.payload.description.toLowerCase().includes(q) ||
          r.payload.verifierName.toLowerCase().includes(q),
      );
    }
    return list;
  }, [requests, search, actorId]);

  const openAction = (request: PaymentRequestRow, type: "approve" | "reject" | "redirect" | "view") => {
    setActionTarget(request);
    setActionType(type);
    setComment("");
    setRedirectTo("");
  };

  const closeAction = () => {
    setActionTarget(null);
    setActionType(null);
    setComment("");
    setRedirectTo("");
  };

  const handleApprove = async () => {
    if (!actionTarget) return;
    setBusy(true);
    try {
      await approvePaymentRequest(actionTarget, actorId, actorName, comment || undefined);
      toast({
        title: "Payment Request Approved",
        description: `₦${formatAmount(Number(actionTarget.amount ?? actionTarget.payload.amount))} has been verified and added to pending payments.`,
      });
      closeAction();
      await refresh();
    } catch (e) {
      toast({ title: "Approval failed", description: (e as Error).message, variant: "destructive" });
    } finally { setBusy(false); }
  };

  const handleReject = async () => {
    if (!actionTarget || !comment.trim()) return;
    setBusy(true);
    try {
      await rejectPaymentRequest(actionTarget, actorId, actorName, comment);
      toast({ title: "Payment Request Rejected", description: "Request has been rejected.", variant: "destructive" });
      closeAction();
      await refresh();
    } catch (e) {
      toast({ title: "Rejection failed", description: (e as Error).message, variant: "destructive" });
    } finally { setBusy(false); }
  };

  const handleRedirect = async () => {
    if (!actionTarget || !redirectTo) return;
    const newVerifier = administrators.find((a) => a.userId === redirectTo);
    if (!newVerifier) return;
    setBusy(true);
    try {
      const newName = `${newVerifier.firstName} ${newVerifier.lastName}`.trim();
      await redirectPaymentRequest(actionTarget, actorId, actorName, newVerifier.userId, newName, comment || undefined);
      toast({ title: "Payment Request Redirected", description: `Redirected to ${newName}.` });
      closeAction();
      await refresh();
    } catch (e) {
      toast({ title: "Redirect failed", description: (e as Error).message, variant: "destructive" });
    } finally { setBusy(false); }
  };

  const handleDelete = async (request: PaymentRequestRow) => {
    try {
      await deletePaymentRequest(request.id);
      toast({ title: "Payment Request Deleted", description: "Request has been removed." });
      await refresh();
    } catch (e) {
      toast({ title: "Delete failed", description: (e as Error).message, variant: "destructive" });
    }
  };

  const renderTable = (list: PaymentRequestRow[], isAssigned: boolean) => (
    <div className="rounded-md border bg-card">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/50">
            <TableHead>ID</TableHead>
            <TableHead>Type</TableHead>
            <TableHead>Description</TableHead>
            <TableHead className="text-right">Amount (₦)</TableHead>
            <TableHead>{isAssigned ? "Requested By" : "Sent To"}</TableHead>
            <TableHead>Date</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-center">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading ? (
            <TableRow>
              <TableCell colSpan={8} className="text-center py-8">
                <Loader2 className="h-5 w-5 animate-spin mx-auto text-muted-foreground" />
              </TableCell>
            </TableRow>
          ) : list.length === 0 ? (
            <TableRow>
              <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                No payment requests found.
              </TableCell>
            </TableRow>
          ) : (
            list.map((r) => (
              <TableRow key={r.id}>
                <TableCell className="font-mono text-xs">{r.id.slice(0, 8).toUpperCase()}</TableCell>
                <TableCell><TypeBadge type={r.payload.type} /></TableCell>
                <TableCell className="max-w-[200px] truncate">{r.payload.description}</TableCell>
                <TableCell className="text-right font-semibold">₦{formatAmount(Number(r.amount ?? r.payload.amount))}</TableCell>
                <TableCell className="text-sm">{isAssigned ? r.payload.createdByName : r.payload.verifierName}</TableCell>
                <TableCell className="text-sm">{r.createdAt.split("T")[0]}</TableCell>
                <TableCell><StatusBadge status={r.status} /></TableCell>
                <TableCell>
                  <div className="flex items-center justify-center gap-1">
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openAction(r, "view")} title="View details">
                      <Eye className="h-3.5 w-3.5" />
                    </Button>
                    {isAssigned && r.status === "Pending" && (
                      <>
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-green-600 hover:text-green-700 hover:bg-green-50" onClick={() => openAction(r, "approve")} title="Approve">
                          <CheckCircle className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:bg-destructive/10" onClick={() => openAction(r, "reject")} title="Reject">
                          <XCircle className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-blue-600 hover:bg-blue-50" onClick={() => openAction(r, "redirect")} title="Redirect">
                          <Send className="h-3.5 w-3.5" />
                        </Button>
                      </>
                    )}
                    {!isAssigned && r.status === "Pending" && r.payload.createdBy === actorId && (
                      <>
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-blue-600 hover:bg-blue-50" onClick={() => openAction(r, "redirect")} title="Redirect">
                          <Send className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:bg-destructive/10" onClick={() => handleDelete(r)} title="Delete">
                          <XCircle className="h-3.5 w-3.5" />
                        </Button>
                      </>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  );

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Payment Requests</h1>
        <p className="text-sm text-muted-foreground">
          Review and manage payment requests requiring your verification.
        </p>
      </div>

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input placeholder="Search requests…" className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="assigned" className="gap-1.5">
            Assigned to Me
            {assignedToMe.length > 0 && (
              <Badge variant="destructive" className="ml-1 h-5 min-w-5 text-[10px] px-1">{assignedToMe.length}</Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="submissions">My Submissions</TabsTrigger>
        </TabsList>
        <TabsContent value="assigned" className="mt-4">{renderTable(assignedToMe, true)}</TabsContent>
        <TabsContent value="submissions" className="mt-4">{renderTable(mySubmissions, false)}</TabsContent>
      </Tabs>

      <Dialog open={!!actionTarget && !!actionType} onOpenChange={(open) => !open && closeAction()}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {actionType === "view" && "Payment Request Details"}
              {actionType === "approve" && "Approve Payment Request"}
              {actionType === "reject" && "Reject Payment Request"}
              {actionType === "redirect" && "Redirect Payment Request"}
            </DialogTitle>
            {actionType !== "view" && (
              <DialogDescription>
                {actionType === "approve" && "Approving this request will add it to the pending payments list for disbursement."}
                {actionType === "reject" && "Please provide a reason for rejecting this request."}
                {actionType === "redirect" && "Reassign this request to another administrator for verification."}
              </DialogDescription>
            )}
          </DialogHeader>

          {actionTarget && (
            <div className="space-y-4">
              <div className="bg-muted/50 border rounded-md p-3 space-y-1.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">ID:</span>
                  <span className="font-mono">{actionTarget.id.slice(0, 8).toUpperCase()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Type:</span>
                  <TypeBadge type={actionTarget.payload.type} />
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Amount:</span>
                  <span className="font-semibold">₦{formatAmount(Number(actionTarget.amount ?? actionTarget.payload.amount))}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Description:</span>
                  <span className="text-right max-w-[250px]">{actionTarget.payload.description}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Payment Method:</span>
                  <span className="capitalize">{(actionTarget.payload.paymentMethod ?? "bank-transfer").replace("-", " ")}</span>
                </div>
                {actionTarget.payload.vendorName && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Vendor:</span>
                    <span>{actionTarget.payload.vendorName}</span>
                  </div>
                )}
                {actionTarget.payload.payeeName && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Payee:</span>
                    <span>{actionTarget.payload.payeeName}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Bank:</span>
                  <span>{actionTarget.payload.bankName} — {actionTarget.payload.accountNumber}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Requested by:</span>
                  <span>{actionTarget.payload.createdByName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Date:</span>
                  <span>{actionTarget.createdAt.split("T")[0]}</span>
                </div>
                {actionTarget.payload.reference && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Reference:</span>
                    <span>{actionTarget.payload.reference}</span>
                  </div>
                )}
              </div>

              {actionType === "approve" && (
                <div className="space-y-2">
                  <Label>Approval Note (Optional)</Label>
                  <Textarea placeholder="Add an approval note…" value={comment} onChange={(e) => setComment(e.target.value)} rows={2} />
                </div>
              )}

              {actionType === "reject" && (
                <div className="space-y-2">
                  <Label>Reason for Rejection <span className="text-destructive">*</span></Label>
                  <Textarea placeholder="Explain why this request is being rejected…" value={comment} onChange={(e) => setComment(e.target.value)} rows={3} />
                </div>
              )}

              {actionType === "redirect" && (
                <div className="space-y-2">
                  <Label>Redirect to Administrator</Label>
                  <Select value={redirectTo} onValueChange={setRedirectTo}>
                    <SelectTrigger><SelectValue placeholder="Select administrator" /></SelectTrigger>
                    <SelectContent>
                      {administrators
                        .filter((a) =>
          String(a.userId) !== String(actorId) &&
          String(a.userId) !== String(actionTarget.payload.verifierId),
        )
                        .map((a) => (
                          <SelectItem key={a.userId} value={a.userId}>
  {`${a.firstName} ${a.lastName}`.trim()} — {a.staffId ?? String(a.userId).slice(0, 8)}
</SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                  <div className="space-y-2">
                    <Label>Comment (Optional)</Label>
                    <Textarea placeholder="Add a note…" value={comment} onChange={(e) => setComment(e.target.value)} rows={2} />
                  </div>
                </div>
              )}
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={closeAction} disabled={busy}>
              {actionType === "view" ? "Close" : "Cancel"}
            </Button>
            {actionType === "approve" && (
              <Button onClick={handleApprove} disabled={busy} className="bg-green-600 hover:bg-green-700 text-white">
                {busy ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <CheckCircle className="h-4 w-4 mr-1.5" />}
                Approve & Add to Pending
              </Button>
            )}
            {actionType === "reject" && (
              <Button variant="destructive" onClick={handleReject} disabled={busy || !comment.trim()}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <XCircle className="h-4 w-4 mr-1.5" />}
                Reject
              </Button>
            )}
            {actionType === "redirect" && (
              <Button onClick={handleRedirect} disabled={busy || !redirectTo}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <Send className="h-4 w-4 mr-1.5" />}
                Redirect
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
