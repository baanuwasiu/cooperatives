import { useState } from "react";
import { Wallet, Banknote, Percent } from "lucide-react";
import { Input } from "@/shared/ui/input";
import { Button } from "@/shared/ui/button";
import { Label } from "@/shared/ui/label";
import {
  Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle,
} from "@/shared/ui/sheet";
import SettingCard from "@/portals/staff/components/settings/SettingCard";
import type { AppSettings } from "@/shared/services/appSettings";

type PanelKey = "registration" | "withdrawal" | "threshold" | null;

interface Props {
  settings: AppSettings;
  saving: boolean;
  onSave: (patch: Partial<AppSettings>, label: string) => Promise<void> | void;
}

const naira = (n: number) =>
  `₦${Number(n || 0).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function FeesPanel({ settings, saving, onSave }: Props) {
  const [open, setOpen] = useState<PanelKey>(null);
  const [draft, setDraft] = useState<AppSettings>(settings);

  const openPanel = (key: Exclude<PanelKey, null>) => {
    setDraft(settings);
    setOpen(key);
  };

  const commit = async (patch: Partial<AppSettings>, label: string) => {
    await onSave(patch, label);
    setOpen(null);
  };

  return (
    <>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <SettingCard
          icon={Wallet}
          title="Registration Fee"
          subtitle="Charged on new membership"
          onClick={() => openPanel("registration")}
        >
          <p className="text-lg font-semibold font-mono">{naira(settings.registration_fee)}</p>
        </SettingCard>

        <SettingCard
          icon={Banknote}
          title="Withdrawal Fees"
          subtitle="Flat charge plus percentage"
          onClick={() => openPanel("withdrawal")}
        >
          <div className="space-y-1">
            <Row label="Flat fee" value={naira(settings.withdrawal_flat_fee)} />
            <Row label="Percentage" value={`${((settings.withdrawal_percent_fee || 0) * 100).toFixed(2)}%`} />
          </div>
        </SettingCard>

        <SettingCard
          icon={Percent}
          title="Deduction Threshold"
          subtitle="Maximum share of salary"
          onClick={() => openPanel("threshold")}
        >
          <p className="text-lg font-semibold font-mono">
            {((settings.deduction_threshold || 0) * 100).toFixed(2)}%
          </p>
        </SettingCard>
      </div>

      {/* Registration fee */}
      <Sheet open={open === "registration"} onOpenChange={(v) => !v && setOpen(null)}>
        <SheetContent className="w-full sm:max-w-md overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Registration Fee</SheetTitle>
            <SheetDescription>One-off fee payable by new members on registration.</SheetDescription>
          </SheetHeader>
          <div className="space-y-2 py-6">
            <Label>Registration Fee (₦)</Label>
            <Input
              type="number" min={0}
              value={draft.registration_fee}
              onChange={(e) => setDraft((p) => ({ ...p, registration_fee: Number(e.target.value) || 0 }))}
            />
          </div>
          <SheetFooter>
            <Button variant="outline" onClick={() => setOpen(null)}>Cancel</Button>
            <Button
              disabled={saving}
              onClick={() => commit({ registration_fee: draft.registration_fee }, "Registration fee updated.")}
            >
              Save Changes
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {/* Withdrawal fees */}
      <Sheet open={open === "withdrawal"} onOpenChange={(v) => !v && setOpen(null)}>
        <SheetContent className="w-full sm:max-w-md overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Withdrawal Fees</SheetTitle>
            <SheetDescription>Applied to every member savings withdrawal.</SheetDescription>
          </SheetHeader>
          <div className="space-y-4 py-6">
            <div className="space-y-2">
              <Label>Withdrawal Flat Fee (₦)</Label>
              <Input
                type="number" min={0}
                value={draft.withdrawal_flat_fee}
                onChange={(e) => setDraft((p) => ({ ...p, withdrawal_flat_fee: Number(e.target.value) || 0 }))}
              />
            </div>
            <div className="space-y-2">
              <Label>Withdrawal % Fee</Label>
              <Input
                type="number" step="0.0001" min={0}
                value={draft.withdrawal_percent_fee}
                onChange={(e) => setDraft((p) => ({ ...p, withdrawal_percent_fee: Number(e.target.value) || 0 }))}
              />
              <p className="text-xs text-muted-foreground">e.g. 0.001 = 0.1%</p>
            </div>
          </div>
          <SheetFooter>
            <Button variant="outline" onClick={() => setOpen(null)}>Cancel</Button>
            <Button
              disabled={saving}
              onClick={() => commit({
                withdrawal_flat_fee: draft.withdrawal_flat_fee,
                withdrawal_percent_fee: draft.withdrawal_percent_fee,
              }, "Withdrawal fees updated.")}
            >
              Save Changes
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {/* Deduction threshold */}
      <Sheet open={open === "threshold"} onOpenChange={(v) => !v && setOpen(null)}>
        <SheetContent className="w-full sm:max-w-md overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Deduction Threshold</SheetTitle>
            <SheetDescription>Maximum proportion of salary deductible per month.</SheetDescription>
          </SheetHeader>
          <div className="space-y-2 py-6">
            <Label>Deduction Threshold</Label>
            <Input
              type="number" step="0.0001" min={0} max={1}
              value={draft.deduction_threshold}
              onChange={(e) => setDraft((p) => ({ ...p, deduction_threshold: Number(e.target.value) || 0 }))}
            />
            <p className="text-xs text-muted-foreground">e.g. 0.3333 = 33 1/3% of salary</p>
          </div>
          <SheetFooter>
            <Button variant="outline" onClick={() => setOpen(null)}>Cancel</Button>
            <Button
              disabled={saving}
              onClick={() => commit({ deduction_threshold: draft.deduction_threshold }, "Deduction threshold updated.")}
            >
              Save Changes
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-sm font-medium font-mono">{value}</span>
    </div>
  );
}
