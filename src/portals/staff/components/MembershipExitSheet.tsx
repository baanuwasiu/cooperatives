import { useEffect, useState } from "react";
import { Loader2, AlertTriangle, CheckCircle2 } from "lucide-react";
import {
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter,
} from "@/shared/ui/sheet";
import { Button } from "@/shared/ui/button";
import { Textarea } from "@/shared/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { formatAmount } from "@/shared/utils/formatAmount";
import { toast } from "sonner";
import {
  previewMembershipExit,
  requestMembershipExit,
  type MembershipExitPreview,
} from "@/shared/services/membershipExit";
import type { MemberRow } from "@/shared/services/members";
import { useAuth } from "@/shared/AuthContext";
import { listAdminUsers, type StaffUser } from "@/shared/services/staffUsers";

export default function MembershipExitSheet({
  member,
  open,
  onOpenChange,
  onSubmitted,
}: {
  member: MemberRow;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmitted?: () => void;
}) {
  const { user } = useAuth();
  const [preview, setPreview] = useState<MembershipExitPreview | null>(null);
  const [admins, setAdmins] = useState<StaffUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [note, setNote] = useState("");
  const [verifierId, setVerifierId] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      setPreview(null);
      setNote("");
      setVerifierId("");
      setAdmins([]);
      return;
    }
    setLoading(true);
    Promise.all([previewMembershipExit(member.id), listAdminUsers()])
      .then(([nextPreview, adminUsers]) => {
        setPreview(nextPreview);
        setAdmins(adminUsers.filter((admin) => String(admin.userId) !== String(user?.id ?? "")));
      })
      .catch((error) => toast.error("Could not calculate payout", { description: error.message }))
      .finally(() => setLoading(false));
  }, [open, member.id]);

  async function handleSubmit() {
    if (!preview?.eligible || submitting) return;
    setSubmitting(true);
    try {
      const result = await requestMembershipExit(member.id, note, verifierId);
      toast.success("Membership exit request submitted", {
        description: Number(result.amount) > 0
          ? `${result.reference} · ₦${formatAmount(result.amount)} payout pending approval.`
          : `${result.reference} · No payout due; approval closes the membership.`,
      });
      onSubmitted?.();
      onOpenChange(false);
    } catch (error: any) {
      toast.error("Could not submit exit request", { description: error.message });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full overflow-y-auto sm:max-w-lg"
        onInteractOutside={(event) => event.preventDefault()}
        onEscapeKeyDown={(event) => event.preventDefault()}
      >
        <SheetHeader>
          <SheetTitle>Clear Membership</SheetTitle>
          <SheetDescription>
            Settle all savings against loans and purchases. A positive balance becomes a payment request; a zero balance simply clears membership after approval.
          </SheetDescription>
        </SheetHeader>

        {loading ? (
          <div className="py-12 text-center text-muted-foreground">
            <Loader2 className="mx-auto h-5 w-5 animate-spin" />
          </div>
        ) : !preview ? (
          <div className="py-12 text-center text-sm text-muted-foreground">Unable to load this member's balances.</div>
        ) : (
          <div className="space-y-4 py-2">
            <div className="rounded-xl border bg-muted/30 p-4">
              <p className="text-sm font-semibold">{preview.member_name}</p>
              <p className="text-xs text-muted-foreground">Staff ID {preview.staff_id}</p>
              <div className="mt-3 grid grid-cols-3 gap-3 text-sm">
                <div>
                  <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Savings</p>
                  <p className="mt-0.5 font-mono font-semibold">{formatAmount(preview.savings_total)}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Obligations</p>
                  <p className="mt-0.5 font-mono font-semibold text-destructive">-{formatAmount(preview.obligations_total)}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Payout</p>
                  <p className={`mt-0.5 font-mono font-bold ${preview.eligible ? "text-primary" : "text-destructive"}`}>
                    {formatAmount(preview.payout)}
                  </p>
                </div>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border p-3">
                <p className="mb-2 text-xs font-semibold text-muted-foreground">Savings Accounts</p>
                {preview.savings.length === 0 ? (
                  <p className="text-xs text-muted-foreground">None</p>
                ) : (
                  <div className="space-y-1.5">
                    {preview.savings.map((account) => (
                      <div key={account.id} className="flex justify-between gap-2 text-xs">
                        <span className="truncate text-muted-foreground">{account.name}</span>
                        <span className="shrink-0 font-mono">{formatAmount(account.balance)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="rounded-lg border p-3">
                <p className="mb-2 text-xs font-semibold text-muted-foreground">Outstanding</p>
                {preview.obligations.length === 0 ? (
                  <p className="text-xs text-muted-foreground">None</p>
                ) : (
                  <div className="space-y-1.5">
                    {preview.obligations.map((account) => (
                      <div key={account.id} className="flex justify-between gap-2 text-xs">
                        <span className="truncate text-muted-foreground">{account.name}</span>
                        <span className="shrink-0 font-mono">{formatAmount(account.balance)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {!preview.eligible ? (
              <div className="flex gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <p>
                  Membership exit is blocked. The member is short by{" "}
                  <strong>₦{formatAmount(preview.shortfall)}</strong>. They should deposit this
                  amount, settle the obligations, or continue membership.
                </p>
              </div>
            ) : Number(preview.payout) === 0 ? (
              <div className="flex gap-2 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-800">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <p>
                  No payout is due. Approval clears any remaining balances and closes the membership;
                  no payment will be queued.
                </p>
              </div>
            ) : (
              <div className="flex gap-2 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-800">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <p>
                  This will create a pending payment request for the payout. Approval clears the
                  member's savings, loans and purchases in one journal and queues the payment.
                </p>
              </div>
            )}

            {preview.eligible && (
              <div className="space-y-2">
                <label className="text-xs font-semibold text-muted-foreground">Approver</label>
                <Select value={verifierId} onValueChange={setVerifierId} disabled={loading}>
                  <SelectTrigger><SelectValue placeholder="Choose an approver" /></SelectTrigger>
                  <SelectContent>
                    {admins.map((admin) => (
                      <SelectItem key={admin.userId} value={admin.userId}>
                        {`${admin.firstName} ${admin.lastName}`.trim()} — {admin.staffId ?? String(admin.userId).slice(0, 8)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {preview.eligible && (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">Note (optional)</label>
                <Textarea
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="Reason for exit, retirement date, or other notes"
                  rows={3}
                />
              </div>
            )}
          </div>
        )}

        <SheetFooter className="pt-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={!preview?.eligible || !verifierId || loading || submitting}>
            {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Submit Exit Request
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
