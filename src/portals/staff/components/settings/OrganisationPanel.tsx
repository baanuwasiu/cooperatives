import { useState } from "react";
import { Building2, FileUp, Trash2, Landmark, ShoppingBag, Pencil, Check, X, CalendarClock, Plus, CreditCard } from "lucide-react";
import { Card, CardContent } from "@/shared/ui/card";
import { Input } from "@/shared/ui/input";
import { Button } from "@/shared/ui/button";
import { Label } from "@/shared/ui/label";
import { Switch } from "@/shared/ui/switch";
import { Badge } from "@/shared/ui/badge";
import {
  Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle,
} from "@/shared/ui/sheet";
import { toast } from "@/shared/hooks/use-toast";
import SettingCard from "@/portals/staff/components/settings/SettingCard";

import { DEFAULT_SALARY_TRANCHES, salaryTranchesFromSettings, type AppSettings } from "@/shared/services/appSettings";
import type { Bank } from "@/shared/services/banks";

type PanelKey = "identity" | "receiving" | "shopping" | "tranches" | "credit" | null;

interface Props {
  settings: AppSettings;
  banks: Bank[];
  saving: boolean;
  onSave: (patch: Partial<AppSettings>, label: string) => Promise<void> | void;
}

export default function OrganisationPanel({ settings, banks, saving, onSave }: Props) {
  const [open, setOpen] = useState<PanelKey>(null);
  const [draft, setDraft] = useState<AppSettings>(settings);

  const openPanel = (key: Exclude<PanelKey, null>) => {
    setDraft({
      ...settings,
      salary_tranches: settings.salary_tranches ?? [],
    });
    setOpen(key);
  };

  const commit = async (patch: Partial<AppSettings>, label: string) => {
    await onSave(patch, label);
    setOpen(null);
  };

  const receivingSet = !!(settings.receiving_bank && settings.receiving_account_number);

  return (
    <>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {/* Identity */}
        <SettingCard
          icon={Building2}
          title="Organisation Identity"
          subtitle="Logo, legal name and acronym"
          onClick={() => openPanel("identity")}
        >
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 shrink-0 rounded-full bg-muted flex items-center justify-center overflow-hidden border">
              {settings.logo_url ? (
                <img src={settings.logo_url} alt="Organisation logo" className="w-full h-full object-contain" />
              ) : (
                <Building2 className="h-5 w-5 text-muted-foreground" />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium truncate">{settings.organisation_full_name || "—"}</p>
              <p className="text-xs text-muted-foreground truncate">{settings.organisation_name || "—"}</p>
            </div>
          </div>
        </SettingCard>

        {/* Receiving account */}
        <SettingCard
          icon={Landmark}
          title="Receiving Account"
          subtitle="Where members pay fees & deposits"
          onClick={() => openPanel("receiving")}
        >
          {receivingSet ? (
            <div className="space-y-0.5">
              <p className="text-sm font-medium truncate">{settings.receiving_bank}</p>
              <p className="text-sm font-mono tracking-wide">{settings.receiving_account_number}</p>
              <p className="text-xs text-muted-foreground truncate">{settings.receiving_account_name || "—"}</p>
            </div>
          ) : (
            <Badge variant="outline" className="text-muted-foreground">Not configured</Badge>
          )}
        </SettingCard>

        {/* Shopping */}
        <SettingCard
          icon={ShoppingBag}
          title="Shopping Access"
          subtitle="Where the store is reachable"
          onClick={() => openPanel("shopping")}
        >
          <div className="space-y-1.5">
            <StatusRow label="Public shopping" on={!!settings.public_shopping_enabled} />
            <StatusRow label="Member shopping" on={!!settings.member_shopping_enabled} />
          </div>
        </SettingCard>

        <SettingCard
          icon={CalendarClock}
          title="Salary Tranches"
          subtitle="Salary payment and recovery dates"
          onClick={() => openPanel("tranches")}
        >
          <div className="space-y-1">
            {salaryTranchesFromSettings(settings).length === 0 ? (
              <Badge variant="outline">No tranche — paid once</Badge>
            ) : salaryTranchesFromSettings(settings).map((tranche) => (
              <div key={`${tranche.label}-${tranche.day}`} className="flex items-center justify-between gap-2 text-xs">
                <span className="truncate text-muted-foreground">{tranche.label}</span>
                <span className="font-mono">{tranche.day}{tranche.day === 1 ? "st" : tranche.day === 2 ? "nd" : tranche.day === 3 ? "rd" : "th"}</span>
              </div>
            ))}
          </div>
        </SettingCard>

        <SettingCard
          icon={CreditCard}
          title="Credit Repayment"
          subtitle="Months allowed to repay purchases"
          onClick={() => openPanel("credit")}
        >
          <p className="text-2xl font-bold text-foreground">
            {settings.credit_purchase_months ?? 3}
            <span className="ml-1 text-xs font-normal text-muted-foreground">months</span>
          </p>
        </SettingCard>
      </div>

      {/* Identity panel */}
      <Sheet open={open === "identity"} onOpenChange={(v) => !v && setOpen(null)}>
        <SheetContent className="w-full sm:max-w-md overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Organisation Identity</SheetTitle>
            <SheetDescription>Logo and names used across reports and portals.</SheetDescription>
          </SheetHeader>
          <div className="space-y-6 py-6">
            <div className="space-y-2">
              <Label>Organisation Logo</Label>
              <div className="flex items-center gap-4">
                <div className="w-20 h-20 rounded-full bg-muted flex items-center justify-center overflow-hidden border">
                  {draft.logo_url ? (
                    <img src={draft.logo_url} alt="Logo preview" className="w-full h-full object-contain" />
                  ) : (
                    <Building2 className="h-8 w-8 text-muted-foreground" />
                  )}
                </div>
                <div className="flex-1 space-y-2">
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/svg+xml,image/webp"
                    id="org-logo-input"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      if (file.size > 300_000) {
                        toast({ title: "File too large", description: "Please upload a logo under 300 KB.", variant: "destructive" });
                        return;
                      }
                      const reader = new FileReader();
                      reader.onloadend = () => setDraft((p) => ({ ...p, logo_url: reader.result as string }));
                      reader.readAsDataURL(file);
                    }}
                  />
                  <div className="flex gap-2">
                    <Button type="button" variant="outline" size="sm" onClick={() => document.getElementById("org-logo-input")?.click()}>
                      <FileUp className="h-4 w-4 mr-1" /> Choose Logo
                    </Button>
                    {draft.logo_url && (
                      <Button type="button" variant="ghost" size="sm" onClick={() => setDraft((p) => ({ ...p, logo_url: null }))}>
                        <Trash2 className="h-4 w-4 mr-1" /> Remove
                      </Button>
                    )}
                  </div>
                  <p className="text-[11px] text-muted-foreground">PNG/SVG/JPEG, max 300 KB.</p>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Full Legal Name</Label>
              <Input
                value={draft.organisation_full_name ?? ""}
                onChange={(e) => setDraft((p) => ({ ...p, organisation_full_name: e.target.value }))}
                placeholder="Cooperative Limited"
              />
              <p className="text-xs text-muted-foreground">Printed at the top of every generated document.</p>
            </div>

            <div className="space-y-2">
              <Label>Short Name / Acronym</Label>
              <Input
                value={draft.organisation_name ?? ""}
                onChange={(e) => setDraft((p) => ({ ...p, organisation_name: e.target.value }))}
                placeholder="Cooperative Limited"
              />
            </div>

            <div className="space-y-3 border-t pt-4">
              <div>
                <Label className="text-sm font-semibold">Official Contact Channels</Label>
                <p className="text-xs text-muted-foreground">Shown to customers for Sales, Loans and administrative help.</p>
              </div>
              {[
                { key: "sales", label: "Sales" },
                { key: "loans", label: "Loans" },
                { key: "admin", label: "Admin" },
              ].map(({ key, label }) => (
                <div key={key} className="grid grid-cols-1 gap-2 rounded-lg border p-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label className="text-xs">{label} phone</Label>
                    <Input
                      value={(draft as any)[`${key}_phone`] ?? ""}
                      onChange={(e) => setDraft((p) => ({ ...p, [`${key}_phone`]: e.target.value || null }))}
                      placeholder="e.g. 08012345678"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">{label} email</Label>
                    <Input
                      type="email"
                      value={(draft as any)[`${key}_email`] ?? ""}
                      onChange={(e) => setDraft((p) => ({ ...p, [`${key}_email`]: e.target.value || null }))}
                      placeholder={`${key}@cooperative.ng`}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
          <SheetFooter>
            <Button variant="outline" onClick={() => setOpen(null)}>Cancel</Button>
            <Button
              disabled={saving}
              onClick={() => commit({
                organisation_name: draft.organisation_name,
                organisation_full_name: draft.organisation_full_name,
                logo_url: draft.logo_url,
                sales_phone: draft.sales_phone,
                sales_email: draft.sales_email,
                loans_phone: draft.loans_phone,
                loans_email: draft.loans_email,
                admin_phone: draft.admin_phone,
                admin_email: draft.admin_email,
              }, "Organisation identity updated.")}
            >
              Save Changes
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {/* Receiving account panel */}
      <Sheet open={open === "receiving"} onOpenChange={(v) => !v && setOpen(null)}>
        <SheetContent className="w-full sm:max-w-md overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Receiving Account</SheetTitle>
            <SheetDescription>Shown to members on the Registration & Direct Deposit pages.</SheetDescription>
          </SheetHeader>
          <div className="space-y-4 py-6">
            <div className="space-y-2">
              <Label>Bank</Label>
              <select
                className="w-full h-10 rounded-md border bg-background px-3 text-sm"
                value={draft.receiving_bank ?? ""}
                onChange={(e) => setDraft((p) => ({ ...p, receiving_bank: e.target.value || null }))}
              >
                <option value="">— Select —</option>
                {banks.map((b) => (
                  <option key={b.id} value={b.name}>{b.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label>Account Number</Label>
              <Input
                value={draft.receiving_account_number ?? ""}
                onChange={(e) => setDraft((p) => ({ ...p, receiving_account_number: e.target.value.replace(/\D/g, "").slice(0, 10) || null }))}
                inputMode="numeric"
                maxLength={10}
                placeholder="0123456789"
              />
            </div>
            <div className="space-y-2">
              <Label>Account Name</Label>
              <Input
                value={draft.receiving_account_name ?? ""}
                onChange={(e) => setDraft((p) => ({ ...p, receiving_account_name: e.target.value || null }))}
                placeholder="Cooperative Limited Ltd"
              />
            </div>
          </div>
          <SheetFooter>
            <Button variant="outline" onClick={() => setOpen(null)}>Cancel</Button>
            <Button
              disabled={saving}
              onClick={() => commit({
                receiving_bank: draft.receiving_bank,
                receiving_account_number: draft.receiving_account_number,
                receiving_account_name: draft.receiving_account_name,
              }, "Receiving account updated.")}
            >
              Save Changes
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {/* Credit repayment panel */}
      <Sheet open={open === "credit"} onOpenChange={(v) => !v && setOpen(null)}>
        <SheetContent className="w-full sm:max-w-md">
          <SheetHeader>
            <SheetTitle>Credit Purchase Repayment</SheetTitle>
            <SheetDescription>
              Set how many months members have to repay credit purchases. Monthly recovery is calculated automatically.
            </SheetDescription>
          </SheetHeader>
          <div className="space-y-2 py-6">
            <Label className="text-xs">Repayment period (months)</Label>
            <Input
              type="number"
              min={1}
              max={24}
              value={draft.credit_purchase_months ?? 3}
              onChange={(e) => setDraft((prev) => ({
                ...prev,
                credit_purchase_months: Math.min(24, Math.max(1, Number(e.target.value) || 1)),
              }))}
            />
            <p className="text-xs text-muted-foreground">Allowed range: 1–24 months.</p>
          </div>
          <SheetFooter>
            <Button variant="outline" onClick={() => setOpen(null)}>Cancel</Button>
            <Button disabled={saving} onClick={() => commit({ credit_purchase_months: draft.credit_purchase_months ?? 3 }, "Credit repayment period updated.")}>
              Save Changes
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {/* Salary tranches panel */}
      <Sheet open={open === "tranches"} onOpenChange={(v) => !v && setOpen(null)}>
        <SheetContent className="w-full sm:max-w-md overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Salary Tranches</SheetTitle>
            <SheetDescription>
              Define when salaries are paid and recoveries are expected. These dates drive savings and loan recovery tranches.
            </SheetDescription>
          </SheetHeader>
          <div className="space-y-4 py-6">
            <div className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <p className="text-sm font-medium">Use salary tranches</p>
                <p className="text-xs text-muted-foreground">Off means salary is paid once and recovery is a single deduction.</p>
              </div>
              <Switch
                checked={!!draft.salary_tranches?.length}
                onCheckedChange={(enabled) => setDraft((prev) => ({
                  ...prev,
                  salary_tranches: enabled ? DEFAULT_SALARY_TRANCHES : [],
                }))}
              />
            </div>

            {(draft.salary_tranches ?? []).map((tranche, index) => (
              <div key={index} className="flex items-end gap-2 rounded-lg border p-3">
                <div className="flex-1 space-y-1">
                  <Label className="text-xs">Tranche</Label>
                  <p className="text-sm font-medium">{["First", "Second"][index]}</p>
                </div>
                <div className="w-24 space-y-1">
                  <Label className="text-xs">Day</Label>
                  <Input
                    type="number"
                    min={1}
                    max={31}
                    value={tranche.day}
                    onChange={(e) => setDraft((prev) => {
                      const rows = [...(prev.salary_tranches ?? [])];
                      rows[index] = { ...rows[index], day: Math.min(31, Math.max(1, Number(e.target.value) || 1)) };
                      return { ...prev, salary_tranches: rows };
                    })}
                  />
                </div>
                <Button type="button" variant="ghost" size="icon" onClick={() => setDraft((prev) => ({
                  ...prev,
                  salary_tranches: (prev.salary_tranches ?? []).filter((_, i) => i !== index),
                }))}>
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
            ))}

            {(draft.salary_tranches?.length ?? 0) > 0 && (draft.salary_tranches?.length ?? 0) < 2 && (
              <Button type="button" variant="outline" className="w-full gap-2" onClick={() => setDraft((prev) => ({
                ...prev,
                salary_tranches: [
                  ...(prev.salary_tranches ?? []),
                  { label: ["First", "Second"][(prev.salary_tranches?.length ?? 0)], day: 1 },
                ],
              }))}>
                <Plus className="h-4 w-4" /> Add Tranche
              </Button>
            )}
          </div>
          <SheetFooter>
            <Button variant="outline" onClick={() => setOpen(null)}>Cancel</Button>
            <Button
              disabled={saving}
              onClick={() => {
                const rows = (draft.salary_tranches ?? []).map((t, index) => ({
                  label: ["First", "Second"][index],
                  day: Number(t.day),
                }));
                if (new Set(rows.map((t) => t.day)).size !== rows.length) {
                  toast({ title: "Tranche days must be unique", variant: "destructive" });
                  return;
                }
                void commit({ salary_tranches: rows.sort((a, b) => a.day - b.day) }, "Salary tranches updated.");
              }}
            >
              Save Changes
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {/* Shopping panel */}
      <Sheet open={open === "shopping"} onOpenChange={(v) => !v && setOpen(null)}>
        <SheetContent className="w-full sm:max-w-md overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Shopping Access</SheetTitle>
            <SheetDescription>Control where the online store is reachable from.</SheetDescription>
          </SheetHeader>
          <div className="space-y-3 py-6">
            <div className="flex items-center justify-between p-3 border rounded-lg">
              <div className="space-y-0.5 pr-4">
                <p className="text-sm font-medium">Public Shopping</p>
                <p className="text-xs text-muted-foreground">Show the "Shopping" tab on the public landing page.</p>
              </div>
              <Switch
                checked={!!draft.public_shopping_enabled}
                onCheckedChange={(v) => setDraft((p) => ({ ...p, public_shopping_enabled: v }))}
              />
            </div>
            <div className="flex items-center justify-between p-3 border rounded-lg">
              <div className="space-y-0.5 pr-4">
                <p className="text-sm font-medium">Member Shopping</p>
                <p className="text-xs text-muted-foreground">Show the "Shopping" tab inside the member portal.</p>
              </div>
              <Switch
                checked={!!draft.member_shopping_enabled}
                onCheckedChange={(v) => setDraft((p) => ({ ...p, member_shopping_enabled: v }))}
              />
            </div>
          </div>
          <SheetFooter>
            <Button variant="outline" onClick={() => setOpen(null)}>Cancel</Button>
            <Button
              disabled={saving}
              onClick={() => commit({
                public_shopping_enabled: draft.public_shopping_enabled,
                member_shopping_enabled: draft.member_shopping_enabled,
              }, "Shopping access updated.")}
            >
              Save Changes
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </>
  );
}


function StatusRow({ label, on }: { label: string; on: boolean }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className={`inline-flex items-center gap-1 text-xs font-medium ${on ? "text-primary" : "text-muted-foreground"}`}>
        {on ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}
        {on ? "Enabled" : "Disabled"}
      </span>
    </div>
  );
}
