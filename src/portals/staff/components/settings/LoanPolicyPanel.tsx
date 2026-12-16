import { useEffect, useState } from "react";
import { Landmark, Check, X, Power } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Switch } from "@/shared/ui/switch";
import {
  Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle,
} from "@/shared/ui/sheet";
import SettingCard from "@/portals/staff/components/settings/SettingCard";
import LoanAccessPanel from "@/portals/staff/components/settings/LoanAccessPanel";
import { toast } from "@/shared/hooks/use-toast";
import {
  getRequestAvailability, saveRequestAvailability, type RequestAvailability,
} from "@/shared/services/requestAvailability";
import type { AppSettings } from "@/shared/services/appSettings";

interface Props {
  settings: AppSettings;
  saving: boolean;
  onSave: (patch: Partial<AppSettings>, label: string) => Promise<void> | void;
}

export default function LoanPolicyPanel({ settings, saving, onSave }: Props) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(settings.allow_multiple_active_loans);

  const [avail, setAvail] = useState<RequestAvailability | null>(null);
  const [masterOpen, setMasterOpen] = useState(false);
  const [masterDraft, setMasterDraft] = useState(true);
  const [masterSaving, setMasterSaving] = useState(false);

  useEffect(() => { getRequestAvailability().then(setAvail); }, []);

  const on = !!settings.allow_multiple_active_loans;
  const loansOn = avail ? avail.types.loan !== false : true;

  const saveMaster = async () => {
    if (!avail) return;
    setMasterSaving(true);
    try {
      const next = { ...avail, types: { ...avail.types, loan: masterDraft } };
      await saveRequestAvailability(next);
      setAvail(next);
      toast({ title: "Saved", description: `Loan applications ${masterDraft ? "enabled" : "disabled"} for everyone.` });
      setMasterOpen(false);
    } catch (e) {
      toast({ title: "Error", description: (e as Error).message, variant: "destructive" });
    } finally {
      setMasterSaving(false);
    }
  };

  return (
    <>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <SettingCard
          icon={Power}
          title="Loan Service"
          subtitle="Turn all loan applications on or off"
          onClick={() => { setMasterDraft(loansOn); setMasterOpen(true); }}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">All loan applications</span>
            <span className={`inline-flex items-center gap-1 text-xs font-medium ${loansOn ? "text-primary" : "text-destructive"}`}>
              {loansOn ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}
              {avail ? (loansOn ? "Open" : "Closed") : "Loading…"}
            </span>
          </div>
        </SettingCard>

        <SettingCard
          icon={Landmark}
          title="Loan Applications"
          subtitle="How members may apply for loans"
          onClick={() => { setDraft(on); setOpen(true); }}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">Multiple active loans</span>
            <span className={`inline-flex items-center gap-1 text-xs font-medium ${on ? "text-primary" : "text-muted-foreground"}`}>
              {on ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}
              {on ? "Allowed" : "Blocked"}
            </span>
          </div>
        </SettingCard>

        <LoanAccessPanel />
      </div>

      <Sheet open={masterOpen} onOpenChange={setMasterOpen}>
        <SheetContent className="w-full sm:max-w-md overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Loan Service</SheetTitle>
            <SheetDescription>
              When turned off, no one can apply for any loan — this overrides every other loan setting.
            </SheetDescription>
          </SheetHeader>
          <div className="py-6">
            <div className="flex items-center justify-between p-3 border rounded-lg">
              <div className="space-y-0.5 pr-4">
                <p className="text-sm font-medium">Accept loan applications</p>
                <p className="text-xs text-muted-foreground">
                  Applies to members in the portal and to applications made on their behalf.
                </p>
              </div>
              <Switch checked={masterDraft} onCheckedChange={setMasterDraft} />
            </div>
          </div>
          <SheetFooter>
            <Button variant="outline" onClick={() => setMasterOpen(false)}>Cancel</Button>
            <Button disabled={masterSaving || !avail} onClick={saveMaster}>Save Changes</Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent className="w-full sm:max-w-md overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Loan Applications</SheetTitle>
            <SheetDescription>Control how members may apply for new loans.</SheetDescription>
          </SheetHeader>
          <div className="py-6">
            <div className="flex items-center justify-between p-3 border rounded-lg">
              <div className="space-y-0.5 pr-4">
                <p className="text-sm font-medium">Allow multiple active loans of the same type</p>
                <p className="text-xs text-muted-foreground">
                  When enabled, members can apply for new loans even if they have an active loan of the same type.
                </p>
              </div>
              <Switch checked={draft} onCheckedChange={setDraft} />
            </div>
          </div>
          <SheetFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button
              disabled={saving}
              onClick={async () => {
                await onSave({ allow_multiple_active_loans: draft }, `Multiple active loans ${draft ? "enabled" : "disabled"}.`);
                setOpen(false);
              }}
            >
              Save Changes
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </>
  );
}
