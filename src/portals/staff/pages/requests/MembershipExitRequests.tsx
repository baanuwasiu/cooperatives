import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, Loader2, LogOut, XCircle } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/shared/AuthContext";
import {
  approvePaymentRequest,
  listPaymentRequests,
  rejectPaymentRequest,
  type PaymentRequestRow,
} from "@/shared/services/requests";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Card, CardContent } from "@/shared/ui/card";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/shared/ui/dialog";
import { Textarea } from "@/shared/ui/textarea";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/shared/ui/table";
import { formatAmount } from "@/shared/utils/formatAmount";

function isMembershipExit(row: PaymentRequestRow) {
  return String(row.payload.type ?? "").toLowerCase() === "membership-exit";
}

export default function MembershipExitRequests() {
  const { user, member } = useAuth();
  const actorId = String(user?.id ?? "");
  const actorName = member
    ? `${member.other_names ?? ""} ${member.surname ?? ""}`.trim()
    : (user?.email ?? "User");

  const [rows, setRows] = useState<PaymentRequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<PaymentRequestRow | null>(null);
  const [action, setAction] = useState<"approve" | "reject" | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const all = await listPaymentRequests();
      setRows(all.filter(isMembershipExit));
    } catch (error: any) {
      toast.error("Could not load membership exits", { description: error.message });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const pending = useMemo(() => rows.filter((row) => row.status === "Pending").length, [rows]);

  function canAct(row: PaymentRequestRow) {
    return row.status === "Pending" && String(row.payload.verifierId ?? "") === actorId;
  }

  function open(row: PaymentRequestRow, next: "approve" | "reject") {
    if (!canAct(row)) return;
    setSelected(row);
    setAction(next);
    setReason("");
  }

  function close() {
    setSelected(null);
    setAction(null);
    setReason("");
  }

  async function submit() {
    if (!selected || !action) return;
    if (action === "reject" && !reason.trim()) {
      toast.error("A rejection reason is required");
      return;
    }
    setBusy(true);
    try {
      if (action === "approve") {
        await approvePaymentRequest(selected, actorId, actorName, reason.trim() || undefined);
        toast.success("Membership exit approved", {
          description: Number(selected.amount) > 0
            ? "Balances were settled and the payout was added to Payments."
            : "No payout was due; the membership is now closed.",
        });
      } else {
        await rejectPaymentRequest(selected, actorId, actorName, reason.trim());
        toast.success("Membership exit rejected");
      }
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
        <h1 className="text-2xl font-bold text-foreground">Membership Exits</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Clear requests awaiting approval. {pending} pending.
        </p>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Request</TableHead>
                <TableHead>Member ID</TableHead>
                <TableHead>Member Name</TableHead>
                <TableHead className="text-right">Savings</TableHead>
                <TableHead className="text-right">Obligations</TableHead>
                <TableHead className="text-right">Payout</TableHead>
                <TableHead>Approver</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-center">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={9} className="py-10 text-center">
                    <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />
                  </TableCell>
                </TableRow>
              ) : rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="py-12 text-center text-muted-foreground">
                    <LogOut className="mx-auto mb-3 h-9 w-9 text-muted-foreground/30" />
                    No membership exit requests yet.
                  </TableCell>
                </TableRow>
              ) : rows.map((row) => {
                const payload = row.payload as any;
                return (
                  <TableRow key={row.id}>
                    <TableCell className="font-mono text-xs">{row.reference ?? row.id.slice(0, 8).toUpperCase()}</TableCell>
                    <TableCell className="font-mono text-xs">{payload.staffId ?? "—"}</TableCell>
                    <TableCell className="text-sm font-medium">{payload.memberName ?? "Member"}</TableCell>
                    <TableCell className="text-right font-mono text-xs">{formatAmount(Number(payload.savingsTotal ?? 0))}</TableCell>
                    <TableCell className="text-right font-mono text-xs">{formatAmount(Number(payload.obligationsTotal ?? 0))}</TableCell>
                    <TableCell className="text-right font-mono text-sm font-semibold">{formatAmount(Number(payload.payout ?? row.amount ?? 0))}</TableCell>
                    <TableCell className="text-sm">{payload.verifierName ?? "—"}</TableCell>
                    <TableCell>
                      <Badge variant={row.status === "Pending" ? "outline" : row.status === "Rejected" ? "destructive" : "secondary"}>
                        {row.status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-center gap-1">
                        {canAct(row) ? (
                          <>
                            <Button size="icon" variant="ghost" className="h-7 w-7 text-green-600" title="Approve clear request" onClick={() => open(row, "approve")}>
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            </Button>
                            <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" title="Reject clear request" onClick={() => open(row, "reject")}>
                              <XCircle className="h-3.5 w-3.5" />
                            </Button>
                          </>
                        ) : row.status === "Pending" ? (
                          <span className="text-[11px] text-muted-foreground">Awaiting approver</span>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={!!selected && !!action} onOpenChange={(open) => { if (!open) close(); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{action === "approve" ? "Approve Clear Request" : "Reject Clear Request"}</DialogTitle>
            <DialogDescription>
              {action === "approve"
                ? "Approval clears the member's accounts, posts journals where required, queues any payout, and closes the membership."
                : "The request will be rejected and no accounts, journals or payments will change."}
            </DialogDescription>
          </DialogHeader>
          {selected && (
            <div className="space-y-3">
              <div className="rounded-lg border bg-muted/30 p-3 text-sm">
                <p className="font-semibold">{(selected.payload as any).memberName} · {(selected.payload as any).staffId}</p>
                <p className="mt-1 font-mono">Payout: ₦{formatAmount(Number((selected.payload as any).payout ?? 0))}</p>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">
                  {action === "reject" ? "Reason *" : "Note (optional)"}
                </label>
                <Textarea value={reason} onChange={(event) => setReason(event.target.value)} rows={3} />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={close} disabled={busy}>Cancel</Button>
            <Button onClick={submit} disabled={busy} variant={action === "reject" ? "destructive" : "default"}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {action === "approve" ? "Approve Clear" : "Reject Clear"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
