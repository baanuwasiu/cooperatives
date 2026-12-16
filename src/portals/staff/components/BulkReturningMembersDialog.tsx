import { useEffect, useMemo, useRef, useState } from "react";
import {
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter,
} from "@/shared/ui/sheet";
import { Button } from "@/shared/ui/button";
import { toast } from "sonner";
import { Download, Loader2, Upload, FileSpreadsheet, CheckCircle2, XCircle } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { formatAmount } from "@/shared/utils/formatAmount";
import { exportToCsv } from "@/shared/utils/exportCsv";
import { useAuth } from "@/shared/AuthContext";
import {
  BALANCE_LABELS,
  seedReturningMembers,
  type MigrationBalances,
  type SeedRowInput,
  type SeedRowResult,
} from "@/shared/services/returningMembers";

type Props = {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onSeeded?: () => void;
};

const BALANCE_HEADERS: { key: keyof MigrationBalances; header: string }[] = [
  { key: "monthlySavings", header: "monthly_savings" },
  { key: "targetSavings", header: "target_savings" },
  { key: "regularLoans", header: "regular_loans" },
  { key: "specialLoans", header: "special_loans" },
  { key: "ramLoans", header: "ram_loans" },
  { key: "purchases", header: "purchases" },
];

function parseCsv(text: string): { headers: string[]; rows: string[][] } {
  const lines = text.split(/\r?\n/).filter((line) => line.trim().length > 0);
  const parseLine = (line: string): string[] => {
    const out: string[] = [];
    let current = "";
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (quoted) {
        if (char === '"' && line[i + 1] === '"') { current += '"'; i++; }
        else if (char === '"') quoted = false;
        else current += char;
      } else {
        if (char === '"') quoted = true;
        else if (char === ",") { out.push(current.trim()); current = ""; }
        else current += char;
      }
    }
    out.push(current.trim());
    return out;
  };
  const headers = lines[0] ? parseLine(lines[0]) : [];
  return { headers, rows: lines.slice(1).map(parseLine) };
}

export default function BulkReturningMembersDialog({ open, onOpenChange, onSeeded }: Props) {
  const { user } = useAuth();
  const fileRef = useRef<HTMLInputElement>(null);
  const [parsed, setParsed] = useState<SeedRowInput[]>([]);
  const [issues, setIssues] = useState<{ row: number; message: string }[]>([]);
  const [results, setResults] = useState<SeedRowResult[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<1 | 2 | 3>(1);

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setParsed([]);
    setIssues([]);
    setResults(null);
  }, [open]);

  const totals = useMemo(() => parsed.reduce(
    (sum, row) => ({
      monthlySavings: sum.monthlySavings + row.balances.monthlySavings,
      targetSavings: sum.targetSavings + row.balances.targetSavings,
      regularLoans: sum.regularLoans + row.balances.regularLoans,
      specialLoans: sum.specialLoans + row.balances.specialLoans,
      ramLoans: sum.ramLoans + row.balances.ramLoans,
      purchases: sum.purchases + row.balances.purchases,
    }),
    { monthlySavings: 0, targetSavings: 0, regularLoans: 0, specialLoans: 0, ramLoans: 0, purchases: 0 },
  ), [parsed]);

  function handleDownloadTemplate() {
    const headers = ["staff_id", "temporary_name", "phone", ...BALANCE_HEADERS.map((b) => b.header)];
    const blob = new Blob([headers.join(",") + "\n"], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "returning_members_template.csv";
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Template downloaded");
  }

  function handleFile(file: File) {
    if (!file.name.toLowerCase().endsWith(".csv")) {
      toast.error("Please upload a CSV file");
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      const { headers, rows } = parseCsv(String(event.target?.result ?? ""));
      const index = (name: string) => headers.findIndex((h) => h.toLowerCase() === name);
      const iSid = index("staff_id");
      const iName = index("temporary_name");
      const iPhone = index("phone");
      if (iSid < 0 || iName < 0 || iPhone < 0) {
        toast.error("CSV must contain staff_id, temporary_name and phone columns");
        return;
      }
      const balanceIndexes = Object.fromEntries(
        BALANCE_HEADERS.map((b) => [b.key, index(b.header)]),
      ) as Record<keyof MigrationBalances, number>;

      const parsedRows: SeedRowInput[] = [];
      const issuesLocal: { row: number; message: string }[] = [];
      rows.forEach((row, index) => {
        const rowNumber = index + 2;
        const staffId = (row[iSid] || "").replace(/\D/g, "");
        const temporaryName = (row[iName] || "").trim().replace(/\s+/g, " ");
        const telephone = (row[iPhone] || "").replace(/\D/g, "").slice(-11);
        if (!/^\d{4}$/.test(staffId)) {
          issuesLocal.push({ row: rowNumber, message: `Row ${rowNumber}: invalid Staff ID "${row[iSid]}"` });
          return;
        }
        if (!temporaryName) {
          issuesLocal.push({ row: rowNumber, message: `Row ${rowNumber}: temporary name is required` });
          return;
        }
        if (telephone.length !== 11) {
          issuesLocal.push({ row: rowNumber, message: `Row ${rowNumber}: phone number must be 11 digits` });
          return;
        }
        const balances: MigrationBalances = { monthlySavings: 0, targetSavings: 0, regularLoans: 0, specialLoans: 0, ramLoans: 0, purchases: 0 };
        let invalid = false;
        for (const { key } of BALANCE_HEADERS) {
          const idx = balanceIndexes[key];
          const value = idx >= 0 ? Number(row[idx] || 0) : 0;
          if (!Number.isFinite(value) || value < 0) {
            issuesLocal.push({ row: rowNumber, message: `Row ${rowNumber}: invalid ${BALANCE_LABELS[key]} balance` });
            invalid = true;
            break;
          }
          balances[key] = value;
        }
        if (invalid) return;
        parsedRows.push({ staffId, telephone, fullNameHint: temporaryName, balances });
      });

      setParsed(parsedRows);
      setIssues(issuesLocal);
      setResults(null);
      setStep(2);
    };
    reader.readAsText(file);
  }

  async function handleSeed() {
    if (!user || parsed.length === 0) return;
    setBusy(true);
    try {
      const res = await seedReturningMembers(parsed, { actorId: user.id });
      setResults(res);
      setStep(3);
      const ok = res.filter((row) => row.ok).length;
      const failed = res.length - ok;
      if (failed === 0) toast.success(`${ok} member(s) seeded successfully`);
      else toast.warning(`${ok} seeded, ${failed} failed`);
      onSeeded?.();
    } catch (e: any) {
      toast.error(e?.message || "Bulk seeding failed");
    } finally {
      setBusy(false);
    }
  }

  function handleExportResults() {
    if (!results) return;
    exportToCsv(
      "returning_members_result.csv",
      results.map((row) => ({
        staff_id: row.staffId,
        temporary_name: row.fullNameHint,
        phone: row.telephone,
        status: row.ok ? "Seeded" : "Failed",
        error: row.error || "",
      })),
    );
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full overflow-y-auto sm:max-w-xl"
        onInteractOutside={(event) => event.preventDefault()}
        onEscapeKeyDown={(event) => event.preventDefault()}
      >
        <SheetHeader>
          <SheetTitle>Migrate Returning Members</SheetTitle>
          <SheetDescription>
            Upload Staff ID, temporary name, phone number and previous Monthly Savings, Target Savings, Regular Loans, Special Loans, RAM Loans and Purchases balances.
            The phone number must match the one used in the current system for reactivation. Balances are brought forward directly — no journal or approval is created.
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-4 py-2">
          {step === 1 && (
            <>
              <div className="flex items-center justify-between gap-3 rounded-lg border bg-muted/30 p-4">
                <div className="flex items-center gap-3">
                  <FileSpreadsheet className="h-5 w-5 text-primary" />
                  <div>
                    <p className="text-sm font-medium">CSV template</p>
                    <p className="text-xs text-muted-foreground">staff_id, temporary_name, phone, monthly_savings, target_savings, regular_loans, special_loans, ram_loans, purchases</p>
                  </div>
                </div>
                <Button variant="outline" size="sm" onClick={handleDownloadTemplate} className="shrink-0 gap-1.5">
                  <Download className="h-4 w-4" /> Template
                </Button>
              </div>

              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="flex w-full flex-col items-center gap-3 rounded-xl border-2 border-dashed p-10 transition hover:border-primary/50 hover:bg-accent/30"
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted">
                  <Upload className="h-6 w-6 text-muted-foreground" />
                </div>
                <p className="text-sm font-medium">Click to upload CSV</p>
                <p className="text-xs text-muted-foreground">.csv files only</p>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".csv"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleFile(file);
                    e.target.value = "";
                  }}
                />
              </button>
            </>
          )}

          {step === 2 && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Summary label="Members" value={String(parsed.length)} />
                <Summary label="Monthly Savings" value={`NGN ${formatAmount(totals.monthlySavings)}`} />
                <Summary label="Target Savings" value={`NGN ${formatAmount(totals.targetSavings)}`} />
                <Summary label="Regular Loans" value={`NGN ${formatAmount(totals.regularLoans)}`} />
                <Summary label="Special Loans" value={`NGN ${formatAmount(totals.specialLoans)}`} />
                <Summary label="RAM Loans" value={`NGN ${formatAmount(totals.ramLoans)}`} />
                <Summary label="Purchases" value={`NGN ${formatAmount(totals.purchases)}`} />
                <Summary label="Skipped rows" value={String(issues.length)} danger={issues.length > 0} />
              </div>

              {issues.length > 0 && (
                <div className="max-h-28 overflow-y-auto rounded-lg border border-destructive/30 bg-destructive/5 p-3">
                  <p className="mb-1 text-xs font-semibold text-destructive">Skipped rows</p>
                  <ul className="space-y-0.5 text-xs text-destructive/80">
                    {issues.slice(0, 20).map((issue) => <li key={issue.row}>{issue.message}</li>)}
                    {issues.length > 20 && <li>…and {issues.length - 20} more</li>}
                  </ul>
                </div>
              )}

              <div className="max-h-72 overflow-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-xs">Staff ID</TableHead>
                      <TableHead className="text-xs">Temporary Name</TableHead>
                      <TableHead className="text-xs">Phone</TableHead>
                      <TableHead className="text-xs text-right">Monthly</TableHead>
                      <TableHead className="text-xs text-right">Target</TableHead>
                      <TableHead className="text-xs text-right">Regular</TableHead>
                      <TableHead className="text-xs text-right">Special</TableHead>
                      <TableHead className="text-xs text-right">RAM</TableHead>
                      <TableHead className="text-xs text-right">Purchases</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {parsed.map((row) => (
                      <TableRow key={row.staffId}>
                        <TableCell className="font-mono text-xs">{row.staffId}</TableCell>
                        <TableCell className="text-xs">{row.fullNameHint}</TableCell>
                        <TableCell className="font-mono text-xs">{row.telephone}</TableCell>
                        <TableCell className="text-right font-mono text-xs">{formatAmount(row.balances.monthlySavings)}</TableCell>
                        <TableCell className="text-right font-mono text-xs">{formatAmount(row.balances.targetSavings)}</TableCell>
                        <TableCell className="text-right font-mono text-xs">{formatAmount(row.balances.regularLoans)}</TableCell>
                        <TableCell className="text-right font-mono text-xs">{formatAmount(row.balances.specialLoans)}</TableCell>
                        <TableCell className="text-right font-mono text-xs">{formatAmount(row.balances.ramLoans)}</TableCell>
                        <TableCell className="text-right font-mono text-xs">{formatAmount(row.balances.purchases)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          )}

          {step === 3 && results && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Summary label="Seeded" value={String(results.filter((r) => r.ok).length)} />
                <Summary label="Failed" value={String(results.filter((r) => !r.ok).length)} danger />
              </div>
              <div className="max-h-80 overflow-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-xs">Staff ID</TableHead>
                      <TableHead className="text-xs">Temporary Name</TableHead>
                      <TableHead className="text-xs">Phone</TableHead>
                      <TableHead className="text-xs">Status</TableHead>
                      <TableHead className="text-xs">Detail</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {results.map((row) => (
                      <TableRow key={row.staffId}>
                        <TableCell className="font-mono text-xs">{row.staffId}</TableCell>
                        <TableCell className="text-xs">{row.fullNameHint}</TableCell>
                        <TableCell className="font-mono text-xs">{row.telephone}</TableCell>
                        <TableCell>
                          {row.ok
                            ? <span className="inline-flex items-center gap-1 text-xs text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5" /> Seeded</span>
                            : <span className="inline-flex items-center gap-1 text-xs text-destructive"><XCircle className="h-3.5 w-3.5" /> Failed</span>}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">{row.error ?? "—"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <Button variant="outline" size="sm" onClick={handleExportResults} className="gap-1.5">
                <Download className="h-4 w-4" /> Export results
              </Button>
            </>
          )}
        </div>

        <SheetFooter className="border-t pt-4">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            {step === 3 ? "Done" : "Close"}
          </Button>
          {step === 2 && (
            <Button onClick={() => void handleSeed()} disabled={busy || parsed.length === 0}>
              {busy ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Seeding…</> : `Seed ${parsed.length} Member${parsed.length === 1 ? "" : "s"}`}
            </Button>
          )}
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

function Summary({ label, value, danger }: { label: string; value: string; danger?: boolean }) {
  return (
    <div className="rounded-lg border p-3">
      <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={`mt-1 font-mono text-lg font-bold ${danger ? "text-destructive" : "text-foreground"}`}>{value}</p>
    </div>
  );
}
