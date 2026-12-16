import { useEffect, useState } from "react";
import { Undo2 } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import { Checkbox } from "@/shared/ui/checkbox";
import { Label } from "@/shared/ui/label";
import { Textarea } from "@/shared/ui/textarea";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/shared/ui/alert-dialog";
import { toast } from "@/shared/hooks/use-toast";
import { useAuth } from "@/shared/AuthContext";
import { isJournalPosted, journalsForSource, reverseSourceTransaction, type LinkedJournal } from "@/shared/services/postingRules";

export default function ReverseTransactionButton({
  kind, requestId, onDone,
}: { kind: "loan" | "purchase" | "registration"; requestId: string; onDone?: () => void }) {
  const { user } = useAuth() as any;
  const [journals, setJournals] = useState<LinkedJournal[]>([]);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [refundConfirmed, setRefundConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const cashHasMoved = journals.some((journal) => isJournalPosted(journal.status));

  useEffect(() => { journalsForSource(requestId).then(setJournals); }, [requestId]);

  const run = async () => {
    setBusy(true);
    try {
      await reverseSourceTransaction({
        kind, requestId, reason: reason.trim(), refundConfirmed,
        actorId: user?.id, actorName: user?.email ?? "Admin",
      });
      toast({ title: "Reversed", description: kind === "registration" ? "Registration journals were reversed and the member account was suspended." : "Journal and request have been reversed." });
      setOpen(false);
      onDone?.();
    } catch (e) {
      toast({ title: "Reversal failed", description: (e as Error).message, variant: "destructive" });
    } finally { setBusy(false); }
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <span className="text-muted-foreground">Journal:</span>
        {journals.length === 0
          ? <span className="text-muted-foreground">none linked</span>
          : journals.map((j) => <Badge key={j.id} variant="outline" className="font-mono">{j.entryNo} · {j.status}</Badge>)}
      </div>
      <Button variant="outline" size="sm" className="text-destructive" onClick={() => setOpen(true)}>
        <Undo2 className="h-4 w-4 mr-1" /> Reverse
      </Button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reverse this {kind}?</AlertDialogTitle>
            <AlertDialogDescription>
              {kind === "registration"
                ? cashHasMoved
                  ? "A posted registration journal cannot be reversed here because the fee may already have been spent. Use a manual journal after processing the refund, then contact an administrator to suspend the member."
                  : "Pending journals are removed. The member will be suspended and deduction instructions removed. Their login is not deleted."
                : `Pending journals are discarded; posted ones get a reversing entry. The request is cancelled${kind === "loan" ? " along with the loan and its unpaid payouts" : ""}.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {kind === "registration" && !cashHasMoved && (
            <div className="flex items-start gap-2 rounded-md border p-3">
              <Checkbox id={`refund-${requestId}`} checked={refundConfirmed} onCheckedChange={(checked) => setRefundConfirmed(checked === true)} />
              <Label htmlFor={`refund-${requestId}`} className="text-sm leading-5">I confirm the registration fee has been refunded.</Label>
            </div>
          )}
          <Textarea placeholder="Reason (required)" value={reason} onChange={(e) => setReason(e.target.value)} />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction disabled={busy || !reason.trim() || (kind === "registration" && (cashHasMoved || !refundConfirmed))} onClick={(e) => { e.preventDefault(); run(); }}>
              Reverse
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
