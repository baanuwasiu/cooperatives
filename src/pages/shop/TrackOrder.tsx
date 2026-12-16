import { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  Clock,
  CreditCard,
  Loader2,
  Mail,
  Package,
  Phone,
  Search,
  ShieldCheck,
  XCircle,
} from "lucide-react";

import { Card, CardContent } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Badge } from "@/shared/ui/badge";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/shared/ui/dialog";
import { Label } from "@/shared/ui/label";
import { formatAmount } from "@/shared/utils/formatAmount";
import {
  findDirectPurchaseByApprovalNumber,
  submitDirectPurchasePaymentDetails,
  type DirectPurchaseRow,
} from "@/shared/services/requests";
import { supabase } from "@/shared/integrations/supabase/client";
import { getAppSettings } from "@/shared/services/appSettings";

type ViewStatus = "AwaitingPayment" | "Paid" | "Fulfilled" | "Rejected";

function viewStatus(row: DirectPurchaseRow): ViewStatus {
  if (row.status === "Rejected" || row.status === "Cancelled") return "Rejected";
  if (row.status === "Fulfilled") return "Fulfilled";
  if (row.payload.paymentConfirmed) return "Paid";
  return "AwaitingPayment";
}

const statusConfig: Record<ViewStatus, { label: string; icon: any; color: string }> = {
  AwaitingPayment: { label: "Awaiting Payment", icon: Clock, color: "bg-amber-100 text-amber-800" },
  Paid: { label: "Payment Confirmed — Ready for Pickup", icon: CheckCircle2, color: "bg-green-100 text-green-800" },
  Fulfilled: { label: "Picked Up", icon: Package, color: "bg-green-100 text-green-800" },
  Rejected: { label: "Reversed", icon: XCircle, color: "bg-red-100 text-red-800" },
};

const COOP_BANK = {
  bankName: "First Bank of Nigeria",
  accountName: "Cooperative Limited",
  accountNumber: "2012345678",
};

const orderCode = (row: DirectPurchaseRow) =>
  row.reference || row.payload.approvalNumber || row.id;

export default function TrackOrder() {
  const [trackingCode, setTrackingCode] = useState("");
  const [order, setOrder] = useState<DirectPurchaseRow | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [itemsOpen, setItemsOpen] = useState(false);
  const [bankOpen, setBankOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [paymentReference, setPaymentReference] = useState("");
  const [payerBank, setPayerBank] = useState("");
  const [payerName, setPayerName] = useState("");
  const [paymentDate, setPaymentDate] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [salesPhone, setSalesPhone] = useState("");
  const [salesEmail, setSalesEmail] = useState("");

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    getAppSettings()
      .then((settings) => {
        setSalesPhone(settings.sales_phone ?? "");
        setSalesEmail(settings.sales_email ?? "");
      })
      .catch(() => {});
  }, []);

  const handleTrack = async () => {
    const code = trackingCode.trim();
    if (!code) {
      setError("Please enter your tracking code.");
      return;
    }
    setLoading(true);
    setError("");
    setNotice("");
    try {
      let row = await findDirectPurchaseByApprovalNumber(code);
      if (!row && /^[0-9a-f-]{20,}$/i.test(code)) {
        const { data } = await supabase
          .from("requests")
          .select("*")
          .eq("kind", "DirectPurchase")
          .eq("id", code)
          .maybeSingle();
        if (data) {
          row = {
            id: data.id,
            status: data.status as any,
            amount: data.amount,
            createdAt: data.created_at,
            reviewedAt: data.reviewed_at,
            reviewerNotes: data.reviewer_notes,
            reference: data.reference ?? "",
            payload: (data.payload ?? {}) as any,
          };
        }
      }
      if (row) {
        setOrder(row);
      } else {
        setOrder(null);
        setError("No order found with that tracking code.");
      }
    } catch (e: any) {
      setError(e.message ?? "Lookup failed.");
      setOrder(null);
    } finally {
      setLoading(false);
    }
  };

  const status = order ? viewStatus(order) : null;
  const statusInfo = status ? statusConfig[status] : null;
  const dueAt = order?.payload.paymentDueAt ? new Date(order.payload.paymentDueAt).getTime() : null;
  const remaining = dueAt ? Math.max(0, dueAt - now) : null;
  const countdown = remaining == null
    ? null
    : `${String(Math.floor(remaining / 3_600_000)).padStart(2, "0")}:${String(Math.floor((remaining % 3_600_000) / 60_000)).padStart(2, "0")}:${String(Math.floor((remaining % 60_000) / 1000)).padStart(2, "0")}`;
  const canPay = order && status === "AwaitingPayment" && (!remaining || remaining > 0);
  const detailsSubmitted = !!order?.payload.paymentDetailsSubmittedAt;

  const submitPaymentDetails = async () => {
    if (!order) return;
    if (!paymentReference.trim() || !payerBank.trim() || !payerName.trim() || !paymentDate) {
      setError("Enter the payment reference, payment date, payer bank and payer name.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const updated = await submitDirectPurchasePaymentDetails(orderCode(order), {
        paymentReference: paymentReference.trim(),
        payerBank: payerBank.trim(),
        payerName: payerName.trim(),
        paymentDate,
      });
      setOrder(updated);
      setDetailsOpen(false);
      setNotice("Payment details submitted. Staff will verify them and mark your order ready for pickup.");
    } catch (e: any) {
      setError(e.message ?? "Could not submit payment details.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="rounded-2xl bg-gradient-to-br from-primary/10 via-background to-amber-50 p-6 text-center shadow-sm ring-1 ring-border/60">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
          <ClipboardList className="h-6 w-6 text-primary" />
        </div>
        <h1 className="text-2xl font-bold">Track your order</h1>
        <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
          Enter your tracking code to see payment status, the reservation countdown and pickup readiness.
        </p>
        <div className="mx-auto mt-5 flex max-w-md gap-2">
          <Input
            className="h-11 bg-background"
            placeholder="e.g. DP-2026-000001"
            value={trackingCode}
            onChange={(e) => setTrackingCode(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && void handleTrack()}
          />
          <Button className="h-11" onClick={() => void handleTrack()} disabled={loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            Track
          </Button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          <XCircle className="h-4 w-4 shrink-0" /> {error}
        </div>
      )}
      {notice && (
        <div className="flex items-center gap-2 rounded-lg border border-green-300 bg-green-50 p-3 text-sm text-green-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> {notice}
        </div>
      )}

      {order && statusInfo && (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b bg-muted/30 p-4">
            <div>
              <p className="text-[10px] uppercase tracking-widest text-muted-foreground">Tracking code</p>
              <p className="font-mono text-xl font-bold">{orderCode(order)}</p>
              <p className="mt-1 text-xs text-muted-foreground">Placed {new Date(order.createdAt).toLocaleString()}</p>
            </div>
            <Badge className={statusInfo.color}>
              <statusInfo.icon className="mr-1 h-3 w-3" /> {statusInfo.label}
            </Badge>
          </div>

          <CardContent className="space-y-5 p-5">
            {status === "AwaitingPayment" && countdown && (
              <div className={`rounded-xl p-4 ${remaining && remaining > 0 ? "bg-amber-50 text-amber-900" : "bg-destructive/10 text-destructive"}`}>
                <p className="text-xs font-medium uppercase tracking-wide">Payment window</p>
                <p className="mt-1 font-mono text-3xl font-bold">{remaining && remaining > 0 ? countdown : "Expired"}</p>
                <p className="mt-1 text-xs">
                  Complete payment before {new Date(order.payload.paymentDueAt!).toLocaleString()} to keep your items reserved.
                </p>
              </div>
            )}

            <div className="grid gap-2 sm:grid-cols-3">
              <Button variant="outline" onClick={() => setItemsOpen(true)}><Package className="mr-2 h-4 w-4" /> View items</Button>
              <Button variant="outline" onClick={() => setBankOpen(true)}><CreditCard className="mr-2 h-4 w-4" /> Payment details</Button>
              <Button
                variant={detailsSubmitted ? "secondary" : "default"}
                disabled={!canPay}
                onClick={() => setDetailsOpen(true)}
              >
                <ShieldCheck className="mr-2 h-4 w-4" /> {detailsSubmitted ? "Payment details sent" : "Submit payment details"}
              </Button>
            </div>

            {status === "Fulfilled" && (
              <div className="rounded-xl border border-green-300 bg-green-50 p-4">
                <p className="flex items-center gap-2 font-semibold text-green-900"><CheckCircle2 className="h-4 w-4" /> Order completed</p>
                <p className="mt-1 text-sm text-green-800">Your items have been picked up. Thank you for shopping with Cooperative Limited.</p>
              </div>
            )}
            {status === "Rejected" && (
              <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
                <p className="flex items-center gap-2 font-semibold"><AlertCircle className="h-4 w-4" /> Order closed</p>
                <p className="mt-1">{order.payload.remarks || order.reviewerNotes || "This order was reversed. Contact the cooperative if you need help."}</p>
              </div>
            )}

            <div className="rounded-xl border bg-muted/30 p-4">
              <p className="text-sm font-semibold">Need help with this order?</p>
              <p className="mt-1 text-xs text-muted-foreground">Contact the Sales team.</p>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                {salesPhone && <a href={`tel:${salesPhone}`} className="flex items-center gap-1.5 text-primary hover:underline"><Phone className="h-3.5 w-3.5" /> {salesPhone}</a>}
                {salesEmail && <a href={`mailto:${salesEmail}`} className="flex items-center gap-1.5 text-primary hover:underline"><Mail className="h-3.5 w-3.5" /> {salesEmail}</a>}
                {!salesPhone && !salesEmail && <span className="text-xs text-muted-foreground">Sales contact details are not configured yet.</span>}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {!order && !loading && (
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            { icon: CreditCard, title: "Pay securely", text: "Use the cooperative account and your tracking code." },
            { icon: ShieldCheck, title: "Send payment details", text: "Provide your reference, bank and payer name." },
            { icon: Package, title: "Pick up", text: "Bring your code once payment is confirmed." },
          ].map((step) => (
            <div key={step.title} className="rounded-xl border bg-background p-4 text-center">
              <step.icon className="mx-auto mb-2 h-5 w-5 text-primary" />
              <p className="text-sm font-semibold">{step.title}</p>
              <p className="mt-1 text-xs text-muted-foreground">{step.text}</p>
            </div>
          ))}
        </div>
      )}

      <Dialog open={itemsOpen} onOpenChange={setItemsOpen}>
        <DialogContent className="w-[calc(100vw-2rem)] max-w-md">
          <DialogHeader><DialogTitle>Order items</DialogTitle><DialogDescription>{order ? orderCode(order) : ""}</DialogDescription></DialogHeader>
          <div className="divide-y rounded-lg border">
            {(order?.payload.items ?? []).map((item, index) => (
              <div key={index} className="flex justify-between gap-3 px-3 py-2 text-sm">
                <span>{item.quantity} × {item.productName}</span>
                <span className="font-mono">₦{formatAmount(item.totalAmount)}</span>
              </div>
            ))}
          </div>
          <div className="flex justify-between border-t pt-2 font-semibold">
            <span>Total</span><span className="font-mono">₦{formatAmount(order?.payload.totalAmount ?? 0)}</span>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={bankOpen} onOpenChange={setBankOpen}>
        <DialogContent className="w-[calc(100vw-2rem)] max-w-md">
          <DialogHeader><DialogTitle>Payment details</DialogTitle><DialogDescription>Use your tracking code as the payment reference.</DialogDescription></DialogHeader>
          <div className="space-y-2 rounded-lg border bg-muted/30 p-4 text-sm">
            <p><span className="text-muted-foreground">Bank:</span> {COOP_BANK.bankName}</p>
            <p><span className="text-muted-foreground">Account name:</span> {COOP_BANK.accountName}</p>
            <p><span className="text-muted-foreground">Account number:</span> <strong className="font-mono">{COOP_BANK.accountNumber}</strong></p>
            <p><span className="text-muted-foreground">Amount:</span> <strong className="font-mono">₦{formatAmount(order?.payload.totalAmount ?? 0)}</strong></p>
            <p><span className="text-muted-foreground">Reference:</span> <strong className="font-mono">{order ? orderCode(order) : ""}</strong></p>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={detailsOpen} onOpenChange={setDetailsOpen}>
        <DialogContent className="w-[calc(100vw-2rem)] max-w-md">
          <DialogHeader>
            <DialogTitle>Submit payment details</DialogTitle>
            <DialogDescription>Enter the details from your transfer. Staff will verify them before marking your order ready.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1"><Label>Payment reference</Label><Input value={paymentReference} onChange={(e) => setPaymentReference(e.target.value)} placeholder="Transaction reference" /></div>
            <div className="space-y-1"><Label>Payer bank</Label><Input value={payerBank} onChange={(e) => setPayerBank(e.target.value)} placeholder="Bank you paid from" /></div>
            <div className="space-y-1"><Label>Payment date</Label><Input type="date" value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} /></div>
            <div className="space-y-1"><Label>Payer name</Label><Input value={payerName} onChange={(e) => setPayerName(e.target.value)} placeholder="Name on the paying account" /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDetailsOpen(false)} disabled={saving}>Cancel</Button>
            <Button onClick={() => void submitPaymentDetails()} disabled={saving}>{saving ? "Submitting..." : "Submit details"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
