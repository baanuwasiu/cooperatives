import { useState, useMemo, useEffect } from "react";
import { useAccounts } from "@/portals/staff/context/AccountsContext";
import { listAdminUsers, type StaffUser } from "@/shared/services/staffUsers";
import { useAuth } from "@/shared/AuthContext";
import { formatAmount } from "@/shared/utils/formatAmount";
import type { JournalEntry, JournalEntryLine, JournalEntryStatus } from "@/portals/staff/data/journalEntries";
import {
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetFooter,
} from "@/shared/ui/sheet";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/shared/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/shared/ui/popover";
import {
  Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList,
} from "@/shared/ui/command";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import DatePicker from "@/shared/ui/date-picker";
import { Label } from "@/shared/ui/label";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/shared/ui/table";
import { Plus, Trash2, Send, Save, AlertCircle, CheckCircle2, ChevronsUpDown, Trash } from "lucide-react";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entry?: JournalEntry | null;
  onDiscard?: (entry: JournalEntry) => void | Promise<void>;
  onSubmit: (entry: {
    id?: string;
    date: string;
    reference: string;
    description: string;
    lines: JournalEntryLine[];
    status: JournalEntryStatus;
    approverId?: string;
  }) => void;
}

export default function NewJournalEntryDialog({ open, onOpenChange, entry, onDiscard, onSubmit }: Props) {
  const { getAllAccounts, getAccountTotals } = useAccounts();
  const { user } = useAuth();
  const allAccounts = useMemo(() => getAllAccounts(), [getAllAccounts]);
  const isEditing = !!entry;

  const [administrators, setAdministrators] = useState<StaffUser[]>([]);
  useEffect(() => {
    if (open) listAdminUsers().then((u) => setAdministrators(u.filter((a) => String(a.userId) !== String(user?.id ?? "")))).catch(() => setAdministrators([]));
  }, [open, user?.id]);

  const emptyLines = (): JournalEntryLine[] => [
    { accountCode: "", accountName: "", debit: 0, credit: 0, memo: "" },
    { accountCode: "", accountName: "", debit: 0, credit: 0, memo: "" },
  ];

  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [reference, setReference] = useState("");
  const [description, setDescription] = useState("");
  const [approverId, setApproverId] = useState("");
  const [lines, setLines] = useState<JournalEntryLine[]>(emptyLines());
  const [pickerOpen, setPickerOpen] = useState<number | null>(null);

  useEffect(() => {
    if (!open) return;
    if (entry) {
      setDate(entry.date);
      setReference(entry.reference);
      setDescription(entry.description);
      setApproverId(entry.assignedTo ?? "");
      setLines(entry.lines.length ? entry.lines.map((l) => ({ ...l })) : emptyLines());
    } else {
      setDate(new Date().toISOString().split("T")[0]);
      setReference(""); setDescription(""); setApproverId("");
      setLines(emptyLines());
    }
  }, [open, entry]);

  const totalDebit = lines.reduce((s, l) => s + (l.debit || 0), 0);
  const totalCredit = lines.reduce((s, l) => s + (l.credit || 0), 0);
  const isBalanced = totalDebit > 0 && totalDebit === totalCredit;
  const hasValidLines = lines.filter((l) => l.accountCode && (l.debit > 0 || l.credit > 0)).length >= 2;

  const addLine = () => setLines([...lines, { accountCode: "", accountName: "", debit: 0, credit: 0, memo: "" }]);
  const removeLine = (i: number) => { if (lines.length > 2) setLines(lines.filter((_, idx) => idx !== i)); };

  const updateLine = (index: number, field: keyof JournalEntryLine, value: string | number) => {
    const updated = [...lines];
    if (field === "accountCode") {
      const acct = allAccounts.find((a) => a.code === value);
      updated[index] = { ...updated[index], accountCode: value as string, accountName: acct?.name || "" };
    } else if (field === "debit") {
      const num = parseFloat(value as string) || 0;
      updated[index] = { ...updated[index], debit: num, credit: num > 0 ? 0 : updated[index].credit };
    } else if (field === "credit") {
      const num = parseFloat(value as string) || 0;
      updated[index] = { ...updated[index], credit: num, debit: num > 0 ? 0 : updated[index].debit };
    } else {
      (updated[index] as any)[field] = value;
    }
    setLines(updated);
  };

  const handleSubmit = (asDraft: boolean) => {
    onSubmit({
      id: entry?.id,
      date,
      reference: reference || "",
      description,
      lines: lines.filter((l) => l.accountCode),
      status: asDraft ? "draft" : "pending-approval",
      approverId: asDraft ? approverId || undefined : approverId,
    });
    onOpenChange(false);
  };

  const baseValid = description.trim().length > 0 && isBalanced && hasValidLines;
  const canSubmitForApproval = baseValid && !!approverId;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full overflow-y-auto sm:max-w-5xl"
        onInteractOutside={(e) => e.preventDefault()}
        onPointerDownOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
      >
        <SheetHeader>
          <SheetTitle>{isEditing ? `Edit Draft — ${entry?.reference}` : "New Journal Entry"}</SheetTitle>
        </SheetHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Date</Label>
              <DatePicker value={date} onChange={setDate} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Reference (auto-generated if blank)</Label>
              <Input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="JE-2025-XXX" disabled={isEditing} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">
                Approver <span className="text-destructive">*</span>
              </Label>
              <Select value={approverId} onValueChange={setApproverId}>
                <SelectTrigger><SelectValue placeholder="Select approver" /></SelectTrigger>
                <SelectContent>
                  {administrators.length === 0 ? (
                    <div className="px-2 py-1.5 text-xs text-muted-foreground">No other administrators available</div>
                  ) : administrators.map((a) => (
                    <SelectItem key={a.userId} value={a.userId}>
                      {/* Identifier first: two people can share a name, not a staff ID. */}
                      {a.staffId ? `${a.staffId} · ${a.firstName} ${a.lastName}` : `${a.firstName} ${a.lastName}`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Description</Label>
            <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Describe the purpose of this journal entry…" />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Entry Lines</Label>
              <Button variant="outline" size="sm" onClick={addLine} className="gap-1 h-7 text-xs">
                <Plus className="h-3 w-3" /> Add Line
              </Button>
            </div>

            <div className="rounded-lg border overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50">
                    <TableHead className="text-xs w-[30%]">Account</TableHead>
                    <TableHead className="text-xs w-[14%] text-right">Balance (₦)</TableHead>
                    <TableHead className="text-xs w-[16%] text-right">Debit (₦)</TableHead>
                    <TableHead className="text-xs w-[16%] text-right">Credit (₦)</TableHead>
                    <TableHead className="text-xs w-[19%]">Memo</TableHead>
                    <TableHead className="text-xs w-[5%]"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lines.map((line, i) => {
                    const balance = line.accountCode ? getAccountTotals(line.accountCode).balance : null;
                    return (
                      <TableRow key={i} className="group">
                        <TableCell className="p-1.5">
                          <Popover open={pickerOpen === i} onOpenChange={(o) => setPickerOpen(o ? i : null)}>
                            <PopoverTrigger asChild>
                              <Button
                                variant="outline"
                                role="combobox"
                                className="h-8 w-full justify-between border-dashed text-xs font-normal"
                              >
                                <span className="truncate">
                                  {line.accountCode ? `${line.accountCode} — ${line.accountName}` : "Search account…"}
                                </span>
                                <ChevronsUpDown className="ml-1 h-3 w-3 shrink-0 opacity-50" />
                              </Button>
                            </PopoverTrigger>
                            <PopoverContent
                              className="p-0 w-[320px]"
                              align="start"
                              onWheel={(e) => e.stopPropagation()}
                            >
                              <Command
                                filter={(value, search) =>
                                  value.toLowerCase().includes(search.toLowerCase()) ? 1 : 0
                                }
                              >
                                <CommandInput placeholder="Search by account number or name…" className="text-xs" />
                                <CommandList
                                  className="max-h-[300px] overflow-y-auto overscroll-contain"
                                  onWheel={(e) => e.stopPropagation()}
                                >
                                  <CommandEmpty className="py-4 text-center text-xs text-muted-foreground">
                                    No account found.
                                  </CommandEmpty>
                                  <CommandGroup>
                                    {allAccounts.map((a) => (
                                      <CommandItem
                                        key={a.code}
                                        value={`${a.code} ${a.name}`}
                                        className="text-xs"
                                        onSelect={() => {
                                          updateLine(i, "accountCode", a.code);
                                          setPickerOpen(null);
                                        }}
                                      >
                                        <span className="font-mono mr-2 text-muted-foreground">{a.code}</span>
                                        <span className="truncate">{a.name}</span>
                                      </CommandItem>
                                    ))}
                                  </CommandGroup>
                                </CommandList>
                              </Command>
                            </PopoverContent>
                          </Popover>
                        </TableCell>
                        <TableCell className="p-1.5 text-right text-xs font-mono text-muted-foreground">
                          {balance === null ? "—" : formatAmount(balance)}
                        </TableCell>
                        <TableCell className="p-1.5">
                          <Input type="number" className="h-8 text-xs text-right" value={line.debit || ""}
                            onChange={(e) => updateLine(i, "debit", e.target.value)} placeholder="0.00" min={0} step={0.01} />
                        </TableCell>
                        <TableCell className="p-1.5">
                          <Input type="number" className="h-8 text-xs text-right" value={line.credit || ""}
                            onChange={(e) => updateLine(i, "credit", e.target.value)} placeholder="0.00" min={0} step={0.01} />
                        </TableCell>
                        <TableCell className="p-1.5">
                          <Input className="h-8 text-xs border-dashed" value={line.memo || ""}
                            onChange={(e) => updateLine(i, "memo", e.target.value)} placeholder="Optional" />
                        </TableCell>
                        <TableCell className="p-1.5">
                          <Button variant="ghost" size="icon"
                            className="h-7 w-7 opacity-0 group-hover:opacity-100 text-destructive"
                            onClick={() => removeLine(i)} disabled={lines.length <= 2}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  <TableRow className="bg-muted/30 font-semibold border-t-2">
                    <TableCell colSpan={2} className="p-2 text-xs text-right">Totals</TableCell>
                    <TableCell className="p-2 text-xs text-right font-mono">{formatAmount(totalDebit)}</TableCell>
                    <TableCell className="p-2 text-xs text-right font-mono">{formatAmount(totalCredit)}</TableCell>
                    <TableCell colSpan={2} className="p-2">
                      {isBalanced ? (
                        <span className="flex items-center gap-1 text-xs text-primary">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Balanced
                        </span>
                      ) : totalDebit > 0 || totalCredit > 0 ? (
                        <span className="flex items-center gap-1 text-xs text-destructive">
                          <AlertCircle className="h-3.5 w-3.5" /> Off by {formatAmount(Math.abs(totalDebit - totalCredit))}
                        </span>
                      ) : null}
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>
            {!approverId && (
              <p className="text-[11px] text-muted-foreground">
                An approver must be selected before this journal can be submitted — journals cannot be sent to nobody.
              </p>
            )}
          </div>
        </div>

        <SheetFooter className="gap-2 sm:gap-0">
          <Button
            variant="outline"
            className="mr-auto"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          {isEditing && onDiscard && (
            <Button variant="ghost" className="text-destructive"
              onClick={() => { onDiscard(entry!); onOpenChange(false); }}>
              <Trash className="h-4 w-4 mr-1.5" /> Discard Draft
            </Button>
          )}
          <Button variant="outline" onClick={() => handleSubmit(true)} disabled={!baseValid}>
            <Save className="h-4 w-4 mr-1.5" /> {isEditing ? "Save Draft" : "Save as Draft"}
          </Button>
          <Button onClick={() => handleSubmit(false)} disabled={!canSubmitForApproval}
            className="bg-primary text-primary-foreground hover:bg-primary/90">
            <Send className="h-4 w-4 mr-1.5" /> Submit for Approval
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
