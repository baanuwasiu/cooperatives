import { useState, useRef, useMemo, useCallback } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { toast } from "@/shared/hooks/use-toast";
import { exportToCsv } from "@/shared/utils/exportCsv";
import { Users, Package, Truck, Download, Upload, FileSpreadsheet, CheckCircle2, AlertTriangle, XCircle, ArrowLeft, ArrowRight, Loader2, FileWarning } from "lucide-react";
import { cn } from "@/shared/lib/utils";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/shared/ui/alert-dialog";

// ── Types ──────────────────────────────────────────────────────────────────────

type ImportType = "members" | "suppliers" | "products";

interface ImportTypeOption {
  id: ImportType;
  label: string;
  description: string;
  icon: React.ElementType;
  available: boolean;
}

interface ParsedRow {
  data: Record<string, string>;
  errors: string[];
  warnings: string[];
  rowNumber: number;
}

type ValidationStatus = "valid" | "warning" | "error";

// ── Constants ──────────────────────────────────────────────────────────────────

const IMPORT_TYPES: ImportTypeOption[] = [
  { id: "members", label: "Members", description: "Import member records with contact details, next of kin, and deduction settings", icon: Users, available: true },
  { id: "suppliers", label: "Suppliers", description: "Import supplier/vendor records", icon: Truck, available: false },
  { id: "products", label: "Products", description: "Import product inventory records", icon: Package, available: false },
];

const MEMBER_HEADERS = [
  "Member ID", "Full Name", "Email", "Phone", "Gender",
  "Location", "Registration Date", "Status",
  "Next of Kin Name", "Next of Kin Relationship", "Next of Kin Phone",
  "Tranche 1 Enabled", "Tranche 1 Amount", "Tranche 2 Enabled", "Tranche 2 Amount",
];

const REQUIRED_FIELDS = ["Member ID", "Full Name", "Email", "Phone"];

// ── Helpers ────────────────────────────────────────────────────────────────────

function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') { current += '"'; i++; }
      else if (ch === '"') { inQuotes = false; }
      else { current += ch; }
    } else {
      if (ch === '"') { inQuotes = true; }
      else if (ch === ",") { result.push(current.trim()); current = ""; }
      else { current += ch; }
    }
  }
  result.push(current.trim());
  return result;
}

function validateEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function validateRow(row: Record<string, string>, seenIds: Set<string>): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];

  for (const field of REQUIRED_FIELDS) {
    if (!row[field]?.trim()) errors.push(`Missing required field: ${field}`);
  }

  if (row["Email"]?.trim() && !validateEmail(row["Email"].trim())) {
    errors.push("Invalid email format");
  }

  const memberId = row["Member ID"]?.trim();
  if (memberId && seenIds.has(memberId)) {
    errors.push(`Duplicate Member ID: ${memberId}`);
  }
  if (memberId) seenIds.add(memberId);

  const status = row["Status"]?.trim();
  if (status && !["Active", "Suspended"].includes(status)) {
    warnings.push(`Status "${status}" not recognized; will default to Active`);
  }

  if (row["Gender"]?.trim() && !["Male", "Female"].includes(row["Gender"].trim())) {
    warnings.push(`Gender "${row["Gender"]}" not standard`);
  }

  const t1Amount = row["Tranche 1 Amount"]?.trim();
  if (t1Amount && isNaN(Number(t1Amount))) warnings.push("Tranche 1 Amount is not a number");
  const t2Amount = row["Tranche 2 Amount"]?.trim();
  if (t2Amount && isNaN(Number(t2Amount))) warnings.push("Tranche 2 Amount is not a number");

  return { errors, warnings };
}

function getRowStatus(row: ParsedRow): ValidationStatus {
  if (row.errors.length > 0) return "error";
  if (row.warnings.length > 0) return "warning";
  return "valid";
}

// ── Component ──────────────────────────────────────────────────────────────────

export default function ImportDataPanel() {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedType, setSelectedType] = useState<ImportType | null>(null);
  const [parsedRows, setParsedRows] = useState<ParsedRow[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // ── Stats ──
  const stats = useMemo(() => {
    let valid = 0, warnings = 0, errors = 0;
    parsedRows.forEach((r) => {
      const s = getRowStatus(r);
      if (s === "valid") valid++;
      else if (s === "warning") warnings++;
      else errors++;
    });
    return { total: parsedRows.length, valid, warnings, errors };
  }, [parsedRows]);

  // ── Template download ──
  const handleDownloadTemplate = () => {
    const csvContent = MEMBER_HEADERS.join(",") + "\n";
    const blob = new Blob([csvContent], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "members_import_template.csv";
    a.click();
    URL.revokeObjectURL(url);
    toast({ title: "Template Downloaded", description: "Fill in the template and upload it back." });
  };

  // ── File handling ──
  const processFile = useCallback((file: File) => {
    if (!file.name.endsWith(".csv")) {
      toast({ title: "Invalid File", description: "Please upload a CSV file.", variant: "destructive" });
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result as string;
      const lines = text.split(/\r?\n/).filter((l) => l.trim());
      if (lines.length < 2) {
        toast({ title: "Empty File", description: "The CSV file has no data rows.", variant: "destructive" });
        return;
      }
      const headers = parseCSVLine(lines[0]);
      const seenIds = new Set<string>();
      const rows: ParsedRow[] = [];

      for (let i = 1; i < lines.length; i++) {
        const values = parseCSVLine(lines[i]);
        const data: Record<string, string> = {};
        headers.forEach((h, idx) => { data[h] = values[idx] || ""; });
        const { errors, warnings } = validateRow(data, seenIds);
        rows.push({ data, errors, warnings, rowNumber: i + 1 });
      }

      setParsedRows(rows);
      setStep(3);
      toast({ title: "File Parsed", description: `${rows.length} rows found. Review below.` });
    };
    reader.readAsText(file);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) processFile(file);
  }, [processFile]);

  const handleFileChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
    e.target.value = "";
  }, [processFile]);

  // ── Import ──
  const handleImport = () => {
    setIsImporting(true);
    setTimeout(() => {
      setIsImporting(false);
      setShowConfirm(false);
      toast({
        title: "Import Successful",
        description: `${stats.valid + stats.warnings} members imported. ${stats.errors} rows skipped.`,
      });
      if (stats.errors > 0) {
        const errorRows = parsedRows.filter((r) => getRowStatus(r) === "error");
        const report = errorRows.map((r) => ({
          Row: r.rowNumber,
          "Member ID": r.data["Member ID"] || "",
          "Full Name": r.data["Full Name"] || "",
          Errors: r.errors.join("; "),
        }));
        exportToCsv("import_error_report.csv", report);
      }
      setStep(1);
      setSelectedType(null);
      setParsedRows([]);
    }, 1500);
  };

  // ── Reset ──
  const handleBack = () => {
    if (step === 3) { setParsedRows([]); setStep(2); }
    else if (step === 2) { setSelectedType(null); setStep(1); }
  };

  // ── Render ──
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-base">Import Data</CardTitle>
            <CardDescription>
              Bulk-import records via CSV upload. Download a template, fill in your data, and upload.
            </CardDescription>
          </div>
          {step > 1 && (
            <Button variant="ghost" size="sm" onClick={handleBack} className="gap-1.5">
              <ArrowLeft className="h-4 w-4" /> Back
            </Button>
          )}
        </div>
        {/* Step indicators */}
        <div className="flex items-center gap-2 pt-3">
          {[1, 2, 3].map((s) => (
            <div key={s} className="flex items-center gap-2">
              <div className={cn(
                "flex items-center justify-center h-7 w-7 rounded-full text-xs font-semibold transition-colors",
                step >= s ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
              )}>
                {s}
              </div>
              <span className={cn("text-xs font-medium hidden sm:inline", step >= s ? "text-foreground" : "text-muted-foreground")}>
                {s === 1 ? "Select Type" : s === 2 ? "Upload" : "Review"}
              </span>
              {s < 3 && <div className={cn("w-8 h-0.5 rounded", step > s ? "bg-primary" : "bg-muted")} />}
            </div>
          ))}
        </div>
      </CardHeader>

      <CardContent>
        {/* ── Step 1: Select Type ── */}
        {step === 1 && (
          <div className="grid gap-4 sm:grid-cols-3">
            {IMPORT_TYPES.map((type) => (
              <button
                key={type.id}
                disabled={!type.available}
                onClick={() => { setSelectedType(type.id); setStep(2); }}
                className={cn(
                  "relative flex flex-col items-start gap-3 p-5 rounded-xl border text-left transition-all",
                  type.available
                    ? "hover:border-primary/50 hover:bg-accent/50 cursor-pointer"
                    : "opacity-50 cursor-not-allowed",
                  selectedType === type.id && "border-primary bg-accent/30"
                )}
              >
                <div className="flex items-center gap-3">
                  <div className={cn(
                    "flex items-center justify-center h-10 w-10 rounded-lg",
                    type.available ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
                  )}>
                    <type.icon className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="font-semibold text-sm">{type.label}</p>
                    {!type.available && <Badge variant="secondary" className="text-[10px] mt-0.5">Coming Soon</Badge>}
                  </div>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">{type.description}</p>
              </button>
            ))}
          </div>
        )}

        {/* ── Step 2: Upload ── */}
        {step === 2 && (
          <div className="space-y-6">
            {/* Template download */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-4 rounded-lg border bg-accent/20">
              <div className="flex items-center gap-3">
                <FileSpreadsheet className="h-5 w-5 text-primary" />
                <div>
                  <p className="text-sm font-medium">Download CSV Template</p>
                  <p className="text-xs text-muted-foreground">
                    Get the pre-formatted template with the correct column headers.
                  </p>
                </div>
              </div>
              <Button variant="outline" size="sm" onClick={handleDownloadTemplate} className="gap-1.5 shrink-0">
                <Download className="h-4 w-4" /> Download Template
              </Button>
            </div>

            {/* Drop zone */}
            <div
              onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileRef.current?.click()}
              className={cn(
                "flex flex-col items-center justify-center gap-3 p-12 rounded-xl border-2 border-dashed cursor-pointer transition-all",
                isDragging ? "border-primary bg-primary/5" : "border-muted-foreground/25 hover:border-primary/50 hover:bg-accent/30"
              )}
            >
              <div className={cn(
                "flex items-center justify-center h-14 w-14 rounded-full transition-colors",
                isDragging ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
              )}>
                <Upload className="h-6 w-6" />
              </div>
              <div className="text-center">
                <p className="text-sm font-medium">
                  {isDragging ? "Drop your CSV file here" : "Drag & drop your CSV file here"}
                </p>
                <p className="text-xs text-muted-foreground mt-1">or click to browse</p>
              </div>
              <Badge variant="secondary" className="text-xs">.csv files only</Badge>
              <input ref={fileRef} type="file" accept=".csv" onChange={handleFileChange} className="hidden" />
            </div>
          </div>
        )}

        {/* ── Step 3: Preview & Confirm ── */}
        {step === 3 && (
          <div className="space-y-5">
            {/* Summary cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="flex items-center gap-3 p-3 rounded-lg border bg-card">
                <FileSpreadsheet className="h-5 w-5 text-muted-foreground" />
                <div>
                  <p className="text-lg font-bold">{stats.total}</p>
                  <p className="text-[11px] text-muted-foreground">Total Rows</p>
                </div>
              </div>
              <div className="flex items-center gap-3 p-3 rounded-lg border bg-card">
                <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                <div>
                  <p className="text-lg font-bold">{stats.valid}</p>
                  <p className="text-[11px] text-muted-foreground">Valid</p>
                </div>
              </div>
              <div className="flex items-center gap-3 p-3 rounded-lg border bg-card">
                <AlertTriangle className="h-5 w-5 text-amber-500" />
                <div>
                  <p className="text-lg font-bold">{stats.warnings}</p>
                  <p className="text-[11px] text-muted-foreground">Warnings</p>
                </div>
              </div>
              <div className="flex items-center gap-3 p-3 rounded-lg border bg-card">
                <XCircle className="h-5 w-5 text-destructive" />
                <div>
                  <p className="text-lg font-bold">{stats.errors}</p>
                  <p className="text-[11px] text-muted-foreground">Errors</p>
                </div>
              </div>
            </div>

            {/* Preview table */}
            <div className="border rounded-lg overflow-auto max-h-[400px]">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12 text-xs">Row</TableHead>
                    <TableHead className="w-20 text-xs">Status</TableHead>
                    <TableHead className="text-xs">Member ID</TableHead>
                    <TableHead className="text-xs">Full Name</TableHead>
                    <TableHead className="text-xs">Email</TableHead>
                    <TableHead className="text-xs">Phone</TableHead>
                    <TableHead className="text-xs">Location</TableHead>
                    <TableHead className="text-xs min-w-[200px]">Issues</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {parsedRows.map((row) => {
                    const status = getRowStatus(row);
                    return (
                      <TableRow
                        key={row.rowNumber}
                        className={cn(
                          status === "error" && "bg-destructive/5",
                          status === "warning" && "bg-amber-500/5"
                        )}
                      >
                        <TableCell className="text-xs font-mono">{row.rowNumber}</TableCell>
                        <TableCell>
                          {status === "valid" && <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-[10px]">Valid</Badge>}
                          {status === "warning" && <Badge className="bg-amber-500/10 text-amber-600 border-amber-500/20 text-[10px]">Warning</Badge>}
                          {status === "error" && <Badge variant="destructive" className="text-[10px]">Error</Badge>}
                        </TableCell>
                        <TableCell className="text-xs">{row.data["Member ID"]}</TableCell>
                        <TableCell className="text-xs font-medium">{row.data["Full Name"]}</TableCell>
                        <TableCell className="text-xs">{row.data["Email"]}</TableCell>
                        <TableCell className="text-xs">{row.data["Phone"]}</TableCell>
                        <TableCell className="text-xs">{row.data["Location"]}</TableCell>
                        <TableCell className="text-xs">
                          {row.errors.length > 0 && (
                            <div className="flex items-start gap-1 text-destructive">
                              <XCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                              <span>{row.errors.join("; ")}</span>
                            </div>
                          )}
                          {row.warnings.length > 0 && (
                            <div className="flex items-start gap-1 text-amber-600 mt-0.5">
                              <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                              <span>{row.warnings.join("; ")}</span>
                            </div>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>

            {/* Actions */}
            <div className="flex items-center justify-between pt-2">
              <div className="flex items-center gap-2">
                {stats.errors > 0 && (
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <FileWarning className="h-4 w-4" />
                    <span>{stats.errors} rows will be skipped</span>
                  </div>
                )}
              </div>
              <div className="flex items-center gap-3">
                <Button variant="outline" onClick={handleBack}>
                  <ArrowLeft className="h-4 w-4 mr-1.5" /> Re-upload
                </Button>
                <Button
                  onClick={() => setShowConfirm(true)}
                  disabled={stats.valid + stats.warnings === 0}
                  className="gap-1.5"
                >
                  <ArrowRight className="h-4 w-4" />
                  Import {stats.valid + stats.warnings} Members
                </Button>
              </div>
            </div>
          </div>
        )}
      </CardContent>

      {/* ── Confirmation Dialog ── */}
      <AlertDialog open={showConfirm} onOpenChange={setShowConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm Import</AlertDialogTitle>
            <AlertDialogDescription>
              You are about to import <strong>{stats.valid + stats.warnings}</strong> member records.
              {stats.errors > 0 && <> <strong>{stats.errors}</strong> invalid rows will be skipped and an error report will be downloaded.</>}
              {stats.warnings > 0 && <> <strong>{stats.warnings}</strong> rows have warnings but will still be imported.</>}
              <br /><br />
              This action cannot be undone. Proceed?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isImporting}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleImport} disabled={isImporting}>
              {isImporting ? <><Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> Importing…</> : "Yes, Import"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
