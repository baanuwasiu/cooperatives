import { useEffect, useMemo, useState } from "react";
import { Input } from "@/shared/ui/input";
import DatePicker from "@/shared/ui/date-picker";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/shared/ui/table";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/shared/ui/select";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/shared/ui/dialog";
import {
  Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle,
} from "@/shared/ui/sheet";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";
import { Label } from "@/shared/ui/label";
import {
  Search, Plus, MoreHorizontal, ShieldCheck, ShieldOff, KeyRound,
  ChevronLeft, ChevronRight, Trash2, Loader2, UserPlus, Copy,
} from "lucide-react";
import { toast } from "@/shared/hooks/use-toast";
import { useAuth } from "@/shared/AuthContext";
import {
  listSystemUsers,
  listAssignableMembers,
  assignRole,
  revokeRole,
  setMemberStatus,
  sendPasswordResetEmail,
  createExternalAuditor,
  APP_ROLES,
  ROLE_LABEL,
  type AppRole,
  type SystemUserRow,
} from "@/shared/services/systemUsers";

const ROWS_PER_PAGE = 8;

const statusVariant = (s: SystemUserRow["status"]) => {
  if (s === "Active") return "default" as const;
  if (s === "Suspended") return "destructive" as const;
  return "secondary" as const;
};

type AssignableMember = Awaited<ReturnType<typeof listAssignableMembers>>[number];

type Confirm =
  | { kind: "suspend" | "activate"; user: SystemUserRow }
  | { kind: "resetPassword"; user: SystemUserRow }
  | { kind: "revoke"; user: SystemUserRow }
  | null;

export default function UserProfiles() {
  const { user: currentUser, roles } = useAuth();
  const canManageAuditors = roles.includes("super_admin") || roles.includes("admin")
    || Boolean((currentUser as any)?.is_superuser);
  const [users, setUsers] = useState<SystemUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);

  // Assign-role sheet
  const [createOpen, setCreateOpen] = useState(false);
  const [assignable, setAssignable] = useState<AssignableMember[]>([]);
  const [loadingAssignable, setLoadingAssignable] = useState(false);
  const [selectedRole, setSelectedRole] = useState<AppRole>("admin");
  const [selectedMemberUserId, setSelectedMemberUserId] = useState("");
  const [submittingAssign, setSubmittingAssign] = useState(false);

  // Confirm action
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // External auditor sheet
  const [auditorOpen, setAuditorOpen] = useState(false);
  const [auditorForm, setAuditorForm] = useState({ fullName: "", email: "", password: "", expiresAt: "" });
  const [auditorBusy, setAuditorBusy] = useState(false);
  const [auditorResult, setAuditorResult] = useState<{ email: string; password: string; expiresAt: string; fullName: string } | null>(null);

  const reload = async () => {
    setLoading(true);
    try {
      setUsers(await listSystemUsers());
    } catch (e: any) {
      toast({ title: "Failed to load users", description: e?.message ?? String(e), variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { reload(); }, []);

  const openCreate = async () => {
    setCreateOpen(true);
    setLoadingAssignable(true);
    try {
      setAssignable(await listAssignableMembers());
    } catch (e: any) {
      toast({ title: "Could not load members", description: e?.message ?? String(e), variant: "destructive" });
    } finally {
      setLoadingAssignable(false);
    }
  };

  const resetCreateForm = () => {
    setSelectedRole("admin");
    setSelectedMemberUserId("");
  };

  const filtered = useMemo(() => {
    return users.filter((u) => {
      const q = search.toLowerCase();
      const matchesSearch =
        !q ||
        u.firstName.toLowerCase().includes(q) ||
        u.lastName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.staffId?.toLowerCase().includes(q) ?? false);
      const matchesRole = roleFilter === "all" || u.role === roleFilter;
      const matchesStatus = statusFilter === "all" || u.status === statusFilter;
      return matchesSearch && matchesRole && matchesStatus;
    });
  }, [users, search, roleFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / ROWS_PER_PAGE));
  const paginated = filtered.slice((page - 1) * ROWS_PER_PAGE, page * ROWS_PER_PAGE);

  const handleAssign = async () => {
    if (!selectedMemberUserId) return;
    setSubmittingAssign(true);
    try {
      await assignRole(selectedMemberUserId, selectedRole);
      const m = assignable.find((a) => a.userId === selectedMemberUserId);
      toast({
        title: "Role assigned",
        description: `${m?.fullName ?? "User"} is now ${ROLE_LABEL[selectedRole]}.`,
      });
      setCreateOpen(false);
      resetCreateForm();
      await reload();
    } catch (e: any) {
      const m = assignable.find((a) => a.userId === selectedMemberUserId);
      const staffLabel = m?.staffId ? `Staff ID ${m.staffId}` : "selected user";
      const roleLabel = ROLE_LABEL[selectedRole];
      const raw = (e?.message ?? String(e)) as string;
      const isRls =
        /row-level security|row level security|violates.*policy|permission denied/i.test(raw);
      const description = isRls
        ? `You don't have permission to assign the "${roleLabel}" role to ${staffLabel}. Only an Administrator or Super Admin can assign roles. (RLS blocked the request.)`
        : `Could not assign "${roleLabel}" to ${staffLabel}: ${raw}`;
      toast({ title: "Assign failed", description, variant: "destructive" });
    } finally {
      setSubmittingAssign(false);
    }
  };

  const handleConfirm = async () => {
    if (!confirm) return;
    setConfirmBusy(true);
    try {
      if (confirm.kind === "suspend" || confirm.kind === "activate") {
        if (!confirm.user.memberId) throw new Error("This user has no linked member record.");
        await setMemberStatus(
          confirm.user.memberId,
          confirm.kind === "suspend" ? "Suspended" : "Active",
        );
        toast({
          title: confirm.kind === "suspend" ? "User suspended" : "User reactivated",
          description: `${confirm.user.firstName} ${confirm.user.lastName}`,
        });
      } else if (confirm.kind === "resetPassword") {
        if (!confirm.user.email || confirm.user.email === "—")
          throw new Error("No email on file for this user.");
        await sendPasswordResetEmail(confirm.user.email);
        toast({
          title: "Reset link sent",
          description: `Password reset link sent to ${confirm.user.email}.`,
        });
      } else if (confirm.kind === "revoke") {
        await revokeRole(confirm.user.id);
        toast({
          title: "Role revoked",
          description: `${confirm.user.firstName} ${confirm.user.lastName} no longer has ${ROLE_LABEL[confirm.user.role]} access.`,
        });
      }
      setConfirm(null);
      await reload();
    } catch (e: any) {
      toast({ title: "Action failed", description: e?.message ?? String(e), variant: "destructive" });
    } finally {
      setConfirmBusy(false);
    }
  };

  return (
    <>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-foreground">User Profiles</h1>
            <p className="text-muted-foreground text-sm">
              Manage system role assignments. Members are created via the registration approval flow.
              The Super Admin account is managed from the server console.
            </p>
          </div>
          {canManageAuditors && (
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => { setAuditorResult(null); setAuditorForm({ fullName: "", email: "", password: "", expiresAt: "" }); setAuditorOpen(true); }}>
                <UserPlus className="h-4 w-4 mr-1" /> New External Auditor
              </Button>
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4 mr-1" /> Assign Role
              </Button>
            </div>
          )}
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search by name, email, staff ID…"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              className="pl-9"
            />
          </div>
          <Select value={roleFilter} onValueChange={(v) => { setRoleFilter(v); setPage(1); }}>
            <SelectTrigger className="w-[180px]"><SelectValue placeholder="All Roles" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Roles</SelectItem>
              {APP_ROLES.filter((r) => r.value !== "super_admin").map((r) => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v); setPage(1); }}>
            <SelectTrigger className="w-[160px]"><SelectValue placeholder="All Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Status</SelectItem>
              <SelectItem value="Active">Active</SelectItem>
              <SelectItem value="Suspended">Suspended</SelectItem>
              <SelectItem value="Closed">Closed</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Table */}
        <div className="border rounded-lg">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Staff ID</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Granted</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                    <Loader2 className="inline animate-spin mr-2 h-4 w-4" /> Loading…
                  </TableCell>
                </TableRow>
              ) : paginated.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                    No users found.
                  </TableCell>
                </TableRow>
              ) : paginated.map((u) => (
                <TableRow key={u.id}>
                  <TableCell className="font-mono text-xs">{u.staffId ?? "—"}</TableCell>
                  <TableCell className="font-medium">{u.firstName} {u.lastName}</TableCell>
                  <TableCell className="text-muted-foreground">{u.email}</TableCell>
                  <TableCell>{ROLE_LABEL[u.role]}</TableCell>
                  <TableCell><Badge variant={statusVariant(u.status)}>{u.status}</Badge></TableCell>
                  <TableCell className="text-muted-foreground text-xs">
                    {u.grantedAt ? new Date(u.grantedAt).toLocaleDateString() : "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon"><MoreHorizontal className="h-4 w-4" /></Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {u.memberId && u.status === "Active" && (
                          <DropdownMenuItem onClick={() => setConfirm({ kind: "suspend", user: u })}>
                            <ShieldOff className="h-4 w-4 mr-2" /> Suspend
                          </DropdownMenuItem>
                        )}
                        {u.memberId && u.status === "Suspended" && (
                          <DropdownMenuItem onClick={() => setConfirm({ kind: "activate", user: u })}>
                            <ShieldCheck className="h-4 w-4 mr-2" /> Activate
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem onClick={() => setConfirm({ kind: "resetPassword", user: u })}>
                          <KeyRound className="h-4 w-4 mr-2" /> Reset Password
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          className="text-destructive focus:text-destructive"
                          onClick={() => setConfirm({ kind: "revoke", user: u })}
                        >
                          <Trash2 className="h-4 w-4 mr-2" /> Revoke Role
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>Showing {paginated.length} of {filtered.length} users</span>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span>Page {page} of {totalPages}</span>
            <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      {/* Assign Role Sheet */}
      <Sheet open={createOpen} onOpenChange={(v) => { if (!v) resetCreateForm(); setCreateOpen(v); }}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md" onInteractOutside={(event) => event.preventDefault()} onEscapeKeyDown={(event) => event.preventDefault()}>
          <SheetHeader>
            <SheetTitle>Assign Role</SheetTitle>
            <SheetDescription>
              Grant system access to an existing member with a registered login.
            </SheetDescription>
          </SheetHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Role</Label>
              <Select value={selectedRole} onValueChange={(v) => setSelectedRole(v as AppRole)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {APP_ROLES.filter((r) => r.value !== "external_auditor" && r.value !== "super_admin").map((r) => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}
                </SelectContent>
              </Select>
              {selectedRole === "auditor" && (
                <p className="text-xs text-muted-foreground">Auditors have read-only access to all records.</p>
              )}
            </div>

            <div className="space-y-2">
              <Label>Member</Label>
              <Select value={selectedMemberUserId} onValueChange={setSelectedMemberUserId}>
                <SelectTrigger>
                  <SelectValue placeholder={loadingAssignable ? "Loading…" : "Choose a member…"} />
                </SelectTrigger>
                <SelectContent>
                  {!loadingAssignable && assignable.length === 0 ? (
                    <SelectItem value="none" disabled>No assignable members</SelectItem>
                  ) : (
                    assignable.map((m) => (
                      <SelectItem key={m.userId} value={m.userId}>
                        {m.staffId} — {m.fullName}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
              {selectedMemberUserId && (
                <p className="text-xs text-muted-foreground">
                  {assignable.find((a) => a.userId === selectedMemberUserId)?.email}
                </p>
              )}
            </div>
          </div>
          <SheetFooter className="mt-6 gap-2 pt-2">
            <Button variant="outline" onClick={() => { resetCreateForm(); setCreateOpen(false); }}>Cancel</Button>
            <Button onClick={handleAssign} disabled={!selectedMemberUserId || submittingAssign}>
              {submittingAssign ? "Assigning…" : "Assign Role"}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {/* Confirm Action Dialog */}
      <Dialog open={!!confirm} onOpenChange={(v) => { if (!v) setConfirm(null); }}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {confirm?.kind === "suspend" && "Suspend User"}
              {confirm?.kind === "activate" && "Activate User"}
              {confirm?.kind === "resetPassword" && "Reset Password"}
              {confirm?.kind === "revoke" && "Revoke Role"}
            </DialogTitle>
            <DialogDescription>
              {confirm?.kind === "suspend" &&
                `Suspend ${confirm.user.firstName} ${confirm.user.lastName}? They will lose system access.`}
              {confirm?.kind === "activate" &&
                `Re-activate ${confirm.user.firstName} ${confirm.user.lastName}?`}
              {confirm?.kind === "resetPassword" &&
                `Send a password reset link to ${confirm.user.email}?`}
              {confirm?.kind === "revoke" &&
                `Revoke the ${ROLE_LABEL[confirm.user.role]} role from ${confirm.user.firstName} ${confirm.user.lastName}?`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirm(null)} disabled={confirmBusy}>Cancel</Button>
            <Button
              variant={confirm?.kind === "suspend" || confirm?.kind === "revoke" ? "destructive" : "default"}
              onClick={handleConfirm}
              disabled={confirmBusy}
            >
              {confirmBusy ? "Working…" : "Confirm"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* External Auditor Sheet */}
      <Sheet open={auditorOpen} onOpenChange={(v) => { if (!v) { setAuditorOpen(false); setAuditorResult(null); } }}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md" onInteractOutside={(event) => event.preventDefault()} onEscapeKeyDown={(event) => event.preventDefault()}>
          <SheetHeader>
            <SheetTitle>New External Auditor</SheetTitle>
            <SheetDescription>
              Provision a temporary read-only login for an outside auditor. Share
              the credentials manually — they are not stored in plain text after
              this sheet closes.
            </SheetDescription>
          </SheetHeader>

          {auditorResult ? (
            <div className="space-y-3">
              <div className="rounded-lg border p-3 bg-muted/40 space-y-1 text-sm">
                <div><span className="text-muted-foreground">Name:</span> {auditorResult.fullName}</div>
                <div className="flex items-center gap-2">
                  <span className="text-muted-foreground">Email:</span>
                  <code className="font-mono">{auditorResult.email}</code>
                  <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => { navigator.clipboard.writeText(auditorResult.email); toast({ title: "Email copied" }); }}>
                    <Copy className="h-3 w-3" />
                  </Button>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-muted-foreground">Password:</span>
                  <code className="font-mono">{auditorResult.password}</code>
                  <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => { navigator.clipboard.writeText(auditorResult.password); toast({ title: "Password copied" }); }}>
                    <Copy className="h-3 w-3" />
                  </Button>
                </div>
                <div><span className="text-muted-foreground">Expires:</span> {new Date(auditorResult.expiresAt).toLocaleDateString()}</div>
              </div>
              <p className="text-xs text-muted-foreground">
                Copy and share now — you will not see this password again.
              </p>
              <SheetFooter className="mt-5 gap-2 pt-4">
                <Button onClick={() => { setAuditorOpen(false); setAuditorResult(null); reload(); }}>Done</Button>
              </SheetFooter>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label>Full name</Label>
                <Input value={auditorForm.fullName} onChange={(e) => setAuditorForm({ ...auditorForm, fullName: e.target.value })} placeholder="e.g. Ahmed Ibrahim" />
              </div>
              <div className="space-y-1.5">
                <Label>Email</Label>
                <Input type="email" value={auditorForm.email} onChange={(e) => setAuditorForm({ ...auditorForm, email: e.target.value })} placeholder="auditor@firm.com" />
              </div>
              <div className="space-y-1.5">
                <Label>Temporary password (min 8 chars)</Label>
                <div className="flex gap-2">
                  <Input value={auditorForm.password} onChange={(e) => setAuditorForm({ ...auditorForm, password: e.target.value })} />
                  <Button type="button" variant="outline" onClick={() => {
                    const rnd = Array.from(crypto.getRandomValues(new Uint8Array(9)))
                      .map((b) => "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789"[b % 55]).join("");
                    setAuditorForm((f) => ({ ...f, password: `Aud-${rnd}` }));
                  }}>Generate</Button>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Access expires on</Label>
                <DatePicker value={auditorForm.expiresAt} onChange={(value) => setAuditorForm({ ...auditorForm, expiresAt: value })} />
                <p className="text-xs text-muted-foreground">After this date the auditor should be revoked from the table above.</p>
              </div>
              <SheetFooter className="mt-5 gap-2 pt-4">
                <Button variant="outline" onClick={() => setAuditorOpen(false)} disabled={auditorBusy}>Cancel</Button>
                <Button
                  disabled={auditorBusy || !auditorForm.fullName || !auditorForm.email || !auditorForm.password || !auditorForm.expiresAt}
                  onClick={async () => {
                    setAuditorBusy(true);
                    try {
                      const res = await createExternalAuditor({
                        fullName: auditorForm.fullName.trim(),
                        email: auditorForm.email.trim(),
                        password: auditorForm.password,
                        expiresAt: new Date(auditorForm.expiresAt).toISOString(),
                      });
                      setAuditorResult({ ...res, fullName: auditorForm.fullName.trim() });
                      toast({ title: "External Auditor created" });
                    } catch (e: any) {
                      toast({ title: "Failed", description: e?.message ?? String(e), variant: "destructive" });
                    } finally {
                      setAuditorBusy(false);
                    }
                  }}
                >
                  {auditorBusy ? "Creating…" : "Create"}
                </Button>
              </SheetFooter>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}
