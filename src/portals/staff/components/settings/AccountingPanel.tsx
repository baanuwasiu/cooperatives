import { useState } from "react";
import { format } from "date-fns";
import { BookText, Hash, Lock, ListTree } from "lucide-react";
import {
  Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle,
} from "@/shared/ui/sheet";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Switch } from "@/shared/ui/switch";
import { Popover, PopoverContent, PopoverTrigger } from "@/shared/ui/popover";
import { Calendar as CalendarComponent } from "@/shared/ui/calendar";
import SettingCard from "./SettingCard";
import LedgerConfigurationPanel from "./LedgerConfigurationPanel";
import AccountCodeFormatPanel from "./AccountCodeFormatPanel";
import ChartOfAccountsSeedPanel from "./ChartOfAccountsSeedPanel";
import { getCodeFormatSettings } from "@/portals/staff/context/AccountsContext";
import { useLedgerConfig } from "@/portals/staff/context/LedgerConfigContext";
import type { AppSettings } from "@/shared/services/appSettings";

type PanelKey = "ledgers" | "code-format" | "period-lock" | "chart";

export default function AccountingPanel({
  settings, saving, onSave,
}: {
  settings: AppSettings;
  saving: boolean;
  onSave: (patch: Partial<AppSettings>, label: string) => void | Promise<void>;
}) {
  const [open, setOpen] = useState<PanelKey | null>(null);
  const { config, loading: ledgerLoading, error: ledgerError, refresh: refreshLedgers } = useLedgerConfig();

  const fmt = getCodeFormatSettings();
  const totalDigits = fmt.categoryDigits + fmt.subcategoryDigits + fmt.accountDigits;
  const lockActive = !!settings.period_locked_until;

  const memberCategories = config.categories.filter((c) => c.scope !== "vendor");
  const typeCount = memberCategories.reduce((n, c) => n + c.types.length, 0);

  const ledgerSubtitle = ledgerLoading
    ? "Loading…"
    : ledgerError
      ? "Could not be loaded"
      : `${memberCategories.length} ledger(s) · ${typeCount} type(s)`;

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        <SettingCard
          icon={Hash}
          title="Account Code Format"
          subtitle="Length of generated account codes"
          onClick={() => setOpen("code-format")}
        >
          <div className="pt-2 flex items-center gap-2">
            <Badge variant="outline">{totalDigits} digits</Badge>
            <span className="font-mono text-xs text-muted-foreground">
              {fmt.categoryDigits}·{fmt.subcategoryDigits}·{fmt.accountDigits}
            </span>
          </div>
        </SettingCard>

        <SettingCard
          icon={BookText}
          title="Ledger Configuration"
          subtitle={ledgerSubtitle}
          onClick={() => setOpen("ledgers")}
        >
          <div className="pt-2 flex flex-wrap gap-1.5">
            {ledgerError ? (
              <div className="space-y-1">
                <p className="text-xs text-destructive">{ledgerError}</p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={(e) => { e.stopPropagation(); refreshLedgers(); }}
                >
                  Retry
                </Button>
              </div>
            ) : ledgerLoading ? (
              <p className="text-xs text-muted-foreground">Reading the live configuration…</p>
            ) : memberCategories.length === 0 ? (
              <p className="text-xs text-muted-foreground">No member ledgers yet — open to create one.</p>
            ) : (
              memberCategories.map((c) => (
                <Badge key={c.slug} variant="secondary" className="font-normal">
                  {c.label} · {c.types.length}
                </Badge>
              ))
            )}
          </div>
        </SettingCard>

        <SettingCard
          icon={ListTree}
          title="COA Seeding"
          subtitle="Compulsory chart structure"
          onClick={() => setOpen("chart")}
        >
          <p className="pt-2 text-xs text-muted-foreground">
            Seed or verify the required categories and accounts. Everything else is created on the
            Accounts page.
          </p>
        </SettingCard>

        <SettingCard
          icon={Lock}
          title="Period Lock"
          subtitle="Block postings on or before a date"
          onClick={() => setOpen("period-lock")}
        >
          <div className="pt-2 text-xs text-muted-foreground">
            {lockActive
              ? <>Locked on or before <strong>{format(new Date(settings.period_locked_until!), "PPP")}</strong></>
              : "Unlocked"}
          </div>
        </SettingCard>
      </div>

      {/* Ledger Configuration */}
      <Sheet open={open === "ledgers"} onOpenChange={(o) => !o && setOpen(null)}>
        <SheetContent className="w-full sm:max-w-2xl overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Ledger Configuration</SheetTitle>
            <SheetDescription>
              Define the ledgers members hold and their types. Every member automatically receives an
              account for each type.
            </SheetDescription>
          </SheetHeader>
          <div className="py-6">
            <LedgerConfigurationPanel embedded />
          </div>
        </SheetContent>
      </Sheet>

      {/* Account Code Format */}
      <Sheet open={open === "code-format"} onOpenChange={(o) => !o && setOpen(null)}>
        <SheetContent className="w-full sm:max-w-xl overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Account Code Format</SheetTitle>
            <SheetDescription>Set how many digits each part of an account code uses.</SheetDescription>
          </SheetHeader>
          <div className="py-6">
            <AccountCodeFormatPanel embedded />
          </div>
        </SheetContent>
      </Sheet>

      {/* Period Lock */}
      <Sheet open={open === "period-lock"} onOpenChange={(o) => !o && setOpen(null)}>
        <SheetContent className="w-full sm:max-w-md overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Period Lock</SheetTitle>
            <SheetDescription>
              When locked, no entry can be posted on or before the chosen date.
            </SheetDescription>
          </SheetHeader>
          <div className="py-6 space-y-4">
            <div className="flex items-center justify-between p-3 border rounded-lg">
              <div className="space-y-0.5">
                <p className="text-sm font-medium">{lockActive ? "Locked" : "Unlocked"}</p>
                {lockActive && (
                  <p className="text-xs text-muted-foreground">
                    On or before <strong>{format(new Date(settings.period_locked_until!), "PPP")}</strong>
                  </p>
                )}
              </div>
              {lockActive ? (
                <Switch
                  checked
                  onCheckedChange={() => onSave({ period_locked_until: null }, "Period lock removed.")}
                  disabled={saving}
                />
              ) : (
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" size="sm">Choose date</Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="end">
                    <CalendarComponent
                      mode="single"
                      selected={settings.period_locked_until ? new Date(settings.period_locked_until) : undefined}
                      onSelect={(d) => {
                        if (d) onSave({ period_locked_until: d.toISOString().slice(0, 10) }, "Period lock enabled.");
                      }}
                      disabled={(d) => d > new Date()}
                      initialFocus
                      className="p-3 pointer-events-auto"
                    />
                  </PopoverContent>
                </Popover>
              )}
            </div>
          </div>
        </SheetContent>
      </Sheet>

      {/* COA seeding */}
      <Sheet open={open === "chart"} onOpenChange={(o) => !o && setOpen(null)}>
        <SheetContent className="w-full sm:max-w-3xl overflow-y-auto">
          <SheetHeader>
            <SheetTitle>COA Seeding</SheetTitle>
            <SheetDescription>
              Only the required chart structure is shown here. Create any other accounts on the
              Accounts page.
            </SheetDescription>
          </SheetHeader>
          <div className="py-6">
            <ChartOfAccountsSeedPanel embedded />
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
