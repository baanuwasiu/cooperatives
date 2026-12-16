import { useEffect, useState } from "react";
import { AlertTriangle, Loader2, Trash2 } from "lucide-react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/shared/ui/dialog";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { toast } from "sonner";
import { precheckMemberRemoval, removeMemberCompletely, type MemberRemovalPrecheck } from "@/shared/services/memberLifecycle";
import { formatAmount } from "@/shared/utils/formatAmount";
import type { MemberRow } from "@/shared/services/members";

export default function RemoveMemberDialog({
  member, open, onOpenChange, onRemoved,
}: {
  member: MemberRow;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRemoved: () => void;
}) {
  const [checking, setChecking] = useState(true);
  const [result, setResult] = useState<MemberRemovalPrecheck | null>(null);
  const [confirmText, setConfirmText] = useState("");
  const [removing, setRemoving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setChecking(true);
    setResult(null);
    setConfirmText("");
    precheckMemberRemoval(member.id)
      .then(setResult)
      .catch((e) => toast.error("Precheck failed", { description: (e as Error).message }))
      .finally(() => setChecking(false));
  }, [open, member.id]);

  const canRemove = result?.canRemove && confirmText.trim() === member.staff_id;

  async function handleRemove() {
    setRemoving(true);
    try {
      await removeMemberCompletely(member.id);
      toast.success("Member removed", { description: `${member.full_name} has been permanently deleted.` });
      onRemoved();
      onOpenChange(false);
    } catch (e) {
      toast.error("Removal failed", { description: (e as Error).message });
    } finally {
      setRemoving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-destructive">
            <AlertTriangle className="h-5 w-5" /> Remove Member
          </DialogTitle>
          <DialogDescription>
            Permanently delete <strong>{member.full_name}</strong> ·{" "}
            <span className="font-mono">{member.staff_id}</span> and all associated records.
            This cannot be undone.
          </DialogDescription>
        </DialogHeader>

        {checking ? (
          <div className="py-8 text-center text-sm text-muted-foreground">
            <Loader2 className="inline animate-spin mr-2 h-4 w-4" />
            Checking balances and obligations…
          </div>
        ) : result && !result.canRemove ? (
          <div className="space-y-3">
            <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm">
              <p className="font-semibold text-amber-900 mb-1">Cannot remove yet</p>
              <ul className="list-disc pl-5 space-y-1 text-amber-800">
                {result.reasons.map((r, i) => <li key={i}>{r}</li>)}
              </ul>
              <p className="text-xs text-amber-800 mt-2">
                Post the appropriate journal entries to clear these balances, settle any active loans,
                and resolve pending requests, then try again.
              </p>
            </div>
            {result.nonZeroAccounts.length > 0 && (
              <div className="text-xs border rounded-md">
                <div className="px-3 py-1.5 bg-muted/50 font-semibold">Outstanding balances</div>
                <table className="w-full">
                  <tbody>
                    {result.nonZeroAccounts.map((a) => (
                      <tr key={a.code} className="border-t">
                        <td className="px-3 py-1.5 font-mono">{a.code}</td>
                        <td className="px-3 py-1.5">{a.name}</td>
                        <td className="px-3 py-1.5 text-right font-mono">₦{formatAmount(a.balance)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : result?.canRemove ? (
          <div className="space-y-3">
            <div className="rounded-md border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900">
              All balances are zero. No active loans or pending requests were found.
            </div>
            <div className="space-y-1.5">
              <Label>Type <span className="font-mono font-semibold">{member.staff_id}</span> to confirm</Label>
              <Input value={confirmText} onChange={(e) => setConfirmText(e.target.value)} autoFocus />
            </div>
          </div>
        ) : null}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={removing}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={handleRemove}
            disabled={!canRemove || removing || checking}
          >
            {removing ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Trash2 className="h-4 w-4 mr-2" />}
            Remove permanently
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
