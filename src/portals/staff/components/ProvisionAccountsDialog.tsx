import { useEffect, useMemo, useState } from "react";
import {
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetFooter, SheetDescription,
} from "@/shared/ui/sheet";
import { Button } from "@/shared/ui/button";
import { Checkbox } from "@/shared/ui/checkbox";
import { Loader2, Wallet, AlertTriangle, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import {
  listMembersProvisioningStatus,
  provisionMemberAccounts,
  type MembersProvisioningReport,
} from "@/shared/services/memberAccounts";

type Props = {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onProvisioned?: () => void;
};

export default function ProvisionAccountsDialog({ open, onOpenChange, onProvisioned }: Props) {
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState<MembersProvisioningReport | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [onlyMissing, setOnlyMissing] = useState(true);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number }>({ done: 0, total: 0 });
  const [results, setResults] = useState<{ created: number; errors: { memberId: string; message: string }[] } | null>(null);

  async function scan() {
    setLoading(true);
    setResults(null);
    try {
      const r = await listMembersProvisioningStatus();
      setReport(r);
      setSelected(new Set());
    } catch (e: any) {
      toast.error(e?.message ?? "Failed to load provisioning status");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (open) scan();
  }, [open]);

  const visible = useMemo(() => {
    if (!report) return [];
    return onlyMissing ? report.members.filter((m) => m.missing.length > 0) : report.members;
  }, [report, onlyMissing]);

  const allSelected = visible.length > 0 && visible.every((m) => selected.has(m.memberId));
  function toggleAll() {
    const next = new Set(selected);
    if (allSelected) visible.forEach((m) => next.delete(m.memberId));
    else visible.forEach((m) => { if (m.missing.length > 0) next.add(m.memberId); });
    setSelected(next);
  }
  function toggleOne(id: string) {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id); else next.add(id);
    setSelected(next);
  }

  async function runProvisioning() {
    const ids = Array.from(selected);
    if (ids.length === 0) return;
    setRunning(true);
    setProgress({ done: 0, total: ids.length });
    let created = 0;
    const errors: { memberId: string; message: string }[] = [];
    for (const id of ids) {
      try {
        const res = await provisionMemberAccounts(id);
        created += res.created.length;
      } catch (e: any) {
        errors.push({ memberId: id, message: e?.message ?? String(e) });
      }
      setProgress((p) => ({ done: p.done + 1, total: p.total }));
    }
    setRunning(false);
    setResults({ created, errors });
    toast[errors.length ? "warning" : "success"](
      `Provisioned ${created} account(s) across ${ids.length} member(s)${errors.length ? ` — ${errors.length} error(s)` : ""}`,
    );
    await scan();
    onProvisioned?.();
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-2xl" onInteractOutside={(event) => event.preventDefault()} onEscapeKeyDown={(event) => event.preventDefault()}>
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <Wallet className="h-5 w-5" /> Provision Ledger Accounts
          </SheetTitle>
          <SheetDescription>
            Scan every member and create any missing Asset / Liability leaf accounts.
            The process is idempotent — existing accounts are skipped.
          </SheetDescription>
        </SheetHeader>

        {loading ? (
          <div className="py-10 text-center text-muted-foreground">
            <Loader2 className="inline animate-spin mr-2" /> Scanning members…
          </div>
        ) : !report ? null : !report.controlsReady ? (
          <div className="rounded border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
            <div className="flex items-center gap-2 font-semibold mb-2">
              <AlertTriangle className="h-4 w-4" /> Ledger controls missing
            </div>
            <p className="mb-2">Set these up under Settings → Chart of Accounts before provisioning:</p>
            <ul className="list-disc pl-5">
              {report.missingControls.map((m) => (
                <li key={m.ledger_type}>{m.label} — {m.reason}</li>
              ))}
            </ul>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between text-sm">
              <label className="flex items-center gap-2 cursor-pointer">
                <Checkbox checked={onlyMissing} onCheckedChange={(v) => setOnlyMissing(!!v)} />
                Show only members with missing accounts
              </label>
              <Button variant="ghost" size="sm" onClick={scan} className="gap-1.5">
                <RefreshCw className="h-4 w-4" /> Refresh
              </Button>
            </div>

            <div className="max-h-[45vh] overflow-y-auto border rounded">
              <table className="w-full text-sm">
                <thead className="bg-muted sticky top-0">
                  <tr>
                    <th className="p-2 w-8"><Checkbox checked={allSelected} onCheckedChange={toggleAll} /></th>
                    <th className="p-2 text-left">Staff ID</th>
                    <th className="p-2 text-left">Name</th>
                    <th className="p-2 text-left">Accounts</th>
                    <th className="p-2 text-left">Missing</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.length === 0 && (
                    <tr><td colSpan={5} className="p-6 text-center text-muted-foreground">
                      {onlyMissing ? "All members are fully provisioned." : "No members found."}
                    </td></tr>
                  )}
                  {visible.map((m) => {
                    const disabled = m.missing.length === 0;
                    return (
                      <tr key={m.memberId} className="border-t hover:bg-accent/30">
                        <td className="p-2">
                          <Checkbox
                            disabled={disabled}
                            checked={selected.has(m.memberId)}
                            onCheckedChange={() => toggleOne(m.memberId)}
                          />
                        </td>
                        <td className="p-2 font-mono">{m.staffId}</td>
                        <td className="p-2">{m.fullName}</td>
                        <td className="p-2">{m.existingCount} / {m.expectedCount}</td>
                        <td className="p-2 text-muted-foreground">
                          {m.missing.length === 0 ? "—" : m.missing.map((x) => x.label).join(", ")}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {running && (
              <div className="text-sm text-muted-foreground">
                <Loader2 className="inline animate-spin mr-2 h-4 w-4" />
                Provisioning {progress.done} / {progress.total}…
              </div>
            )}

            {results && (
              <div className="text-sm">
                Created <span className="font-semibold">{results.created}</span> account(s).
                {results.errors.length > 0 && (
                  <div className="mt-2 rounded border border-red-200 bg-red-50 p-2 text-red-800">
                    <div className="font-semibold mb-1">{results.errors.length} error(s):</div>
                    <ul className="list-disc pl-5">
                      {results.errors.slice(0, 5).map((e, i) => (
                        <li key={i} className="font-mono text-xs">{e.memberId}: {e.message}</li>
                      ))}
                      {results.errors.length > 5 && <li>…and {results.errors.length - 5} more</li>}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </>
        )}

        <SheetFooter className="border-t pt-4">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={running}>Close</Button>
          <Button
            onClick={runProvisioning}
            disabled={running || loading || !report?.controlsReady || selected.size === 0}
          >
            {running ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Working…</> : `Provision selected (${selected.size})`}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
