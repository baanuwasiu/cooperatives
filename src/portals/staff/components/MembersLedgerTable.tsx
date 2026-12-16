import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Table, TableHeader, TableBody, TableHead, TableRow, TableCell,
} from "@/shared/ui/table";
import {
  Pagination, PaginationContent, PaginationItem, PaginationPrevious, PaginationNext,
} from "@/shared/ui/pagination";
import { Button } from "@/shared/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { exportToCsv } from "@/shared/utils/exportCsv";
import { Download, ChevronUp, ChevronDown, UserX, Loader2, Trash2, LogOut } from "lucide-react";
import { listMembers, updateMemberStatus, MemberRow } from "@/shared/services/members";
import { toast } from "@/shared/hooks/use-toast";
import RemoveMemberDialog from "@/portals/staff/components/RemoveMemberDialog";
import MembershipExitSheet from "@/portals/staff/components/MembershipExitSheet";
import { useAuth } from "@/shared/AuthContext";

const PAGE_SIZE_OPTIONS = [10, 20];
const FILTER_INITIAL = { staff_id: "", fullName: "", status: "" };
type SortKey = "staff_id" | "full_name" | "email" | "phone" | "date_joined" | "status";

function formatMemberDate(value: string): string {
  if (!value) return "-";
  const parsed = new Date(value.includes("T") ? value : value.replace(" ", "T"));
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export default function MembersLedgerTable() {
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState(FILTER_INITIAL);
  const [sortKey, setSortKey] = useState<SortKey>("staff_id");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(PAGE_SIZE_OPTIONS[0]);
  const [removeMember, setRemoveMember] = useState<MemberRow | null>(null);
  const [exitMember, setExitMember] = useState<MemberRow | null>(null);
  const navigate = useNavigate();
  const { isAuditor } = useAuth();

  const reload = () => {
    setLoading(true);
    listMembers()
      .then(setMembers)
      .catch((e) => toast({ title: "Failed to load", description: e.message, variant: "destructive" }))
      .finally(() => setLoading(false));
  };
  useEffect(() => { reload(); }, []);

  const filtered = useMemo(() => members.filter((m) => (
    (!filters.staff_id || m.staff_id.toLowerCase().includes(filters.staff_id.toLowerCase())) &&
    (!filters.fullName || m.full_name.toLowerCase().includes(filters.fullName.toLowerCase())) &&
    (!filters.status || m.status === filters.status)
  )), [members, filters]);

  const sorted = useMemo(() => [...filtered].sort((a, b) => {
    const av = (a as any)[sortKey] ?? "";
    const bv = (b as any)[sortKey] ?? "";
    return sortDir === "asc" ? String(av).localeCompare(String(bv)) : String(bv).localeCompare(String(av));
  }), [filtered, sortKey, sortDir]);

  const pageCount = Math.ceil(sorted.length / pageSize);
  const paginated = sorted.slice((page - 1) * pageSize, page * pageSize);

  function handleSort(col: SortKey) {
    if (sortKey === col) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortKey(col); setSortDir("asc"); }
  }

  function handleExportCsv() {
    exportToCsv("members_ledger.csv", sorted.map((m) => ({
      staff_id: m.staff_id,
      name: m.full_name,
      correspondence_email: m.email,
      phone: m.phone,
      status: m.status,
      date_joined: m.date_joined,
    })));
  }


  async function handleSuspend(m: MemberRow) {
    try {
      await updateMemberStatus(m.id, "Suspended");
      toast({ title: "Member suspended" });
      reload();
    } catch (e: any) {
      toast({ title: "Failed", description: e.message, variant: "destructive" });
    }
  }

  return (
    <div>
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 w-full max-w-3xl">
          <div>
            <label className="block text-xs font-semibold text-muted-foreground mb-1">Staff ID</label>
            <input className="h-10 w-full rounded-md border border-input px-3 py-2 text-sm"
              value={filters.staff_id}
              onChange={(e) => setFilters((s) => ({ ...s, staff_id: e.target.value }))}
              placeholder="e.g. 0421" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-muted-foreground mb-1">Full Name</label>
            <input className="h-10 w-full rounded-md border border-input px-3 py-2 text-sm"
              value={filters.fullName}
              onChange={(e) => setFilters((s) => ({ ...s, fullName: e.target.value }))}
              placeholder="e.g. Mary" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-muted-foreground mb-1">Status</label>
            <Select
              value={filters.status || "all"}
              onValueChange={(value) => setFilters((s) => ({ ...s, status: value === "all" ? "" : value }))}
            >
              <SelectTrigger className="h-10 w-full">
                <SelectValue placeholder="All statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="Active">Active</SelectItem>
                <SelectItem value="Suspended">Suspended</SelectItem>
                <SelectItem value="Migrated">Migrated</SelectItem>
                <SelectItem value="Closed">Closed</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <Button size="sm" variant="outline" onClick={handleExportCsv}>
          <Download className="w-4 h-4 mr-2" /> Export CSV
        </Button>
      </div>
      <div className="overflow-x-auto bg-card rounded-xl border shadow">
        <Table>
          <TableHeader>
            <TableRow>
              {([
                ["staff_id", "Staff ID"],
                ["full_name", "Full Name"],
                ["email", "Correspondence Email"],
                ["phone", "Phone"],
                ["date_joined", "Date Joined"],
                ["status", "Status"],
                ["actions", ""],
              ] as const).map(([key, label]) => (
                <TableHead key={key} className="cursor-pointer select-none"
                  onClick={() => key !== "actions" && handleSort(key as SortKey)}>
                  <span className="flex items-center gap-1">
                    {label}
                    {sortKey === key && (sortDir === "asc"
                      ? <ChevronUp className="w-3 h-3" />
                      : <ChevronDown className="w-3 h-3" />)}
                  </span>
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && (
              <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                <Loader2 className="inline animate-spin mr-2" size={16} /> Loading…
              </TableCell></TableRow>
            )}
            {!loading && paginated.length === 0 && (
              <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                No members found.
              </TableCell></TableRow>
            )}
            {!loading && paginated.map((m) => (
              <TableRow key={m.id} className="hover:bg-accent/30 transition cursor-pointer"
                onClick={() => navigate(`/staff/ledgers/members/${m.id}`, { state: { memberName: m.full_name } })}>
                <TableCell className="font-mono">{m.staff_id}</TableCell>
                <TableCell>{m.full_name}</TableCell>
                <TableCell>{m.email ?? "—"}</TableCell>
                <TableCell>{m.phone ?? "—"}</TableCell>
                <TableCell>{formatMemberDate(m.date_joined)}</TableCell>
                <TableCell>
                  <span className={`px-2 py-1 rounded-full text-xs font-semibold inline-flex items-center gap-1 ${
                    m.status === "Active"
                      ? "bg-green-100 text-green-800"
                      : m.status === "Migrated"
                      ? "bg-blue-100 text-blue-800"
                      : m.status === "Pending"
                      ? "bg-amber-100 text-amber-800"
                      : m.status === "Closed"
                      ? "bg-slate-100 text-slate-700"
                      : "bg-red-100 text-red-700"
                  }`}>
                    {m.status !== "Active" && m.status !== "Pending" && m.status !== "Migrated" && <UserX className="w-3 h-3" />}
                    {m.status}
                  </span>
                </TableCell>
                <TableCell onClick={(e) => e.stopPropagation()}>
                  <div className="inline-flex items-center gap-1">
                    {!isAuditor && m.status === "Active" && (
                      <Button
                        variant="ghost" size="icon" className="h-8 w-8 text-amber-600 hover:text-amber-700"
                        title="Suspend" aria-label="Suspend"
                        onClick={() => handleSuspend(m)}
                      >
                        <UserX className="h-4 w-4" />
                      </Button>
                    )}
                    {!isAuditor && (m.status === "Active" || m.status === "Suspended") && (
                      <Button
                        variant="ghost" size="icon" className="h-8 w-8 text-slate-600 hover:bg-slate-100"
                        title="Clear membership" aria-label="Clear membership"
                        onClick={() => setExitMember(m)}
                      >
                        <LogOut className="h-4 w-4" />
                      </Button>
                    )}
                    {!isAuditor && (
                      <Button
                        variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive"
                        title="Remove permanently" aria-label="Remove"
                        onClick={() => setRemoveMember(m)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <div className="flex justify-between items-center mt-4 flex-col md:flex-row gap-2">
        <div>
          <span className="text-xs text-muted-foreground mr-2">Rows per page:</span>
          <select value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}
            className="border rounded px-2 py-1 text-xs">
            {PAGE_SIZE_OPTIONS.map((size) => <option key={size} value={size}>{size}</option>)}
          </select>
        </div>
        <Pagination>
          <PaginationContent>
            <PaginationItem>
              <PaginationPrevious onClick={() => setPage((p) => Math.max(1, p - 1))} aria-disabled={page === 1} />
            </PaginationItem>
            <PaginationItem>
              <span className="px-3 py-1 text-sm">{page} / {pageCount || 1}</span>
            </PaginationItem>
            <PaginationItem>
              <PaginationNext onClick={() => setPage((p) => Math.min(pageCount, p + 1))} aria-disabled={page === pageCount} />
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      </div>

      {removeMember && (
        <RemoveMemberDialog
          member={removeMember}
          open={!!removeMember}
          onOpenChange={(o) => !o && setRemoveMember(null)}
          onRemoved={() => { setRemoveMember(null); reload(); }}
        />
      )}

      {exitMember && (
        <MembershipExitSheet
          member={exitMember}
          open={!!exitMember}
          onOpenChange={(open) => !open && setExitMember(null)}
          onSubmitted={reload}
        />
      )}
    </div>
  );
}
