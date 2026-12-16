import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, ChevronLeft, ChevronRight, Loader2, PackageCheck, Search, Truck } from "lucide-react";

import { formatAmount } from "@/shared/utils/formatAmount";
import ReverseTransactionButton from "@/portals/staff/components/ReverseTransactionButton";
import { useToast } from "@/shared/hooks/use-toast";
import { useAuth } from "@/shared/AuthContext";
import {
  Table, TableHeader, TableBody, TableRow, TableHead, TableCell,
} from "@/shared/ui/table";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from "@/shared/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/shared/ui/alert-dialog";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Badge } from "@/shared/ui/badge";
import { Separator } from "@/shared/ui/separator";
import {
  fulfillDirectPurchaseRequest,
  listDirectPurchaseRequests,
  type DirectPurchaseRow,
} from "@/shared/services/requests";

type FulfillmentFilter = "pending" | "fulfilled" | "all";
const PAGE_SIZE = 10;

const orderCode = (row: DirectPurchaseRow) =>
  row.reference || row.payload.approvalNumber || row.id;

export default function DirectSales() {
  const { toast } = useToast();
  const { user } = useAuth();
  const [requests, setRequests] = useState<DirectPurchaseRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FulfillmentFilter>("pending");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<DirectPurchaseRow | null>(null);
  const [confirmFulfill, setConfirmFulfill] = useState(false);
  const [busy, setBusy] = useState(false);

  const reload = async () => {
    setLoading(true);
    try {
      const rows = await listDirectPurchaseRequests();
      setRequests(rows.filter((row) => row.payload.paymentConfirmed));
    } catch (e) {
      toast({ title: "Failed to load direct sales", description: (e as Error).message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void reload(); }, []);

  const filtered = useMemo(() => {
    let list = [...requests];
    if (filter === "pending") list = list.filter((r) => !r.payload.fulfilled && r.status !== "Fulfilled");
    if (filter === "fulfilled") list = list.filter((r) => r.payload.fulfilled || r.status === "Fulfilled");
    const query = search.trim().toLowerCase();
    if (query) {
      list = list.filter((r) => [
        orderCode(r),
        r.payload.requesterName,
        r.payload.phone,
        r.payload.email,
        ...(r.payload.items ?? []).map((item) => item.productName),
      ].some((value) => String(value ?? "").toLowerCase().includes(query)));
    }
    return list;
  }, [requests, filter, search]);

  useEffect(() => { setPage(1); }, [filter, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const markFulfilled = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      await fulfillDirectPurchaseRequest(selected, user?.id ?? "", user?.email ?? "Store Staff");
      toast({ title: "Items handed over", description: `${orderCode(selected)} marked as fulfilled.` });
      setConfirmFulfill(false);
      setSelected(null);
      await reload();
    } catch (e) {
      toast({ title: "Handover failed", description: (e as Error).message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <PackageCheck className="h-7 w-7 text-primary" />
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Direct Sales</h1>
          <p className="text-sm text-muted-foreground">Release items to customers whose payment has been confirmed.</p>
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[220px] flex-1">
          <label className="mb-1 block text-xs text-muted-foreground">Search</label>
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              className="h-9 pl-9"
              placeholder="Order code, customer, phone or item..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
        <div className="flex gap-1 rounded-lg border p-1">
          {[
            { value: "pending", label: "Awaiting handover" },
            { value: "fulfilled", label: "Picked up" },
            { value: "all", label: "All" },
          ].map((option) => (
            <Button
              key={option.value}
              size="sm"
              variant={filter === option.value ? "default" : "ghost"}
              onClick={() => setFilter(option.value as FulfillmentFilter)}
            >
              {option.label}
            </Button>
          ))}
        </div>
      </div>

      <div className="rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Order code</TableHead>
              <TableHead>Customer</TableHead>
              <TableHead>Items</TableHead>
              <TableHead className="text-right">Total</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={5} className="py-12 text-center text-muted-foreground"><Loader2 className="mx-auto h-5 w-5 animate-spin" /></TableCell></TableRow>
            ) : paginated.length === 0 ? (
              <TableRow><TableCell colSpan={5} className="py-12 text-center text-muted-foreground">No paid orders awaiting handover.</TableCell></TableRow>
            ) : paginated.map((row) => {
              const fulfilled = row.payload.fulfilled || row.status === "Fulfilled";
              return (
                <TableRow key={row.id} className="cursor-pointer hover:bg-muted/60" onClick={() => setSelected(row)}>
                  <TableCell className="font-mono text-sm font-semibold">{orderCode(row)}</TableCell>
                  <TableCell>
                    <p className="text-sm font-medium">{row.payload.requesterName}</p>
                    <p className="text-xs text-muted-foreground">{row.payload.phone}</p>
                  </TableCell>
                  <TableCell className="max-w-[220px] truncate text-xs">
                    {(row.payload.items ?? []).map((item) => `${item.quantity}× ${item.productName}`).join(", ")}
                  </TableCell>
                  <TableCell className="text-right font-mono text-sm">₦{formatAmount(row.payload.totalAmount)}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className={fulfilled ? "border-green-600 bg-green-50 text-green-700" : "border-amber-500 bg-amber-50 text-amber-700"}>
                      {fulfilled ? "Picked up" : "Awaiting handover"}
                    </Badge>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted-foreground">Page {page} of {totalPages} · {filtered.length} result(s)</span>
          <div className="flex gap-1">
            <Button variant="outline" size="icon" className="h-8 w-8" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft className="h-4 w-4" /></Button>
            <Button variant="outline" size="icon" className="h-8 w-8" disabled={page >= totalPages} onClick={() => setPage(page + 1)}><ChevronRight className="h-4 w-4" /></Button>
          </div>
        </div>
      )}

      <Dialog open={!!selected} onOpenChange={(open) => { if (!open) setSelected(null); }}>
        <DialogContent className="w-[calc(100vw-2rem)] max-w-2xl max-h-[90vh] overflow-y-auto">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center justify-between gap-3">
                  <span className="font-mono">{orderCode(selected)}</span>
                  <Badge variant="outline" className="border-green-600 bg-green-50 text-green-700">Payment confirmed</Badge>
                </DialogTitle>
                <DialogDescription>{selected.payload.requesterName} · {selected.payload.phone} · {selected.payload.email}</DialogDescription>
              </DialogHeader>

              <div className="overflow-hidden rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Item</TableHead>
                      <TableHead className="text-center">Qty</TableHead>
                      <TableHead className="text-right">Unit Price</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(selected.payload.items ?? []).map((item, index) => (
                      <TableRow key={index}>
                        <TableCell className="text-sm font-medium">{item.productName}</TableCell>
                        <TableCell className="text-center">{item.quantity}</TableCell>
                        <TableCell className="text-right font-mono text-xs">₦{formatAmount(item.unitPrice)}</TableCell>
                        <TableCell className="text-right font-mono text-xs">₦{formatAmount(item.totalAmount)}</TableCell>
                      </TableRow>
                    ))}
                    <TableRow className="bg-muted/30 font-semibold">
                      <TableCell colSpan={3} className="text-right">Total</TableCell>
                      <TableCell className="text-right font-mono">₦{formatAmount(selected.payload.totalAmount)}</TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </div>

              <div className="grid gap-2 rounded-lg border bg-muted/20 p-3 text-xs sm:grid-cols-2">
                <p><span className="text-muted-foreground">Payment confirmed by:</span> {selected.payload.paymentConfirmedBy ?? "—"}</p>
                <p><span className="text-muted-foreground">Payment details:</span> {selected.payload.paymentReference ?? "—"} · {selected.payload.paymentPayerBank ?? "—"}</p>
              </div>

              <Separator />

              {selected.payload.fulfilled || selected.status === "Fulfilled" ? (
                <div className="flex items-center gap-2 rounded-lg border border-green-300 bg-green-50 p-3 text-sm text-green-800">
                  <CheckCircle2 className="h-4 w-4" /> Items have been handed over.
                </div>
              ) : (
                <div className="space-y-3">
                  <Button className="w-full gap-1.5" onClick={() => setConfirmFulfill(true)} disabled={busy}>
                    <Truck className="h-4 w-4" /> Mark as fulfilled
                  </Button>
                  <div className="rounded-lg border border-dashed p-3">
                    <p className="text-xs font-medium text-muted-foreground">Stock-out or cannot hand over?</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      Use reversal to undo this sale and restore the items.
                    </p>
                    <div className="mt-2">
                      <ReverseTransactionButton
                        kind="purchase"
                        requestId={selected.id}
                        onDone={() => { setSelected(null); void reload(); }}
                      />
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmFulfill} onOpenChange={setConfirmFulfill}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm item handover?</AlertDialogTitle>
            <AlertDialogDescription>
              Confirm that all items for <strong>{selected ? orderCode(selected) : ""}</strong> have been physically handed to {selected?.payload.requesterName}.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction disabled={busy} onClick={(e) => { e.preventDefault(); void markFulfilled(); }}>
              {busy ? "Confirming..." : "Confirm handover"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
