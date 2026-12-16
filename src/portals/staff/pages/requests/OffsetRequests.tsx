import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRightLeft, CheckCircle2, Eye, Loader2, XCircle } from "lucide-react";
import { Card, CardContent } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import { Textarea } from "@/shared/ui/textarea";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/shared/ui/table";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/shared/ui/dialog";
import { formatAmount } from "@/shared/utils/formatAmount";
import { toast } from "sonner";
import {
  approveOffsetRequest,
  listOffsetRequests,
  rejectOffsetRequest,
  type OffsetRequestRow,
} from "@/shared/services/offsetRequests";

function cleanName(value?: string | null) {
  if (!value) return "—";
  const parts = value.split(/[—–]/);
  return (parts.length > 1 ? parts[parts.length - 1] : value).trim();
}

function StatusBadge({ status }: { status: string }) {
  if (status === "Pending") return <Badge variant="outline" className="border-yellow-500 text-yellow-700 bg-yellow-50">Pending</Badge>;
  if (status === "Approved") return <Badge variant="outline" className="border-green-600 text-green-700 bg-green-50">Approved</Badge>;
  if (status === "Rejected") return <Badge variant="destructive">Rejected</Badge>;
  return <Badge variant="outline">{status}</Badge>;
}

export default function OffsetRequests() {
  const [rows, setRows] = useState<OffsetRequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<OffsetRequestRow | null>(null);
  const [mode, setMode] = useState<"view" | "approve" | "reject" | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await listOffsetRequests());
    } catch (error: any) {
      toast.error("Could not load offset requests", { description: error.message });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const pending = useMemo(() => rows.filter((row) => row.status === "Pending").length, [rows]);

  const open = (row: OffsetRequestRow, nextMode: "view" | "approve" | "reject") => {
    setSelected(row);
    setMode(nextMode);
    setNote("");
  };

  const close = () => {
    setSelected(null);
    setMode(null);
    setNote("");
  };

  async function submitAction() {
    if (!selected || !mode || mode === "view") return;
    if (mode === "reject" && !note.trim()) {
      toast.error("A rejection reason is required");
      return;
    }
    setBusy(true);
    try {
      if (mode === "approve") await approveOffsetRequest(selected.id, note.trim());
      else await rejectOffsetRequest(selected.id, note.trim());
      toast.success(mode === "approve" ? "Offset approved and journal posted" : "Offset rejected");
      close();
      await refresh();
    } catch (error: any) {
      toast.error("Action failed", { description: error.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Balance Offsets</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {pending} pending offset request{pending === 1 ? "" : "s"} awaiting review
        </p>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Reference</TableHead>
                <TableHead>Member ID</TableHead>
                <TableHead>Member Name</TableHead>
                <TableHead>From</TableHead>
                <TableHead>To</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-center">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={8} className="py-10 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin" /></TableCell></TableRow>
              ) : rows.length === 0 ? (
                <TableRow><TableCell colSpan={8} className="py-12 text-center text-muted-foreground"><ArrowRightLeft className="mx-auto mb-3 h-9 w-9 text-muted-foreground/30" />No offset requests yet.</TableCell></TableRow>
              ) : rows.map((row) => (
                <TableRow key={row.id} className="cursor-pointer hover:bg-muted/40" onClick={() => open(row, "view")}>
                  <TableCell className="font-mono text-xs">{row.reference ?? row.id.slice(0, 8)}</TableCell>
                  <TableCell className="font-mono text-xs">{row.payload.staffId ?? "—"}</TableCell>
                  <TableCell className="text-sm font-medium">{row.payload.memberName ?? "Member"}</TableCell>
                  <TableCell className="text-sm">{cleanName(row.payload.sourceName)}</TableCell>
                  <TableCell className="text-sm">{cleanName(row.payload.targetName)}</TableCell>
                  <TableCell className="text-right font-mono text-sm">₦{formatAmount(row.amount)}</TableCell>
                  <TableCell><StatusBadge status={row.status} /></TableCell>
                  <TableCell>
                    <div className="flex justify-center gap-1" onClick={(event) => event.stopPropagation()}>
                      <Button variant="ghost" size="icon" className="h-7 w-7" title="View" onClick={() => open(row, "view")}><Eye className="h-3.5 w-3.5" /></Button>
                      {row.status === "Pending" && (
                        <>
                          <Button variant="ghost" size="icon" className="h-7 w-7 text-green-600" title="Approve" onClick={() => open(row, "approve")}><CheckCircle2 className="h-3.5 w-3.5" /></Button>
                          <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" title="Reject" onClick={() => open(row, "reject")}><XCircle className="h-3.5 w-3.5" /></Button>
                        </>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={!!selected && !!mode} onOpenChange={(next) => { if (!next) close(); }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {mode === "approve" ? "Approve Offset" : mode === "reject" ? "Reject Offset" : "Offset Journal"}
            </DialogTitle>
            <DialogDescription>
              {mode === "approve"
                ? "Approval creates and posts the journal shown below."
                : mode === "reject"
                  ? "The request will be rejected; no balances will change."
                  : "This request will become a balanced journal when approved."}
            </DialogDescription>
          </DialogHeader>

          {selected && (
            <div className="space-y-3">
              <div className="rounded-lg border bg-muted/30 p-3 text-sm">
                <div className="flex justify-between gap-3">
                  <span className="text-muted-foreground">Member</span>
                  <span className="font-medium">{selected.payload.memberName} · {selected.payload.staffId}</span>
                </div>
                <div className="mt-1 flex justify-between gap-3">
                  <span className="text-muted-foreground">Reference</span>
                  <span className="font-mono text-xs">{selected.reference}</span>
                </div>
              </div>

              <div className="overflow-hidden rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Account</TableHead>
                      <TableHead className="text-right">Debit</TableHead>
                      <TableHead className="text-right">Credit</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    <TableRow>
                      <TableCell className="text-sm">{cleanName(selected.payload.sourceName)}</TableCell>
                      <TableCell className="text-right font-mono text-sm">₦{formatAmount(selected.amount)}</TableCell>
                      <TableCell className="text-right font-mono text-sm">—</TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell className="text-sm">{cleanName(selected.payload.targetName)}</TableCell>
                      <TableCell className="text-right font-mono text-sm">—</TableCell>
                      <TableCell className="text-right font-mono text-sm">₦{formatAmount(selected.amount)}</TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </div>

              {mode !== "view" && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-muted-foreground">
                    {mode === "reject" ? "Reason *" : "Note (optional)"}
                  </label>
                  <Textarea value={note} onChange={(event) => setNote(event.target.value)} rows={3} />
                </div>
              )}
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={close} disabled={busy}>{mode === "view" ? "Close" : "Cancel"}</Button>
            {mode === "approve" && (
              <Button onClick={submitAction} disabled={busy}>
                {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Approve & Post
              </Button>
            )}
            {mode === "reject" && (
              <Button variant="destructive" onClick={submitAction} disabled={busy}>
                {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Reject Offset
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
