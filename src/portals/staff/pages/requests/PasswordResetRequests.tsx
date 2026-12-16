import { useCallback, useEffect, useMemo, useState } from "react";
import {
  listPasswordResetRequests,
  rejectPasswordResetRequest,
  type PasswordResetRequestRow,
  resetPasswordForRequest,
} from "@/shared/services/requests";
import { useAuth } from "@/shared/AuthContext";
import { useActivity } from "@/portals/staff/context/ActivityContext";
import { useToast } from "@/shared/hooks/use-toast";
import { supabase } from "@/shared/integrations/supabase/client";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/shared/ui/table";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/shared/ui/dialog";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Badge } from "@/shared/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/shared/ui/select";
import { KeyRound, XCircle, Search } from "lucide-react";

type StatusFilter = "Pending" | "Approved" | "Rejected" | "All";

function StatusBadge({ status }: { status: string }) {
  switch (status) {
    case "Pending":
      return <Badge variant="outline" className="border-yellow-500 text-yellow-600 bg-yellow-50">Pending</Badge>;
    case "Approved":
      return <Badge variant="outline" className="border-green-600 text-green-700 bg-green-50">Reset</Badge>;
    case "Rejected":
      return <Badge variant="outline" className="border-destructive text-destructive bg-destructive/5">Rejected</Badge>;
    default:
      return <Badge variant="outline">{status}</Badge>;
  }
}

export default function PasswordResetRequests() {
  const { toast } = useToast();
  const { user } = useAuth();
  const { triggerRefresh } = useActivity();
  const [rows, setRows] = useState<PasswordResetRequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("Pending");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<PasswordResetRequestRow | null>(null);
  const [action, setAction] = useState<"reset" | "reject" | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await listPasswordResetRequests());
    } catch (e) {
      toast({ title: "Failed to load", description: (e as Error).message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => { void refresh(); }, [refresh]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (statusFilter !== "All" && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        (r.payload.fullName ?? "").toLowerCase().includes(q) ||
        (r.payload.staffId ?? "").toLowerCase().includes(q) ||
        (r.payload.phone ?? "").toLowerCase().includes(q)
      );
    });
  }, [rows, statusFilter, search]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Password Reset Requests</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Members who have verified their Staff ID and telephone from the login screen appear here.
          Use the reset action to set a new password and share it with them securely.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Search by name, staff ID or phone…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as StatusFilter)}>
          <SelectTrigger className="w-[160px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="Pending">Pending</SelectItem>
            <SelectItem value="Approved">Reset</SelectItem>
            <SelectItem value="Rejected">Rejected</SelectItem>
            <SelectItem value="All">All</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="border rounded-md">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Member</TableHead>
              <TableHead>Staff ID</TableHead>
              <TableHead>Phone</TableHead>
              <TableHead>Requested</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">Loading…</TableCell></TableRow>
            ) : filtered.length === 0 ? (
              <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">No requests.</TableCell></TableRow>
            ) : filtered.map((r) => (
              <TableRow key={r.id}>
                <TableCell className="font-medium">{r.payload.fullName || "—"}</TableCell>
                <TableCell className="font-mono">{r.payload.staffId}</TableCell>
                <TableCell className="font-mono">{r.payload.phone}</TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {new Date(r.createdAt).toLocaleString()}
                </TableCell>
                <TableCell><StatusBadge status={r.status} /></TableCell>
                <TableCell className="text-right space-x-1">
                  {r.status === "Pending" && r.memberId && (
                    <>
                      <Button size="sm" variant="default" onClick={() => { setSelected(r); setAction("reset"); }}>
                        <KeyRound className="h-4 w-4 mr-1" /> Reset
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => { setSelected(r); setAction("reject"); }}>
                        <XCircle className="h-4 w-4 mr-1" /> Reject
                      </Button>
                    </>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {selected && action === "reset" && (
        <ResetDialog
          request={selected}
          onClose={() => { setSelected(null); setAction(null); }}
          onDone={() => { setSelected(null); setAction(null); void refresh(); triggerRefresh(); }}
        />
      )}
      {selected && action === "reject" && (
        <RejectDialog
          request={selected}
          onClose={() => { setSelected(null); setAction(null); }}
          onDone={() => { setSelected(null); setAction(null); void refresh(); triggerRefresh(); }}
        />
      )}
    </div>
  );
}

function ResetDialog({
  request, onClose, onDone,
}: { request: PasswordResetRequestRow; onClose: () => void; onDone: () => void }) {
  const { toast } = useToast();
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pw.length < 8) return toast({ title: "Password must be at least 8 characters", variant: "destructive" });
    if (pw !== pw2) return toast({ title: "Passwords do not match", variant: "destructive" });
    setBusy(true);
    try {
      await resetPasswordForRequest(request.id, pw);
      toast({ title: "Password reset", description: `Share the new password with ${request.payload.fullName} securely.` });
      onDone();
    } catch (e) {
      toast({ title: "Reset failed", description: (e as Error).message, variant: "destructive" });
    } finally { setBusy(false); }
  }

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Reset Member Password</DialogTitle>
          <DialogDescription>
            {request.payload.fullName} · <span className="font-mono">{request.payload.staffId}</span>
            <br />Set a new password (min. 8 characters). Communicate it to the member securely.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <div className="space-y-1.5">
            <Label>New Password</Label>
            <Input type="text" value={pw} onChange={(e) => setPw(e.target.value)} maxLength={128} />
          </div>
          <div className="space-y-1.5">
            <Label>Confirm Password</Label>
            <Input type="text" value={pw2} onChange={(e) => setPw2(e.target.value)} maxLength={128} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? "Resetting…" : "Reset Password"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function RejectDialog({
  request, onClose, onDone,
}: { request: PasswordResetRequestRow; onClose: () => void; onDone: () => void }) {
  const { toast } = useToast();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    try {
      await rejectPasswordResetRequest(request.id, reason || "Rejected by admin");
      toast({ title: "Request rejected" });
      onDone();
    } catch (e) {
      toast({ title: "Failed", description: (e as Error).message, variant: "destructive" });
    } finally { setBusy(false); }
  }

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Reject Reset Request</DialogTitle>
          <DialogDescription>
            {request.payload.fullName} · <span className="font-mono">{request.payload.staffId}</span>
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label>Reason (optional)</Label>
          <Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} />
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="button" variant="destructive" onClick={submit} disabled={busy}>
            {busy ? "Rejecting…" : "Reject Request"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
