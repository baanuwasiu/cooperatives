import { useCallback, useEffect, useState } from "react";
import {
  Building2, CalendarDays, FileText, Plus, RefreshCw, Send,
} from "lucide-react";
import { toast } from "@/shared/hooks/use-toast";
import { useAccounts } from "@/portals/staff/context/AccountsContext";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Textarea } from "@/shared/ui/textarea";
import {
  Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle,
} from "@/shared/ui/sheet";
import { formatAmount } from "@/shared/utils/formatAmount";
import {
  getSoftwareBillingSummary,
  recordSoftwareLicenseCharge,
  type SoftwareBillingSummary,
} from "@/shared/services/softwareBilling";
import SoftwareBillingSummaryPanel from "@/portals/staff/components/software/SoftwareBillingSummary";
import NewPaymentRequest from "@/portals/staff/pages/payments/NewPaymentRequest";

function today() {
  return new Date().toISOString().slice(0, 10);
}

function dateOrDash(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString();
}

export default function SoftwareLicensing() {
  const { refresh: refreshAccounts } = useAccounts();
  const [summary, setSummary] = useState<SoftwareBillingSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [chargeOpen, setChargeOpen] = useState(false);
  const [chargeBusy, setChargeBusy] = useState(false);
  const [chargeForm, setChargeForm] = useState({
    invoiceNo: "",
    invoiceDate: today(),
    periodStart: today(),
    periodEnd: today(),
    amount: "",
    description: "",
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const next = await getSoftwareBillingSummary();
      setSummary(next);
      // The licensing journal changes the payable and expense accounts. Reports
      // and the Payments form read those balances from AccountsContext, so refresh
      // it before the user navigates elsewhere.
      await refreshAccounts();
    } catch (e: any) {
      toast({
        title: "Failed to load Software Licensing",
        description: e?.message ?? String(e),
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }, [refreshAccounts]);

  useEffect(() => { void load(); }, [load]);

  const config = summary?.config;
  const outstanding = Number(summary?.balances.payable ?? 0);
  const annualMode = config?.billing_mode === "annual";
  const usageMode = config?.billing_mode === "usage";

  const openCharge = () => {
    setChargeForm({
      invoiceNo: "",
      invoiceDate: today(),
      periodStart: config?.license_start_date?.slice(0, 10) || today(),
      periodEnd: config?.license_end_date?.slice(0, 10) || today(),
      amount: config?.annual_fee && Number(config.annual_fee) > 0 ? config.annual_fee : "",
      description: "",
    });
    setChargeOpen(true);
  };

  const submitCharge = async () => {
    if (!chargeForm.invoiceNo.trim() || !chargeForm.invoiceDate || !chargeForm.periodStart || !chargeForm.periodEnd) {
      toast({ title: "Complete the invoice details", variant: "destructive" });
      return;
    }
    if (!Number(chargeForm.amount)) {
      toast({ title: "Enter a licence amount", variant: "destructive" });
      return;
    }
    setChargeBusy(true);
    try {
      await recordSoftwareLicenseCharge({
        invoice_no: chargeForm.invoiceNo.trim(),
        invoice_date: chargeForm.invoiceDate,
        period_start: chargeForm.periodStart,
        period_end: chargeForm.periodEnd,
        amount: Number(chargeForm.amount),
        description: chargeForm.description.trim(),
      });
      toast({ title: "Licence charge recorded" });
      setChargeOpen(false);
      await load();
    } catch (e: any) {
      toast({
        title: "Could not record licence charge",
        description: e?.message ?? String(e),
        variant: "destructive",
      });
    } finally {
      setChargeBusy(false);
    }
  };

  if (loading && !summary) {
    return <div className="text-sm text-muted-foreground">Loading Software Licensing…</div>;
  }
  if (!summary || !config) {
    return <div className="text-sm text-muted-foreground">Software licensing information is unavailable.</div>;
  }

  const defaultBank = config.bank_accounts?.[0] ?? null;
  const usageLabel = `${(Number(config.usage_rate) * 100).toFixed(2)}%`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Software Licensing</h1>
          <p className="text-sm text-muted-foreground">
            Licence, renewal costs and software licensing settlements.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {annualMode && (
            <Button variant="outline" onClick={openCharge}>
              <Plus className="mr-1 h-4 w-4" /> Record Licence Charge
            </Button>
          )}
          <Button
            onClick={() => setPaymentOpen(true)}
            disabled={outstanding <= 0}
            className="gap-1.5"
          >
            <Send className="h-4 w-4" /> Raise Payment
          </Button>
        </div>
      </div>

      <div
        className={`flex items-start gap-3 rounded-lg border px-4 py-3 text-sm ${
          annualMode
            ? "border-emerald-200 bg-emerald-50 text-emerald-900"
            : "border-sky-200 bg-sky-50 text-sky-900"
        }`}
      >
        <Badge variant="outline" className="mt-0.5 shrink-0 border-current bg-transparent">
          {annualMode ? "Annual only" : "Usage-based"}
        </Badge>
        <p>
          {annualMode
            ? "Recurring licence."
            : `The organisation does not own the application. Software charges accrue automatically at ${usageLabel} of approved loan, credit sale and direct purchase amounts, and are settled through the Payments module.`}
        </p>
      </div>

      <SoftwareBillingSummaryPanel
        summary={summary}
        showUsageCharges={usageMode}
        showAnnualCharges={annualMode}
      />

      <div className="grid gap-5 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileText className="h-4 w-4" /> Licence details
            </CardTitle>
            <CardDescription>
              Details supplied by the application developer.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="grid gap-2 sm:grid-cols-2">
              <div>
                <p className="text-xs text-muted-foreground">Licence reference</p>
                <p className="font-medium">{config.license_reference || "Not configured"}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Billing model</p>
                <p className="font-medium">{annualMode ? "Annual recurring" : "Usage-based"}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Licence period</p>
                <p className="font-medium">
                  {dateOrDash(config.license_start_date)} – {dateOrDash(config.license_end_date)}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Annual fee</p>
                <p className="font-medium">NGN {formatAmount(config.annual_fee)}</p>
              </div>
            </div>
            {config.license_notes && (
              <p className="rounded-md border bg-muted/30 p-3 text-xs leading-relaxed text-muted-foreground">
                {config.license_notes}
              </p>
            )}
            {usageMode && (
              <p className="text-xs text-muted-foreground">
                Usage rate: <span className="font-medium text-foreground">{usageLabel}</span>
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Building2 className="h-4 w-4" /> Developer / vendor
            </CardTitle>
            <CardDescription>Payee details used for Software payments.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="grid gap-2 sm:grid-cols-2">
              <div>
                <p className="text-xs text-muted-foreground">Developer / vendor</p>
                <p className="font-medium">{config.licensor_name || "Not configured"}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Contact</p>
                <p className="font-medium">{config.licensor_contact_name || "Not configured"}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Email</p>
                <p className="font-medium">{config.licensor_email || "Not configured"}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Phone</p>
                <p className="font-medium">{config.licensor_phone || "Not configured"}</p>
              </div>
            </div>
            {config.licensor_address && (
              <p className="text-xs text-muted-foreground">{config.licensor_address}</p>
            )}
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">Bank accounts</p>
              {config.bank_accounts.length === 0 ? (
                <p className="text-sm text-muted-foreground">No bank account configured.</p>
              ) : config.bank_accounts.map((account, index) => (
                <div key={`${account.account_number}-${index}`} className="rounded-md border p-3 text-xs">
                  <p className="font-medium">{account.bank_name}</p>
                  <p>{account.account_name}</p>
                  <p className="font-mono">{account.account_number}</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      <Sheet open={paymentOpen} onOpenChange={setPaymentOpen}>
        <SheetContent
          side="right"
          className="w-full overflow-y-auto sm:max-w-2xl"
          onInteractOutside={(event) => event.preventDefault()}
          onEscapeKeyDown={(event) => event.preventDefault()}
        >
          <SheetHeader>
            <SheetTitle>Raise Software Payment</SheetTitle>
            <SheetDescription>
              Raise a payment request against the outstanding Software Licensing Payable balance.
              Settlement is completed through the Payments module.
            </SheetDescription>
          </SheetHeader>
          <div className="mt-4">
            <NewPaymentRequest
              initial={{
                type: "software",
                amount: outstanding,
                description: "Settlement of software licensing charges",
                vendorName: config.licensor_name || undefined,
                bankName: defaultBank?.bank_name,
                accountName: defaultBank?.account_name,
                accountNumber: defaultBank?.account_number,
              }}
              onSuccess={() => {
                setPaymentOpen(false);
                void load();
              }}
            />
          </div>
        </SheetContent>
      </Sheet>

      <Sheet open={chargeOpen} onOpenChange={setChargeOpen}>
        <SheetContent
          side="right"
          className="w-full overflow-y-auto sm:max-w-md"
          onInteractOutside={(event) => event.preventDefault()}
          onEscapeKeyDown={(event) => event.preventDefault()}
        >
          <SheetHeader>
            <SheetTitle>Record Annual Licence Charge</SheetTitle>
            <SheetDescription>
              Enter the developer’s annual invoice in advance. This debits Software Licensing
              Expense and credits Software Licensing Payable.
            </SheetDescription>
          </SheetHeader>
          <div className="mt-5 space-y-4">
            <div className="space-y-1.5">
              <Label>Invoice number</Label>
              <Input
                value={chargeForm.invoiceNo}
                onChange={(e) => setChargeForm((form) => ({ ...form, invoiceNo: e.target.value }))}
                placeholder="e.g. INV-2026-001"
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>Invoice date</Label>
                <Input
                  type="date"
                  value={chargeForm.invoiceDate}
                  onChange={(e) => setChargeForm((form) => ({ ...form, invoiceDate: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Period start</Label>
                <Input
                  type="date"
                  value={chargeForm.periodStart}
                  onChange={(e) => setChargeForm((form) => ({ ...form, periodStart: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Period end</Label>
                <Input
                  type="date"
                  value={chargeForm.periodEnd}
                  onChange={(e) => setChargeForm((form) => ({ ...form, periodEnd: e.target.value }))}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Amount (NGN)</Label>
              <Input
                type="number"
                min="0.01"
                step="0.01"
                value={chargeForm.amount}
                onChange={(e) => setChargeForm((form) => ({ ...form, amount: e.target.value }))}
                placeholder="0.00"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Description (optional)</Label>
              <Textarea
                value={chargeForm.description}
                onChange={(e) => setChargeForm((form) => ({ ...form, description: e.target.value }))}
                placeholder="Annual software licence and third-party renewals"
                rows={3}
              />
            </div>
          </div>
          <SheetFooter className="mt-6 gap-2 pt-2">
            <Button variant="outline" onClick={() => setChargeOpen(false)} disabled={chargeBusy}>
              Cancel
            </Button>
            <Button onClick={submitCharge} disabled={chargeBusy} className="gap-1.5">
              {chargeBusy ? <RefreshCw className="h-4 w-4 animate-spin" /> : <CalendarDays className="h-4 w-4" />}
              {chargeBusy ? "Recording…" : "Record Charge"}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
}
