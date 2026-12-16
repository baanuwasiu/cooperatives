import { useState, useEffect } from "react";
import { format } from "date-fns";
import {
  CalendarIcon, Building2, Wallet, Calendar, Lock, BookText, CreditCard, Eye, EyeOff,
  FileUp, Landmark, BadgeDollarSign, Plus, Trash2, Calculator,
} from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { Input } from "@/shared/ui/input";
import { Button } from "@/shared/ui/button";
import { Label } from "@/shared/ui/label";
import { Switch } from "@/shared/ui/switch";
import { Badge } from "@/shared/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/shared/ui/popover";
import { Calendar as CalendarComponent } from "@/shared/ui/calendar";
import { toast } from "@/shared/hooks/use-toast";
import { cn } from "@/shared/lib/utils";
import OrganisationPanel from "@/portals/staff/components/settings/OrganisationPanel";
import FeesPanel from "@/portals/staff/components/settings/FeesPanel";
import LoanPolicyPanel from "@/portals/staff/components/settings/LoanPolicyPanel";

import AccountingPanel from "@/portals/staff/components/settings/AccountingPanel";
import PaymentTypesPanel from "@/portals/staff/components/settings/PaymentTypesPanel";
import ImportDataPanel from "@/portals/staff/components/settings/ImportDataPanel";
import {
  getAppSettings, updateAppSettings, type AppSettings,
} from "@/shared/services/appSettings";
import BanksPanel from "@/portals/staff/components/settings/BanksPanel";
import { listBanks, addBank, removeBank, renameBank, type Bank } from "@/shared/services/banks";

export default function Settings() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Lock UI
  const [showLockPassword, setShowLockPassword] = useState(false);
  const [newLockDate, setNewLockDate] = useState<Date | undefined>(undefined);

  // Banks
  const [banks, setBanks] = useState<Bank[]>([]);
  const [newBankName, setNewBankName] = useState("");

  const refreshAll = async () => {
    setLoading(true);
    try {
      const [s, b] = await Promise.all([getAppSettings(), listBanks(false)]);
      setSettings(s);
      setBanks(b);
      if (s?.period_locked_until) setNewLockDate(new Date(s.period_locked_until));
    } catch (e) {
      toast({ title: "Error", description: (e as Error).message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { refreshAll(); }, []);

  const save = async (patch: Partial<AppSettings>, label: string) => {
    setSaving(true);
    try {
      const next = await updateAppSettings(patch);
      setSettings(next);
      toast({ title: "Saved", description: label });
    } catch (e) {
      toast({ title: "Error", description: (e as Error).message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const handleAddBank = async (name: string) => {
    if (!name) return;
    if (banks.some((b) => b.name.toLowerCase() === name.toLowerCase())) {
      toast({ title: "Duplicate", description: "This bank already exists.", variant: "destructive" });
      return;
    }
    try {
      await addBank(name);
      setNewBankName("");
      const b = await listBanks(false);
      setBanks(b);
      toast({ title: "Added", description: `${name} added to bank list.` });
    } catch (e) {
      toast({ title: "Error", description: (e as Error).message, variant: "destructive" });
    }
  };

  const handleRenameBank = async (bank: Bank, name: string) => {
    if (banks.some((b) => b.id !== bank.id && b.name.toLowerCase() === name.toLowerCase())) {
      toast({ title: "Duplicate", description: "This bank already exists.", variant: "destructive" });
      return;
    }
    try {
      await renameBank(bank.id, name);
      setBanks((prev) => prev.map((b) => (b.id === bank.id ? { ...b, name } : b)).sort((a, z) => a.name.localeCompare(z.name)));
      toast({ title: "Updated", description: `Bank renamed to ${name}.` });
    } catch (e) {
      toast({ title: "Error", description: (e as Error).message, variant: "destructive" });
    }
  };

  const handleRemoveBank = async (b: Bank) => {
    try {
      await removeBank(b.id);
      setBanks((prev) => prev.filter((x) => x.id !== b.id));
      toast({ title: "Removed", description: `${b.name} removed.` });
    } catch (e) {
      toast({ title: "Error", description: (e as Error).message, variant: "destructive" });
    }
  };

  if (loading || !settings) {
    return <div className="text-sm text-muted-foreground">Loading settings…</div>;
  }

  const lockActive = !!settings.period_locked_until;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Settings</h1>
        <p className="text-muted-foreground text-sm">Manage cooperative configuration and system settings.</p>
      </div>

      <Tabs defaultValue="organisation" className="space-y-6">
        <TabsList className="grid w-full grid-cols-3 sm:grid-cols-4 lg:grid-cols-7 gap-1 h-auto p-1">
          {[
            { v: "organisation", icon: Building2, label: "Organisation" },
            { v: "fees", icon: Wallet, label: "Fees" },
            { v: "loan-policy", icon: Landmark, label: "Loan Policy" },
            { v: "banks", icon: BadgeDollarSign, label: "Banks" },
            
            { v: "payment-types", icon: CreditCard, label: "Payment Types" },
            { v: "accounting", icon: Calculator, label: "Accounting" },
            { v: "import-data", icon: FileUp, label: "Import Data" },
          ].map(({ v, icon: Icon, label }) => (
            <TabsTrigger
              key={v}
              value={v}
              className="gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm"
            >
              <Icon className="h-4 w-4 hidden sm:inline" />
              <span className="text-xs sm:text-sm">{label}</span>
            </TabsTrigger>
          ))}
        </TabsList>

        {/* Organisation */}
        <TabsContent value="organisation">
          <OrganisationPanel
            settings={settings}
            banks={banks}
            saving={saving}
            onSave={save}
          />
        </TabsContent>


        {/* Fees */}
        <TabsContent value="fees">
          <FeesPanel settings={settings} saving={saving} onSave={save} />
        </TabsContent>


        {/* Accounting */}
        <TabsContent value="accounting">
          <AccountingPanel settings={settings} saving={saving} onSave={save} />
        </TabsContent>

        <TabsContent value="payment-types"><PaymentTypesPanel /></TabsContent>
        <TabsContent value="import-data">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Import Data</CardTitle>
              <CardDescription>Bulk-import members and other seed data from CSV files.</CardDescription>
            </CardHeader>
            <CardContent><ImportDataPanel /></CardContent>
          </Card>
        </TabsContent>

        {/* Loan Policy */}
        <TabsContent value="loan-policy">
          <LoanPolicyPanel settings={settings} saving={saving} onSave={save} />
        </TabsContent>


        {/* Banks */}
        <TabsContent value="banks">
          <BanksPanel
            banks={banks}
            onAdd={handleAddBank}
            onRename={handleRenameBank}
            onRemove={handleRemoveBank}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
