import { useState, useMemo, useEffect } from "react";
import {
  DirectPurchaseRow,
  listDirectPurchaseRequests,
  approveDirectPurchaseRequest,
  rejectDirectPurchaseRequest,
  confirmDirectPurchasePayment,
  fulfillDirectPurchaseRequest,
} from "@/shared/services/requests";
import { useAuth } from "@/shared/AuthContext";
import { formatAmount } from "@/shared/utils/formatAmount";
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
import {
  CheckCircle, XCircle, Search, ChevronLeft, ChevronRight, PackageCheck, ShoppingCart, CreditCard, PackageOpen,
} from "lucide-react";

type StatusFilter = "Pending" | "Approved" | "Rejected" | "Fulfilled" | "all";

function statusBadge(r: DirectPurchaseRow) {
  if (r.status === "Pending") return <Badge variant="outline" className="border-yellow-500 text-yellow-600 bg-yellow-50">Awaiting Payment</Badge>;
  if (r.status === "Rejected") return <Badge variant="outline" className="border-destructive text-destructive bg-destructive/5">Rejected</Badge>;
  if (r.status === "Approved" && r.payload.paymentConfirmed) return <Badge variant="outline" className="border-green-600 text-green-700 bg-green-50">Paid</Badge>;
  if (r.status === "Cancelled") return <Badge variant="outline" className="border-muted text-muted-foreground">Cancelled</Badge>;
  return <Badge variant="outline" className="border-blue-500 text-blue-600 bg-blue-50">Approved</Badge>;
}

const PAGE_SIZE = 10;

export default function DirectPurchaseRequests() {
  const { toast } = useToast();
  const { user } = useAuth();
  const [requests, setRequests] = useState<DirectPurchaseRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("Pending");
  const [page, setPage] = useState(1);

  const [selected, setSelected] = useState<DirectPurchaseRow | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  const [confirmAction, setConfirmAction] = useState<"approve" | "reject" | "pay" | "fulfill" | null>(null);
  const [rejectRemarks, setRejectRemarks] = useState("");
  const [busy, setBusy] = useState(false);

  const reload = async () => {
    setLoading(true);
    try {
      const rows = await listDirectPurchaseRequests();
      setRequests(rows);
    } catch (e: any) {
      toast({ title: "Failed to load", description: e.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { reload(); }, []);

  const filtered = useMemo(() => {
    let list = [...requests];
    if (statusFilter !== "all") list = list.filter((r) => r.status === statusFilter);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (r) =>
          r.payload.requesterName?.toLowerCase().includes(q) ||
          r.payload.email?.toLowerCase().includes(q) ||
          r.payload.phone?.includes(q) ||
          r.id.toLowerCase().includes(q) ||
          (r.payload.approvalNumber && r.payload.approvalNumber.toLowerCase().includes(q))
      );
    }
    return list;
  }, [requests, statusFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  async function handleApprove() {
    if (!selected || !user?.id) return;
    setBusy(true);
    try {
      const approvalNumber = await approveDirectPurchaseRequest(selected, user.id);
      toast({ title: "Purchase Approved", description: `Approval Number: ${approvalNumber}` });
      await reload();
      setSelected({ ...selected, status: "Approved", payload: { ...selected.payload, approvalNumber } });
    } catch (e: any) {
      toast({ title: "Approval failed", description: e.message, variant: "destructive" });
    } finally {
      setBusy(false);
      setConfirmAction(null);
    }
  }

  async function handleMarkPaid() {
    if (!selected || !user?.id) return;
    setBusy(true);
    try {
      const name = user.email ?? "Administrator";
      await confirmDirectPurchasePayment(selected, user.id, name);
      toast({ title: "Payment Confirmed", description: `Approval #${selected.payload.approvalNumber} marked as paid.` });
      await reload();
      setSelected({ ...selected, payload: { ...selected.payload, paymentConfirmed: true, paymentConfirmedBy: name } });
    } catch (e: any) {
      toast({ title: "Failed", description: e.message, variant: "destructive" });
    } finally {
      setBusy(false);
      setConfirmAction(null);
    }
  }

  async function handleFulfill() {
    if (!selected || !user?.id) return;
    setBusy(true);
    try {
      const name = user.email ?? "Store Staff";
      await fulfillDirectPurchaseRequest(selected, user.id, name);
      toast({ title: "Order Fulfilled", description: `Approval #${selected.payload.approvalNumber} handed over.` });
      await reload();
      setSelected({ ...selected, status: "Fulfilled", payload: { ...selected.payload, fulfilled: true, fulfilledBy: name } });
    } catch (e: any) {
      toast({ title: "Failed", description: e.message, variant: "destructive" });
    } finally {
      setBusy(false);
      setConfirmAction(null);
    }
  }

  async function handleReject() {
    if (!selected || !user?.id) return;
    setBusy(true);
    try {
      await rejectDirectPurchaseRequest(selected, user.id, rejectRemarks);
      toast({ title: "Purchase Rejected" });
      await reload();
      setDialogOpen(false);
      setSelected(null);
    } catch (e: any) {
      toast({ title: "Failed", description: e.message, variant: "destructive" });
    } finally {
      setBusy(false);
      setConfirmAction(null);
      setRejectRemarks("");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3 mb-2">
        <PackageCheck className="h-7 w-7 text-primary" />
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Direct Purchase Requests</h1>
          <p className="text-muted-foreground text-sm">Review purchase requests from members and non-members</p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-[200px]">
          <Label className="text-xs text-muted-foreground mb-1 block">Search</Label>
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Name, email, phone, approval #…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} className="pl-9 h-9" />
          </div>
        </div>
        <div className="w-[150px]">
          <Label className="text-xs text-muted-foreground mb-1 block">Status</Label>
          <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v as StatusFilter); setPage(1); }}>
            <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="Pending">Pending</SelectItem>
              <SelectItem value="Approved">Approved</SelectItem>
              <SelectItem value="Fulfilled">Fulfilled</SelectItem>
              <SelectItem value="Rejected">Rejected</SelectItem>
              <SelectItem value="all">All</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Approval #</TableHead>
              <TableHead>Requester</TableHead>
              <TableHead className="hidden md:table-cell">Email</TableHead>
              <TableHead className="hidden sm:table-cell">Phone</TableHead>
              <TableHead className="text-center">Items</TableHead>
              <TableHead className="text-right">Total (₦)</TableHead>
              <TableHead className="hidden md:table-cell">Date</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={8} className="text-center py-12 text-muted-foreground">Loading…</TableCell></TableRow>
            ) : paginated.length === 0 ? (
              <TableRow><TableCell colSpan={8} className="text-center py-12 text-muted-foreground">No requests found.</TableCell></TableRow>
            ) : (
              paginated.map((r) => (
                <TableRow key={r.id} className="cursor-pointer hover:bg-muted/60" onClick={() => { setSelected(r); setDialogOpen(true); }}>
                  <TableCell className="font-mono text-xs">{r.payload.approvalNumber ?? "—"}</TableCell>
                  <TableCell className="font-medium">{r.payload.requesterName}</TableCell>
                  <TableCell className="hidden md:table-cell text-muted-foreground text-sm">{r.payload.email}</TableCell>
                  <TableCell className="hidden sm:table-cell text-muted-foreground text-sm">{r.payload.phone}</TableCell>
                  <TableCell className="text-center">{r.payload.items?.length ?? 0}</TableCell>
                  <TableCell className="text-right font-mono">₦{formatAmount(r.payload.totalAmount)}</TableCell>
                  <TableCell className="hidden md:table-cell text-muted-foreground text-sm">{new Date(r.createdAt).toLocaleDateString()}</TableCell>
                  <TableCell>{statusBadge(r)}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted-foreground">Page {page} of {totalPages} · {filtered.length} result(s)</span>
          <div className="flex gap-1">
            <Button variant="outline" size="icon" className="h-8 w-8" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="icon" className="h-8 w-8" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Detail Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <ShoppingCart className="h-5 w-5 text-primary" /> Direct Purchase
                </DialogTitle>
                <DialogDescription>
                  {selected.payload.approvalNumber ? `Approval #: ${selected.payload.approvalNumber}` : "Pending admin review"}
                </DialogDescription>
              </DialogHeader>

              {/* Requester */}
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-muted-foreground">Requester Information</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-muted/30 rounded-lg p-3">
                  <div><span className="text-xs text-muted-foreground">Name</span><p className="font-medium text-sm">{selected.payload.requesterName}</p></div>
                  <div><span className="text-xs text-muted-foreground">Email</span><p className="font-medium text-sm">{selected.payload.email}</p></div>
                  <div><span className="text-xs text-muted-foreground">Phone</span><p className="font-medium text-sm">{selected.payload.phone}</p></div>
                </div>
              </div>

              <Separator />

              {/* Items */}
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-muted-foreground">Requested Items</h3>
                <div className="rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Product</TableHead>
                        <TableHead className="text-center">SKU</TableHead>
                        <TableHead className="text-center">Qty</TableHead>
                        <TableHead className="text-right">Unit Price</TableHead>
                        <TableHead className="text-right">Total</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(selected.payload.items ?? []).map((item, i) => (
                        <TableRow key={i}>
                          <TableCell className="font-medium text-sm">{item.productName}</TableCell>
                          <TableCell className="text-center font-mono text-xs">{item.sku ?? "—"}</TableCell>
                          <TableCell className="text-center">{item.quantity}</TableCell>
                          <TableCell className="text-right font-mono text-sm">₦{formatAmount(item.unitPrice)}</TableCell>
                          <TableCell className="text-right font-mono text-sm">₦{formatAmount(item.totalAmount)}</TableCell>
                        </TableRow>
                      ))}
                      <TableRow className="bg-muted/30 font-semibold">
                        <TableCell colSpan={4} className="text-right">Grand Total</TableCell>
                        <TableCell className="text-right font-mono">₦{formatAmount(selected.payload.totalAmount)}</TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </div>
              </div>

              <Separator />

              {/* Payment Details */}
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-muted-foreground flex items-center gap-2">
                  <CreditCard className="h-4 w-4" /> Payment Details
                </h3>
                {selected.payload.paymentReference || selected.payload.paymentPayerBank || selected.payload.paymentPayerName ? (
                  <div className="grid grid-cols-1 gap-3 rounded-lg border bg-muted/20 p-3 sm:grid-cols-3">
                    <div>
                      <span className="text-xs text-muted-foreground">Payment Reference</span>
                      <p className="font-mono text-sm font-semibold">{selected.payload.paymentReference || "—"}</p>
                    </div>
                    <div>
                      <span className="text-xs text-muted-foreground">Payer Bank</span>
                      <p className="text-sm font-medium">{selected.payload.paymentPayerBank || "—"}</p>
                    </div>
                    <div>
                      <span className="text-xs text-muted-foreground">Payer Name</span>
                      <p className="text-sm font-medium">{selected.payload.paymentPayerName || "—"}</p>
                    </div>
                    <div>
                      <span className="text-xs text-muted-foreground">Payment Date</span>
                      <p className="text-sm font-medium">{selected.payload.paymentDate || "—"}</p>
                    </div>
                    {selected.payload.paymentDetailsSubmittedAt && (
                      <p className="text-[11px] text-muted-foreground sm:col-span-3">
                        Submitted {new Date(selected.payload.paymentDetailsSubmittedAt).toLocaleString()}
                      </p>
                    )}
                    {selected.payload.paymentDueAt && (
                      <p className="text-[11px] text-muted-foreground sm:col-span-3">
                        Payment window ends {new Date(selected.payload.paymentDueAt).toLocaleString()}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="rounded-lg border border-dashed bg-muted/20 p-3 text-xs text-muted-foreground">
                    Customer has not submitted payment details yet.
                  </p>
                )}
                {(selected.status === "Pending" || selected.status === "Approved") && !selected.payload.paymentConfirmed && (
                  <Button
                    className="gap-1.5"
                    disabled={!selected.payload.paymentReference}
                    onClick={() => setConfirmAction("pay")}
                  >
                    <CreditCard className="h-4 w-4" /> Confirm Payment Received
                  </Button>
                )}
              </div>

              <Separator />

              {/* Status */}
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-muted-foreground">Status</h3>
                <div className="flex items-center gap-3">
                  {statusBadge(selected)}
                  {selected.payload.approvalNumber && (
                    <span className="text-sm font-mono bg-primary/10 text-primary px-2 py-0.5 rounded">{selected.payload.approvalNumber}</span>
                  )}
                </div>
                {selected.payload.remarks && (
                  <div className="bg-destructive/5 border border-destructive/20 rounded-lg p-3 text-sm text-destructive">
                    <strong>Remarks:</strong> {selected.payload.remarks}
                  </div>
                )}
              </div>

              {/* Actions: Pending */}
              {selected.status === "Pending" && (
                <DialogFooter className="flex gap-2 pt-2">
                  <Button variant="destructive" className="gap-1.5" onClick={() => setConfirmAction("reject")}><XCircle className="h-4 w-4" /> Reject</Button>
                  <Button className="gap-1.5" onClick={() => setConfirmAction("approve")}><CheckCircle className="h-4 w-4" /> Approve</Button>
                </DialogFooter>
              )}

              {/* Actions: Paid → fulfill */}
              {selected.status === "Approved" && selected.payload.paymentConfirmed && !selected.payload.fulfilled && (
                <div className="space-y-2 pt-2 border-t">
                  <DialogFooter>
                    <Button className="gap-1.5" onClick={() => setConfirmAction("fulfill")}><PackageOpen className="h-4 w-4" /> Mark as Fulfilled</Button>
                  </DialogFooter>
                </div>
              )}

              {selected.status === "Fulfilled" && (
                <div className="bg-primary/5 border border-primary/20 rounded-lg p-3 text-sm text-primary">
                  <strong>Order fulfilled</strong> — items handed over by {selected.payload.fulfilledBy ?? "store staff"}.
                </div>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmAction === "approve"} onOpenChange={(o) => !o && setConfirmAction(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Approve Purchase Request?</AlertDialogTitle>
            <AlertDialogDescription>
              An approval number will be generated and shared with the requester. They will present this number at the physical store to redeem their items after payment.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction disabled={busy} onClick={handleApprove}>Approve</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmAction === "reject"} onOpenChange={(o) => !o && setConfirmAction(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reject Purchase Request?</AlertDialogTitle>
            <AlertDialogDescription>Please provide a reason for rejection.</AlertDialogDescription>
          </AlertDialogHeader>
          <Textarea
            placeholder="Reason for rejection…"
            value={rejectRemarks}
            onChange={(e) => setRejectRemarks(e.target.value)}
            className="my-2"
          />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction disabled={busy} onClick={handleReject} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Reject</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmAction === "pay"} onOpenChange={(o) => !o && setConfirmAction(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm Payment Received?</AlertDialogTitle>
            <AlertDialogDescription>
              Confirm that payment of ₦{formatAmount(selected?.payload.totalAmount ?? 0)} for approval #{selected?.payload.approvalNumber} has been verified in the cooperative's bank account.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction disabled={busy} onClick={handleMarkPaid}>Confirm Payment</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmAction === "fulfill"} onOpenChange={(o) => !o && setConfirmAction(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Mark as Fulfilled?</AlertDialogTitle>
            <AlertDialogDescription>
              Confirm that the items for approval #{selected?.payload.approvalNumber} have been handed over to the requester.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction disabled={busy} onClick={handleFulfill}>Mark Fulfilled</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
