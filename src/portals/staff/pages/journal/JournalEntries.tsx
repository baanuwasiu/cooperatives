import { useEffect, useState, useMemo, useCallback } from "react";
import { useToast } from "@/shared/hooks/use-toast";
import { useAuth } from "@/shared/AuthContext";
import { formatAmount } from "@/shared/utils/formatAmount";
import type { JournalEntry } from "@/portals/staff/data/journalEntries";
import {
  listJournalEntries,
  createJournalEntry,
  updateJournalEntry,
  deleteJournalEntry,
} from "@/shared/services/journal";
import {
  journalSourceFromEntryNo,
  journalSourceLabel,
  journalSourceBadgeClass,
  JOURNAL_SOURCE_OPTIONS,
} from "@/shared/services/journalNumbering";
import NewJournalEntryDialog from "@/portals/staff/components/journal/NewJournalEntryDialog";
import JournalEntryDetailDialog from "@/portals/staff/components/journal/JournalEntryDetailDialog";
import { Button } from "@/shared/ui/button";
import {
  Pagination, PaginationContent, PaginationItem, PaginationNext, PaginationPrevious,
} from "@/shared/ui/pagination";
import { Input } from "@/shared/ui/input";
import { Badge } from "@/shared/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/ui/table";
import {
  Plus,
  Search,
  FileText,
  Clock,
  CheckCircle2,
  XCircle,
  Send,
  Filter,
  ArrowUpDown,
  Eye,
  RotateCcw,
  Loader2,
} from "lucide-react";

const STATUS_CONFIG: Record<
  string,
  { label: string; variant: "default" | "secondary" | "destructive" | "outline"; icon: any; color: string }
> = {
  draft: { label: "Draft", variant: "secondary", icon: FileText, color: "text-muted-foreground" },
  "pending-approval": { label: "Pending", variant: "outline", icon: Clock, color: "text-amber-600" },
  approved: { label: "Approved", variant: "default", icon: CheckCircle2, color: "text-primary" },
  rejected: { label: "Rejected", variant: "destructive", icon: XCircle, color: "text-destructive" },
  posted: { label: "Posted", variant: "default", icon: Send, color: "text-primary" },
};

const ALL_STATUSES: { value: string; label: string }[] = [
  { value: "all", label: "All Statuses" },
  { value: "draft", label: "Draft" },
  { value: "pending-approval", label: "Pending Approval" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "posted", label: "Posted" },
  { value: "reversed", label: "Reversed" },
];

export default function JournalEntries() {
  const { toast } = useToast();
  const { user, member, isAuditor } = useAuth();
  const actorId = user?.id ?? "";
  const actorName = member
    ? `${member.other_names ?? ""} ${member.surname ?? ""}`.trim()
    : user?.email ?? "User";

  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [showNewDialog, setShowNewDialog] = useState(false);
  const [editingDraft, setEditingDraft] = useState<JournalEntry | null>(null);
  const [selectedEntry, setSelectedEntry] = useState<JournalEntry | null>(null);
  const [sortField, setSortField] = useState<"date" | "amount">("date");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 10;

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setEntries(await listJournalEntries());
    } catch (e) {
      toast({ title: "Failed to load journal", description: (e as Error).message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // When the detail dialog updates, refresh it from latest entries list
  useEffect(() => {
    if (!selectedEntry) return;
    const fresh = entries.find((e) => e.id === selectedEntry.id);
    if (fresh && fresh !== selectedEntry) setSelectedEntry(fresh);
  }, [entries, selectedEntry]);

  const filteredEntries = useMemo(() => {
    let result = entries;
    if (statusFilter === "reversed") {
      result = result.filter((e) => e.rolledBack);
    } else if (statusFilter !== "all") {
      result = result.filter((e) => e.status === statusFilter);
    }
    if (typeFilter !== "all")
      result = result.filter((e) => journalSourceFromEntryNo(e.reference) === typeFilter);
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      result = result.filter(
        (e) =>
          e.reference.toLowerCase().includes(q) ||
          e.description.toLowerCase().includes(q) ||
          e.createdByName.toLowerCase().includes(q) ||
          e.lines.some((l) => l.accountName.toLowerCase().includes(q) || l.accountCode.includes(q))
      );
    }
    result = [...result].sort((a, b) => {
      if (sortField === "date") {
        return sortDir === "desc" ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date);
      }
      return sortDir === "desc" ? b.totalDebit - a.totalDebit : a.totalDebit - b.totalDebit;
    });
    return result;
  }, [entries, searchTerm, statusFilter, typeFilter, sortField, sortDir]);

  useEffect(() => {
    setPage(1);
  }, [searchTerm, statusFilter, typeFilter, sortField, sortDir, entries.length]);

  const totalPages = Math.max(1, Math.ceil(filteredEntries.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedEntries = filteredEntries.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const toggleSort = (field: "date" | "amount") => {
    if (sortField === field) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortField(field); setSortDir("desc"); }
  };

  const handleDiscardDraft = async (entry: JournalEntry) => {
    try {
      await deleteJournalEntry(entry.id);
      toast({ title: "Draft Discarded", description: `${entry.reference} has been deleted.` });
      await refresh();
    } catch (e) {
      toast({ title: "Failed to discard draft", description: (e as Error).message, variant: "destructive" });
    }
  };

  const handleNewEntry = async (data: any) => {
    try {
      if (data.id) {
        await updateJournalEntry({
          entryId: data.id,
          date: data.date,
          description: data.description,
          lines: data.lines,
          status: data.status,
          approverId: data.approverId,
          actorId,
          actorName,
        });
        toast({
          title: data.status === "draft" ? "Draft Updated" : "Entry Submitted",
          description: data.status === "draft" ? "Journal draft saved." : "Journal submitted for approval.",
        });
        await refresh();
        return;
      }
      await createJournalEntry({
        date: data.date,
        reference: data.reference,
        description: data.description,
        lines: data.lines,
        status: data.status,
        notes: data.notes,
        approverId: data.approverId,
        actorId,
        actorName,
      });
      toast({
        title: data.status === "draft" ? "Draft Saved" : "Entry Submitted",
        description: data.status === "draft" ? "Journal saved as draft." : "Journal submitted for approval.",
      });
      await refresh();
    } catch (e) {
      toast({ title: "Failed to create entry", description: (e as Error).message, variant: "destructive" });
    }
  };

  const stats = useMemo(() => {
    const drafts = entries.filter((e) => e.status === "draft").length;
    const pending = entries.filter((e) => e.status === "pending-approval").length;
    const posted = entries.filter((e) => e.status === "posted" && !e.rolledBack).length;
    const totalPosted = entries
      .filter((e) => e.status === "posted" && !e.rolledBack && !e.originalRef)
      .reduce((s, e) => s + e.totalDebit, 0);
    return { drafts, pending, posted, totalPosted };
  }, [entries]);

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Journal Entries</h1>
          <p className="text-sm text-muted-foreground">
            Record, review, and manage double-entry journal transactions.
          </p>
        </div>
        {!isAuditor && (
          <Button
            onClick={() => setShowNewDialog(true)}
            className="gap-1.5 bg-primary text-primary-foreground hover:bg-primary/90 shrink-0"
          >
            <Plus className="h-4 w-4" />
            New Entry
          </Button>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-lg border bg-card p-3 space-y-1">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Drafts</p>
          <p className="text-2xl font-bold text-foreground">{stats.drafts}</p>
        </div>
        <div className="rounded-lg border bg-card p-3 space-y-1">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Pending</p>
          <p className="text-2xl font-bold text-amber-600">{stats.pending}</p>
        </div>
        <div className="rounded-lg border bg-card p-3 space-y-1">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Posted</p>
          <p className="text-2xl font-bold text-primary">{stats.posted}</p>
        </div>
        <div className="rounded-lg border bg-card p-3 space-y-1">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Total Posted</p>
          <p className="text-lg font-bold font-mono text-foreground">₦{formatAmount(stats.totalPosted)}</p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by reference, description, or account…"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9 h-9 text-sm"
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-full sm:w-44 h-9">
            <Filter className="h-3.5 w-3.5 mr-1.5 text-muted-foreground" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ALL_STATUSES.map((s) => (
              <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger className="w-full sm:w-44 h-9">
            <Filter className="h-3.5 w-3.5 mr-1.5 text-muted-foreground" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Types</SelectItem>
            {JOURNAL_SOURCE_OPTIONS.map((s) => (
              <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="rounded-lg border overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50">
              <TableHead className="text-xs w-[10%]">
                <button onClick={() => toggleSort("date")} className="flex items-center gap-1 hover:text-foreground transition-colors">
                  Date <ArrowUpDown className="h-3 w-3" />
                </button>
              </TableHead>
              <TableHead className="text-xs w-[12%]">Reference</TableHead>
              <TableHead className="text-xs w-[22%]">Description</TableHead>
              <TableHead className="text-xs w-[12%] text-right">
                <button onClick={() => toggleSort("amount")} className="flex items-center gap-1 ml-auto hover:text-foreground transition-colors">
                  Amount <ArrowUpDown className="h-3 w-3" />
                </button>
              </TableHead>
              <TableHead className="text-xs w-[10%]">Status</TableHead>
              <TableHead className="text-xs w-[14%]">Created By</TableHead>
              <TableHead className="text-xs w-[14%]">Approved By</TableHead>
              <TableHead className="text-xs w-[6%]"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={8} className="h-32 text-center">
                  <Loader2 className="h-5 w-5 animate-spin mx-auto text-muted-foreground" />
                </TableCell>
              </TableRow>
            ) : filteredEntries.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="h-32 text-center text-muted-foreground">
                  <div className="flex flex-col items-center gap-2">
                    <FileText className="h-8 w-8 text-muted-foreground/40" />
                    <p className="text-sm">No journal entries found</p>
                    {!isAuditor && (
                      <Button variant="outline" size="sm" onClick={() => setShowNewDialog(true)} className="gap-1">
                        <Plus className="h-3.5 w-3.5" /> Create one
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              pagedEntries.map((entry) => {
                const si = STATUS_CONFIG[entry.status] || STATUS_CONFIG.draft;
                const SIcon = si.icon;
                return (
                  <TableRow
                    key={entry.id}
                    className={`cursor-pointer hover:bg-muted/40 transition-colors ${entry.rolledBack ? "opacity-50" : ""}`}
                    onClick={() =>
                      entry.status === "draft" && !isAuditor
                        ? setEditingDraft(entry)
                        : setSelectedEntry(entry)
                    }
                  >
                    <TableCell className="text-xs font-mono">{entry.date}</TableCell>
                    <TableCell className="text-xs font-mono font-medium">
                      <span className="block">{entry.reference}</span>
                      <span
                        className={`mt-0.5 inline-block rounded px-1.5 py-0.5 text-[9px] font-sans font-medium uppercase tracking-wide ${journalSourceBadgeClass(entry.reference)}`}
                      >
                        {journalSourceLabel(entry.reference)}
                      </span>
                    </TableCell>
                    <TableCell className="text-xs">
                      <span className={`line-clamp-1 ${entry.rolledBack ? "line-through" : ""}`}>{entry.description}</span>
                      <span className="text-[10px] text-muted-foreground block mt-0.5">
                        {entry.lines.length} line{entry.lines.length > 1 ? "s" : ""}
                        {entry.assignedToName && ` • → ${entry.assignedToName.split(" ")[0]}`}
                      </span>
                    </TableCell>
                    <TableCell className="text-xs text-right font-mono font-medium">
                      ₦{formatAmount(entry.totalDebit)}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <Badge variant={si.variant} className="gap-1 text-[10px] px-1.5 py-0.5">
                          <SIcon className="h-2.5 w-2.5" />
                          {si.label}
                        </Badge>
                        {entry.rolledBack && <RotateCcw className="h-3 w-3 text-destructive" />}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      <span className="block truncate">{entry.createdByName}</span>
                      {entry.createdDate && (
                        <span className="text-[10px] opacity-70 block">{entry.createdDate}</span>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {entry.approvedByName ? (
                        <>
                          <span className="block truncate">{entry.approvedByName}</span>
                          {entry.approvedDate && (
                            <span className="text-[10px] opacity-70 block">{entry.approvedDate}</span>
                          )}
                        </>
                      ) : (
                        <span className="opacity-60">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Button variant="ghost" size="icon" className="h-7 w-7">
                        <Eye className="h-3.5 w-3.5" />
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      <div className="flex flex-col items-center justify-between gap-2 sm:flex-row">
        <p className="text-xs text-muted-foreground">
          Showing {filteredEntries.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filteredEntries.length)} of {filteredEntries.length} filtered ({entries.length} total)
        </p>
        <Pagination className="mx-0 w-auto">
          <PaginationContent>
            <PaginationItem>
              <PaginationPrevious
                onClick={() => setPage((v) => Math.max(1, v - 1))}
                className={safePage === 1 ? "pointer-events-none opacity-50" : "cursor-pointer"}
              />
            </PaginationItem>
            <PaginationItem><span className="px-3 text-xs text-muted-foreground">{safePage} / {totalPages}</span></PaginationItem>
            <PaginationItem>
              <PaginationNext
                onClick={() => setPage((v) => Math.min(totalPages, v + 1))}
                className={safePage === totalPages ? "pointer-events-none opacity-50" : "cursor-pointer"}
              />
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      </div>

      <NewJournalEntryDialog
        open={showNewDialog}
        onOpenChange={setShowNewDialog}
        onSubmit={handleNewEntry}
      />
      <NewJournalEntryDialog
        open={!!editingDraft}
        onOpenChange={(o) => !o && setEditingDraft(null)}
        entry={editingDraft}
        onDiscard={handleDiscardDraft}
        onSubmit={handleNewEntry}
      />
      <JournalEntryDetailDialog
        entry={selectedEntry}
        open={!!selectedEntry}
        onOpenChange={(open) => !open && setSelectedEntry(null)}
        onChanged={refresh}
      />
    </div>
  );
}
