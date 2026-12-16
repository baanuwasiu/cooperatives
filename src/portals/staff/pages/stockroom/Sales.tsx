import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Loader2, PackageCheck, Search, ShoppingBag } from "lucide-react";

import { Card, CardContent } from "@/shared/ui/card";
import { Input } from "@/shared/ui/input";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/shared/ui/table";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from "@/shared/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/shared/ui/alert-dialog";
import { Separator } from "@/shared/ui/separator";
import { Textarea } from "@/shared/ui/textarea";
import { useToast } from "@/shared/hooks/use-toast";
import { useAuth } from "@/shared/AuthContext";
import { formatAmount } from "@/shared/utils/formatAmount";
import { listProducts, type Product } from "@/shared/services/products";
import {
  fulfillCreditSalesRequest,
  listCreditSalesRequests,
  reverseCreditSalesRequest,
  type CreditSalesRow,
} from "@/shared/services/requests";

const pickupCode = (row: CreditSalesRow) =>
  row.payload.pickupCode || row.reference || row.id.toUpperCase();

const itemSummary = (row: CreditSalesRow) => {
  const items = row.payload.items ?? [];
  if (items.length === 0) return row.payload.purpose || "No items";
  if (items.length === 1) return `${items[0].productName} × ${items[0].quantity}`;
  return `${items[0].productName} +${items.length - 1} more`;
};

export default function CreditSales() {
  const { toast } = useToast();
  const { user } = useAuth();
  const [rows, setRows] = useState<CreditSalesRow[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<CreditSalesRow | null>(null);
  const [confirmHandover, setConfirmHandover] = useState(false);
  const [reverseOpen, setReverseOpen] = useState(false);
  const [reverseReason, setReverseReason] = useState("");
  const [busy, setBusy] = useState(false);

  const reload = async () => {
    setLoading(true);
    try {
      const [nextRows, nextProducts] = await Promise.all([
        listCreditSalesRequests(),
        listProducts(),
      ]);
      setRows(nextRows);
      setProducts(nextProducts);
    } catch (e) {
      toast({ title: "Failed to load credit sales", description: (e as Error).message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void reload(); }, []);

  const stockById = useMemo(
    () => new Map(products.map((product) => [product.id, Number(product.stock_qty) || 0])),
    [products],
  );

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return rows
      .filter((row) => row.status === "Approved" || row.status === "Fulfilled")
      .filter((row) => !query || [
        pickupCode(row),
        row.payload.staffId,
        row.payload.fullName,
        ...(row.payload.items ?? []).map((item) => item.productName),
      ].some((value) => String(value ?? "").toLowerCase().includes(query)));
  }, [rows, search]);

  const reverseApproval = async () => {
    if (!selected || !reverseReason.trim()) return;
    setBusy(true);
    try {
      await reverseCreditSalesRequest(selected.id, reverseReason.trim());
      toast({ title: "Approval reversed", description: "Committed stock restored and the sales journal reversed." });
      setReverseOpen(false);
      setReverseReason("");
      setSelected(null);
      await reload();
    } catch (e) {
      toast({ title: "Reversal failed", description: (e as Error).message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const handOver = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      await fulfillCreditSalesRequest(selected, user?.username ?? "store staff");
      toast({ title: "Items handed over", description: `Pickup ${pickupCode(selected)} marked as collected.` });
      setConfirmHandover(false);
      setSelected(null);
      await reload();
    } catch (e) {
      toast({ title: "Handover failed", description: (e as Error).message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Credit Sales</h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Click a row to verify the pickup ID, items and stock before handing over.
          </p>
        </div>
        <Badge variant="secondary">{filtered.filter((row) => row.status === "Approved").length} awaiting pickup</Badge>
      </div>

      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          className="pl-9"
          placeholder="Search pickup ID, member or item..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="py-12 text-center text-muted-foreground">
              <Loader2 className="mx-auto h-5 w-5 animate-spin" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center">
              <ShoppingBag className="mx-auto mb-3 h-10 w-10 text-muted-foreground/30" />
              <p className="text-sm text-muted-foreground">No approved credit sales awaiting pickup.</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Pickup ID</TableHead>
                  <TableHead>Member ID</TableHead>
                  <TableHead>Member Name</TableHead>
                  <TableHead>Item</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((row) => (
                  <TableRow
                    key={row.id}
                    className="cursor-pointer hover:bg-muted/50"
                    onClick={() => setSelected(row)}
                  >
                    <TableCell className="font-mono text-xs font-semibold">{pickupCode(row)}</TableCell>
                    <TableCell className="font-mono text-xs">{row.payload.staffId ?? "—"}</TableCell>
                    <TableCell className="text-sm font-medium">{row.payload.fullName}</TableCell>
                    <TableCell className="max-w-[220px] truncate text-xs">{itemSummary(row)}</TableCell>
                    <TableCell className="text-xs">{new Date(row.createdAt).toLocaleDateString()}</TableCell>
                    <TableCell className="text-right font-mono text-xs">NGN {formatAmount(row.payload.requestedAmount)}</TableCell>
                    <TableCell>
                      <Badge variant={row.status === "Approved" ? "secondary" : "outline"}>
                        {row.status === "Approved" ? "Awaiting pickup" : "Fulfilled"}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!selected} onOpenChange={(open) => { if (!open) setSelected(null); }}>
        <DialogContent className="w-[calc(100vw-2rem)] max-w-lg max-h-[90vh] overflow-y-auto">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center justify-between gap-2">
                  <span className="font-mono">{pickupCode(selected)}</span>
                  <Badge variant={selected.status === "Approved" ? "secondary" : "outline"}>
                    {selected.status === "Approved" ? "Awaiting pickup" : "Fulfilled"}
                  </Badge>
                </DialogTitle>
                <DialogDescription>
                  {selected.payload.fullName} · {selected.payload.staffId}
                </DialogDescription>
              </DialogHeader>

              <div className="overflow-hidden rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-xs">Item</TableHead>
                      <TableHead className="text-xs text-center">Qty</TableHead>
                      <TableHead className="text-xs text-right">Amount</TableHead>
                      <TableHead className="text-xs text-right">Stock</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(selected.payload.items ?? []).map((item, index) => (
                      <TableRow key={index}>
                        <TableCell className="text-xs">{item.productName}</TableCell>
                        <TableCell className="text-center text-xs">{item.quantity}</TableCell>
                        <TableCell className="text-right font-mono text-xs">NGN {formatAmount(item.totalAmount)}</TableCell>
                        <TableCell className="text-right text-xs font-semibold">
                          {item.productId ? stockById.get(item.productId) ?? "—" : "N/A"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                <span className="text-muted-foreground">Amount</span>
                <span className="text-right font-mono font-semibold">NGN {formatAmount(selected.payload.requestedAmount)}</span>
                <span className="text-muted-foreground">Recovery</span>
                <span className="text-right">{selected.payload.repaymentPeriod} months</span>
                <span className="text-muted-foreground">Recovery starts</span>
                <span className="text-right">{(selected.payload.remarks ?? "").replace("Recovery starts ", "") || "Next month"}</span>
              </div>

              <Separator />

              {selected.status === "Approved" && (
                <div className="space-y-3">
                  <Button className="w-full gap-1.5" onClick={() => setConfirmHandover(true)}>
                    <PackageCheck className="h-4 w-4" /> Hand over items
                  </Button>
                  <div className="rounded-md border border-dashed p-3">
                    <p className="text-xs font-medium text-muted-foreground">Cannot hand over?</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      Reverse the approval to restore committed stock and negate the sales journal. Another staff member can then review the request.
                    </p>
                    <Button variant="outline" size="sm" className="mt-2 text-destructive" onClick={() => setReverseOpen(true)}>
                      Reverse approval
                    </Button>
                  </div>
                </div>
              )}

              {selected.status === "Fulfilled" && (
                <div className="flex items-center gap-2 rounded-md border bg-muted/30 p-3 text-xs text-muted-foreground">
                  <CheckCircle2 className="h-4 w-4" /> Items handed over and committed stock released.
                </div>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={reverseOpen} onOpenChange={setReverseOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reverse this credit sale approval?</AlertDialogTitle>
            <AlertDialogDescription>
              This restores the committed stock, cancels the request and reverses the sales journal.
              Use it only when the items cannot be handed over.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Textarea
            placeholder="Reason (required)"
            value={reverseReason}
            onChange={(e) => setReverseReason(e.target.value)}
          />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy || !reverseReason.trim()}
              onClick={(e) => { e.preventDefault(); void reverseApproval(); }}
            >
              {busy ? "Reversing..." : "Reverse approval"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmHandover} onOpenChange={setConfirmHandover}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hand over these items?</AlertDialogTitle>
            <AlertDialogDescription>
              Pickup ID <span className="font-mono font-semibold">{selected ? pickupCode(selected) : ""}</span>.
              This releases the committed stock and marks the purchase as picked up. It cannot be undone from this page.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); void handOver(); }} disabled={busy}>
              {busy ? "Handing over..." : "Confirm handover"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
