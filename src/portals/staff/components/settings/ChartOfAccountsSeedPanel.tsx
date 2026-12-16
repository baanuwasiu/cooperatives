import { useEffect, useMemo, useState } from "react";
import { Loader2, Lock, AlertTriangle, CheckCircle2, Users, ListTree } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Badge } from "@/shared/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/shared/ui/alert";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/shared/ui/dialog";
import { toast } from "@/shared/hooks/use-toast";
import {
  getChartEmptinessReport,
  seedChartOfAccounts,
  type ChartEmptinessReport,
  verifyCompulsoryChart,
  type ChartTopUpResult,
  type SeedTreeInput,
} from "@/shared/services/accounts";
import { getCodeFormatSettings, loadCodeFormatSettings, useAccounts } from "@/portals/staff/context/AccountsContext";
import { DEFAULT_CHART } from "@/portals/staff/data/defaultChartOfAccounts";
import { useLedgerConfig } from "@/portals/staff/context/LedgerConfigContext";
import type { LedgerGroupDef } from "@/shared/services/ledgerDefinitions";

const pad = (n: number, d: number) => String(n).padStart(d, "0");

type LedgerSub = { name: string; prefix: number; ledgerType: string };

/** Ledger-derived sub-categories for one compulsory category, keyed by its code prefix. */
function ledgerSubsFor(groups: LedgerGroupDef[], categoryCode: string): LedgerSub[] {
  const subs: LedgerSub[] = [];
  for (const g of groups) {
    for (const t of g.types) {
      if (t.categoryCode !== categoryCode) continue;
      const prefix = parseInt(t.subcategoryCode, 10);
      if (!prefix) continue;
      subs.push({ name: t.label, prefix, ledgerType: t.ledgerType });
    }
  }
  return subs.sort((a, b) => a.prefix - b.prefix);
}

export default function ChartOfAccountsSeedPanel({ embedded = false }: { embedded?: boolean } = {}) {
  const { refresh } = useAccounts();
  const { groups, loading: ledgerLoading } = useLedgerConfig();

  const [report, setReport] = useState<ChartEmptinessReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [committing, setCommitting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [topUp, setTopUp] = useState<ChartTopUpResult | null>(null);
  // Codes are generated from the organisation-wide Account Code Format, so make
  // sure it has been read from app_settings before the preview is computed.
  const [, setFormatTick] = useState(0);

  useEffect(() => {
    let active = true;
    loadCodeFormatSettings()
      .then(() => { if (active) setFormatTick((n) => n + 1); })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  const fmt = getCodeFormatSettings();
  const totalDigits = fmt.categoryDigits + fmt.subcategoryDigits + fmt.accountDigits;

  /** Compulsory sub-categories only — what this screen seeds and verifies. */
  const compulsoryInput = useMemo<SeedTreeInput>(() => ({
    categoryDigits: fmt.categoryDigits,
    subcategoryDigits: fmt.subcategoryDigits,
    accountDigits: fmt.accountDigits,
    categories: DEFAULT_CHART.map((c) => {
      const reserved = ledgerSubsFor(groups, pad(c.prefix, fmt.categoryDigits)).map((s) => s.prefix);
      let next = 1;
      const nextFree = () => {
        while (reserved.includes(next)) next++;
        return next++;
      };
      return {
        name: c.name,
        kind: c.kind,
        normalSide: c.normalSide,
        prefix: c.prefix,
        subcategories: c.subcategories.map((s) => ({
          name: s.name,
          prefix: nextFree(),
          accounts: s.accounts.map((a) => ({ name: a.name, description: a.description ?? null })),
        })),
      };
    }),
  }), [groups, fmt.categoryDigits, fmt.subcategoryDigits, fmt.accountDigits]);

  /** Compulsory tree plus the ledger sub-categories that keep their configured codes. */
  const seedInput = useMemo<SeedTreeInput>(() => ({
    ...compulsoryInput,
    categories: compulsoryInput.categories.map((c) => {
      const ledgerSubs = ledgerSubsFor(groups, pad(c.prefix, fmt.categoryDigits));
      return {
        ...c,
        subcategories: [
          ...ledgerSubs.map((s) => ({ name: s.name, prefix: s.prefix, accounts: [] })),
          ...c.subcategories,
        ].sort((a, b) => a.prefix - b.prefix),
      };
    }),
  }), [compulsoryInput, groups, fmt.categoryDigits]);

  const totals = useMemo(() => ({
    categories: seedInput.categories.length,
    subcategories: seedInput.categories.reduce((n, c) => n + c.subcategories.length, 0),
    accounts: seedInput.categories.reduce(
      (n, c) => n + c.subcategories.reduce((m, s) => m + s.accounts.length, 0), 0),
    ledgerSubs: seedInput.categories.reduce(
      (n, c) => n + ledgerSubsFor(groups, pad(c.prefix, fmt.categoryDigits)).length, 0),
  }), [seedInput, groups, fmt.categoryDigits]);

  const loadReport = async () => {
    setLoading(true);
    try {
      setReport(await getChartEmptinessReport());
    } catch (e: any) {
      toast({ title: "Error", description: e.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadReport(); }, []);

  const commit = async () => {
    setCommitting(true);
    try {
      const res = await seedChartOfAccounts(seedInput);
      toast({
        title: "Chart seeded",
        description: `${res.categories} categories · ${res.subcategories} sub-categories · ${res.accounts} accounts.`,
      });
      setConfirming(false);
      setConfirmText("");
      await Promise.all([loadReport(), refresh()]);
    } catch (e: any) {
      toast({ title: "Seeding failed", description: e.message, variant: "destructive" });
    } finally {
      setCommitting(false);
    }
  };

  const runVerify = async (apply: boolean) => {
    setVerifying(true);
    try {
      const result = await verifyCompulsoryChart(compulsoryInput, apply);
      setTopUp(result);
      const missingCount =
        result.missing.categories.length + result.missing.subcategories.length + result.missing.accounts.length;
      if (missingCount === 0) {
        toast({ title: "All compulsory accounts present", description: "Nothing to add." });
      } else if (apply) {
        toast({ title: "Compulsory accounts added", description: `${missingCount} item(s) created.` });
        await Promise.all([loadReport(), refresh()]);
      } else {
        toast({ title: "Missing accounts found", description: `${missingCount} item(s) can be added.` });
      }
    } catch (e: any) {
      toast({ title: "Verification failed", description: e.message, variant: "destructive" });
    } finally {
      setVerifying(false);
    }
  };

  const Shell = ({ children }: { children: React.ReactNode }) =>
    embedded ? <div className="space-y-4">{children}</div> : <Card>{children}</Card>;

  if (loading || ledgerLoading) {
    return (
      <div className="p-6 flex items-center gap-3 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Checking chart state…
      </div>
    );
  }

  const missingList = topUp
    ? [...topUp.missing.categories, ...topUp.missing.subcategories, ...topUp.missing.accounts]
    : [];

  // ── Chart already initialised: verify / top-up only ─────────────────
  if (report && !report.isEmpty) {
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-sm">
          <Stat label="Categories" value={report.counts.categories} />
          <Stat label="Sub-categories" value={report.counts.subcategories} />
          <Stat label="Accounts" value={report.counts.accounts} />
          <Stat label="Journal Entries" value={report.counts.journalEntries} />
          <Stat label="Journal Lines" value={report.counts.journalLines} />
        </div>

        <Alert>
          <Lock className="h-4 w-4" />
          <AlertTitle>Seeding is locked</AlertTitle>
          <AlertDescription className="text-xs">
            The chart is already initialised. Any additional account is created on the Accounts page —
            here you can only check that the compulsory structure is complete.
          </AlertDescription>
        </Alert>

        <div className="border-t pt-4 space-y-3">
          <div>
            <div className="text-sm font-semibold">Compulsory accounts</div>
            <p className="text-xs text-muted-foreground">
              Check that every required category, sub-category and account exists and add any that are
              missing. Nothing existing is changed or removed.
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => runVerify(false)} disabled={verifying}>
              {verifying ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : null} Check
            </Button>
            <Button size="sm" onClick={() => runVerify(true)} disabled={verifying}>
              Add missing
            </Button>
          </div>
          {topUp && (
            <div className="text-xs text-muted-foreground space-y-1">
              {missingList.length === 0
                ? <p className="flex items-center gap-1 text-foreground"><CheckCircle2 className="h-3.5 w-3.5" /> Everything required is present.</p>
                : missingList.map((m) => <p key={m}>• {m}</p>)}
            </div>
          )}
        </div>

        <CompulsoryTree input={compulsoryInput} />
      </div>
    );
  }

  // ── Empty chart: seed the compulsory structure ──────────────────────
  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <div className="text-sm font-semibold">Seed the compulsory chart</div>
        <p className="text-xs text-muted-foreground">
          Creates only the required structure below, using {totalDigits}-digit codes
          ({fmt.categoryDigits}·{fmt.subcategoryDigits}·{fmt.accountDigits}). Every other account is
          created on the Accounts page.
        </p>
      </div>

      {totals.ledgerSubs > 0 && (
        <Alert>
          <Users className="h-4 w-4" />
          <AlertTitle>{totals.ledgerSubs} member ledger sub-categorie(s) included</AlertTitle>
          <AlertDescription className="text-xs">
            They come from the Ledger Configuration and keep their existing codes. Members' own accounts
            are created on registration approval, or in bulk with Provision Ledger Accounts.
          </AlertDescription>
        </Alert>
      )}

      <CompulsoryTree input={compulsoryInput} />

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t">
        <div className="text-sm text-muted-foreground">
          <strong>{totals.categories}</strong> categories ·{" "}
          <strong>{totals.subcategories}</strong> sub-categories ·{" "}
          <strong>{totals.accounts}</strong> accounts
        </div>
        <Button onClick={() => setConfirming(true)}>Seed Chart</Button>
      </div>

      <Dialog open={confirming} onOpenChange={(o) => { if (!committing) { setConfirming(o); if (!o) setConfirmText(""); } }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-500" /> Confirm Seeding
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <p>
              You are about to create <strong>{totals.categories}</strong> categories,{" "}
              <strong>{totals.subcategories}</strong> sub-categories and{" "}
              <strong>{totals.accounts}</strong> accounts. This can only be done while the chart is empty.
            </p>
            <div>
              <Label>Type <span className="font-mono">SEED</span> to confirm</Label>
              <Input value={confirmText} onChange={(e) => setConfirmText(e.target.value)} placeholder="SEED" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirming(false)} disabled={committing}>Cancel</Button>
            <Button onClick={commit} disabled={confirmText !== "SEED" || committing}>
              {committing ? <><Loader2 className="h-4 w-4 mr-1 animate-spin" /> Seeding…</> : <><CheckCircle2 className="h-4 w-4 mr-1" /> Confirm Seed</>}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function CompulsoryTree({ input }: { input: SeedTreeInput }) {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-sm font-semibold">
        <ListTree className="h-4 w-4" /> Required structure
      </div>
      {input.categories.map((c) => (
        <div key={c.prefix} className="border rounded-lg overflow-hidden">
          <div className="flex items-center justify-between gap-2 px-3 py-2 bg-muted/50">
            <div className="flex items-center gap-2 text-sm font-medium">
              <span className="font-mono text-xs text-muted-foreground">{c.prefix}</span>
              {c.name}
            </div>
            <Badge variant="outline" className="font-normal">{c.kind}</Badge>
          </div>
          <div className="divide-y">
            {c.subcategories.map((s) => (
              <div key={s.name} className="px-3 py-2">
                <div className="text-sm">{s.name}</div>
                {s.accounts.length > 0 ? (
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {s.accounts.map((a) => (
                      <Badge key={a.name} variant="secondary" className="font-normal">{a.name}</Badge>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">No preset accounts — add them on the Accounts page.</p>
                )}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="p-3 border rounded-lg">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-lg font-semibold">{value}</div>
    </div>
  );
}
