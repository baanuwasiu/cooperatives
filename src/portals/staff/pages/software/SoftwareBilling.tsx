import { useCallback, useEffect, useState } from "react";
import {
  Save, Settings2, Plus, Trash2, Loader2,
} from "lucide-react";
import { toast } from "@/shared/hooks/use-toast";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import {
  Card, CardContent, CardDescription, CardHeader, CardTitle,
} from "@/shared/ui/card";
import { Checkbox } from "@/shared/ui/checkbox";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import {
  Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle,
} from "@/shared/ui/sheet";
import { Textarea } from "@/shared/ui/textarea";
import {
  getSoftwareBillingSummary,
  updateSoftwareBillingConfig,
  type SoftwareBankAccount,
  type SoftwareBillingSummary,
} from "@/shared/services/softwareBilling";
import SoftwareBillingSummaryPanel from "@/portals/staff/components/software/SoftwareBillingSummary";

type ConfigForm = {
  billingMode: "annual" | "usage";
  usageRatePercent: string;
  chargeLoans: boolean;
  chargeCreditSales: boolean;
  chargeDirectPurchases: boolean;
  licenseReference: string;
  licenseStartDate: string;
  licenseEndDate: string;
  annualFee: string;
  licenseNotes: string;
  licensorName: string;
  licensorContactName: string;
  licensorEmail: string;
  licensorPhone: string;
  licensorAddress: string;
  bankAccounts: SoftwareBankAccount[];
};

function blankBank(): SoftwareBankAccount {
  return { bank_name: "", account_name: "", account_number: "" };
}

function formFromSummary(summary: SoftwareBillingSummary): ConfigForm {
  const config = summary.config;
  return {
    billingMode: config.billing_mode,
    usageRatePercent: String(Number(config.usage_rate) * 100),
    chargeLoans: config.charge_loans,
    chargeCreditSales: config.charge_credit_sales,
    chargeDirectPurchases: config.charge_direct_purchases,
    licenseReference: config.license_reference,
    licenseStartDate: config.license_start_date?.slice(0, 10) || "",
    licenseEndDate: config.license_end_date?.slice(0, 10) || "",
    annualFee: config.annual_fee,
    licenseNotes: config.license_notes,
    licensorName: config.licensor_name,
    licensorContactName: config.licensor_contact_name,
    licensorEmail: config.licensor_email,
    licensorPhone: config.licensor_phone,
    licensorAddress: config.licensor_address,
    bankAccounts: config.bank_accounts.length
      ? config.bank_accounts.map((account) => ({ ...account }))
      : [blankBank()],
  };
}

export default function SoftwareBilling() {
  const [summary, setSummary] = useState<SoftwareBillingSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<ConfigForm | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setSummary(await getSoftwareBillingSummary());
    } catch (e: any) {
      toast({
        title: "Failed to load Software Billing",
        description: e?.message ?? String(e),
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const openEditor = () => {
    if (!summary) return;
    setForm(formFromSummary(summary));
    setOpen(true);
  };

  const updateBank = (index: number, key: keyof SoftwareBankAccount, value: string) => {
    setForm((current) => {
      if (!current) return current;
      const bankAccounts = current.bankAccounts.map((account, i) =>
        i === index ? { ...account, [key]: value } : account,
      );
      return { ...current, bankAccounts };
    });
  };

  const save = async () => {
    if (!form) return;
    if (form.billingMode === "usage" && Number(form.usageRatePercent) <= 0) {
      toast({ title: "Set a usage rate greater than zero", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      await updateSoftwareBillingConfig({
        billing_mode: form.billingMode,
        usage_rate: String(Number(form.usageRatePercent) / 100),
        charge_loans: form.chargeLoans,
        charge_credit_sales: form.chargeCreditSales,
        charge_direct_purchases: form.chargeDirectPurchases,
        license_reference: form.licenseReference.trim(),
        license_start_date: form.licenseStartDate || null,
        license_end_date: form.licenseEndDate || null,
        annual_fee: form.annualFee || "0.00",
        license_notes: form.licenseNotes.trim(),
        licensor_name: form.licensorName.trim(),
        licensor_contact_name: form.licensorContactName.trim(),
        licensor_email: form.licensorEmail.trim(),
        licensor_phone: form.licensorPhone.trim(),
        licensor_address: form.licensorAddress.trim(),
        bank_accounts: form.bankAccounts.filter((account) =>
          account.bank_name.trim() || account.account_name.trim() || account.account_number.trim(),
        ),
      });
      toast({ title: "Billing configuration saved" });
      setOpen(false);
      await load();
    } catch (e: any) {
      toast({
        title: "Could not save billing configuration",
        description: e?.message ?? String(e),
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading && !summary) {
    return <div className="text-sm text-muted-foreground">Loading Software Billing…</div>;
  }
  if (!summary) {
    return <div className="text-sm text-muted-foreground">Software billing information is unavailable.</div>;
  }

  const usageMode = summary.config.billing_mode === "usage";
  const configured = !!summary.config.licensor_name || !!summary.config.license_reference;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-foreground">
            Software Billing <Badge variant="outline">Super Admin</Badge>
          </h1>
          <p className="text-sm text-muted-foreground">
            Developer console for monitoring licence accumulation and settlements.
          </p>
        </div>
        <Button variant="outline" onClick={openEditor} className="gap-1.5">
          <Settings2 className="h-4 w-4" /> Billing Configuration
        </Button>
      </div>

      <div className="rounded-lg border bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
        {usageMode
          ? "Usage-based licence: charges accrue automatically from approved loans, credit sales and direct purchases."
          : "Recurring licence."}
      </div>

      <SoftwareBillingSummaryPanel
        summary={summary}
        showUsageCharges={usageMode}
        showAnnualCharges={!usageMode}
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Configuration summary</CardTitle>
          <CardDescription>
            {configured
              ? "The licence, vendor and bank details below are read by the administrator portal."
              : "Add the licence reference, developer/vendor identity and bank accounts to complete the setup."}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <p className="text-xs text-muted-foreground">Billing model</p>
            <p className="font-medium">{usageMode ? "Usage-based" : "Annual recurring"}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Usage rate</p>
            <p className="font-medium">{(Number(summary.config.usage_rate) * 100).toFixed(2)}%</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Expense account</p>
            <p className="font-medium">
              {summary.config.expense_account
                ? `${summary.config.expense_account.code} — ${summary.config.expense_account.name}`
                : "Not configured"}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Liability account</p>
            <p className="font-medium">
              {summary.config.payable_account
                ? `${summary.config.payable_account.code} — ${summary.config.payable_account.name}`
                : "Not configured"}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Chargeable approvals</p>
            <p className="font-medium">
              {[
                summary.config.charge_loans && "Loans",
                summary.config.charge_credit_sales && "Credit sales",
                summary.config.charge_direct_purchases && "Direct purchases",
              ].filter(Boolean).join(", ") || "None selected"}
            </p>
          </div>
        </CardContent>
      </Card>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="right"
          className="w-full overflow-y-auto sm:max-w-2xl"
          onInteractOutside={(event) => event.preventDefault()}
          onEscapeKeyDown={(event) => event.preventDefault()}
        >
          <SheetHeader>
            <SheetTitle>Billing Configuration</SheetTitle>
            <SheetDescription>
              Configure the licence model, the developer/vendor details and bank accounts.
            </SheetDescription>
          </SheetHeader>
          {form && (
            <div className="mt-5 space-y-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Billing model</Label>
                  <Select
                    value={form.billingMode}
                    onValueChange={(value) => setForm({ ...form, billingMode: value as ConfigForm["billingMode"] })}
                  >
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="annual">Annual recurring licence</SelectItem>
                      <SelectItem value="usage">Usage-based licence</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Usage rate (%)</Label>
                  <Input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={form.usageRatePercent}
                    onChange={(e) => setForm({ ...form, usageRatePercent: e.target.value })}
                  />
                </div>
              </div>

              <div className="space-y-2 rounded-md border p-3">
                <p className="text-sm font-medium">Charge these approvals</p>
                <div className="grid gap-2 sm:grid-cols-3">
                  <label className="flex items-center gap-2 text-sm">
                    <Checkbox checked={form.chargeLoans} onCheckedChange={(checked) => setForm({ ...form, chargeLoans: !!checked })} />
                    Loans
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <Checkbox checked={form.chargeCreditSales} onCheckedChange={(checked) => setForm({ ...form, chargeCreditSales: !!checked })} />
                    Credit sales
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <Checkbox checked={form.chargeDirectPurchases} onCheckedChange={(checked) => setForm({ ...form, chargeDirectPurchases: !!checked })} />
                    Direct purchases
                  </label>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Loan fees use the total repayable after part-payments (principal + profit).
                </p>
              </div>

              <div className="space-y-3">
                <p className="text-sm font-semibold">Licence</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Licence reference</Label>
                    <Input value={form.licenseReference} onChange={(e) => setForm({ ...form, licenseReference: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Annual fee (NGN)</Label>
                    <Input type="number" min="0" step="0.01" value={form.annualFee} onChange={(e) => setForm({ ...form, annualFee: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Licence start</Label>
                    <Input type="date" value={form.licenseStartDate} onChange={(e) => setForm({ ...form, licenseStartDate: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Licence end</Label>
                    <Input type="date" value={form.licenseEndDate} onChange={(e) => setForm({ ...form, licenseEndDate: e.target.value })} />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label>Licence notes</Label>
                  <Textarea value={form.licenseNotes} onChange={(e) => setForm({ ...form, licenseNotes: e.target.value })} rows={3} />
                </div>
              </div>

              <div className="space-y-3">
                <p className="text-sm font-semibold">Developer / vendor</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Vendor name</Label>
                    <Input value={form.licensorName} onChange={(e) => setForm({ ...form, licensorName: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Contact person</Label>
                    <Input value={form.licensorContactName} onChange={(e) => setForm({ ...form, licensorContactName: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Email</Label>
                    <Input type="email" value={form.licensorEmail} onChange={(e) => setForm({ ...form, licensorEmail: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Phone</Label>
                    <Input value={form.licensorPhone} onChange={(e) => setForm({ ...form, licensorPhone: e.target.value })} />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label>Address</Label>
                  <Textarea value={form.licensorAddress} onChange={(e) => setForm({ ...form, licensorAddress: e.target.value })} rows={2} />
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold">Bank accounts</p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setForm({ ...form, bankAccounts: [...form.bankAccounts, blankBank()] })}
                  >
                    <Plus className="mr-1 h-4 w-4" /> Add account
                  </Button>
                </div>
                {form.bankAccounts.map((account, index) => (
                  <div key={index} className="space-y-2 rounded-md border p-3">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-medium text-muted-foreground">Bank account {index + 1}</p>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => setForm({ ...form, bankAccounts: form.bankAccounts.filter((_, i) => i !== index) })}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-3">
                      <Input
                        placeholder="Bank name"
                        value={account.bank_name}
                        onChange={(e) => updateBank(index, "bank_name", e.target.value)}
                      />
                      <Input
                        placeholder="Account name"
                        value={account.account_name}
                        onChange={(e) => updateBank(index, "account_name", e.target.value)}
                      />
                      <Input
                        placeholder="Account number"
                        value={account.account_number}
                        onChange={(e) => updateBank(index, "account_number", e.target.value)}
                      />
                    </div>
                  </div>
                ))}
                {form.bankAccounts.length === 0 && (
                  <p className="text-xs text-muted-foreground">No bank accounts configured.</p>
                )}
              </div>
            </div>
          )}

          <SheetFooter className="mt-6 gap-2 pt-2">
            <Button variant="outline" onClick={() => setOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={save} disabled={saving} className="gap-1.5">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {saving ? "Saving…" : "Save Configuration"}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
}
