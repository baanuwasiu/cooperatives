
import React, { useState } from "react";
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose,
} from "@/shared/ui/dialog";
import { Button } from "@/shared/ui/button";
import { toast } from "@/shared/hooks/use-toast";
import { formatAmount } from "@/shared/utils/formatAmount";

type Member = {
  id: number;
  memberId: string;
  fullName: string;
  status: string;
  email: string;
  // Optionally accepts more, kept loose for table row usage.
  [k: string]: any;
};

type CloseAccountDialogProps = {
  member: Member;
  open: boolean;
  onOpenChange: (flag: boolean) => void;
  onClosure: (memberId: number, closureNote: string) => void;
};

/**
 * Dummy calculation for demo purposes.
 * This should be replaced by real aggregation of obligations, savings, etc.
 * Returns {type: 'credit' (if to transfer) | 'debit' (if owes)}, amount, message.
 */
function calculateClosureObligation(member: Member) {
  // Simulate positive and negative balances by id
  const isOdd = member.id % 2 === 1;
  // Demo values
  if (isOdd) {
    return {
      type: "credit" as const,
      amount: 45250.34,
      message: "Member has positive balance after all obligations are settled.",
    };
  }
  return {
    type: "debit" as const,
    amount: 13500.0,
    message: "Member owes the cooperative after all obligations are settled.",
  };
}

export default function CloseAccountDialog({
  member,
  open,
  onOpenChange,
  onClosure,
}: CloseAccountDialogProps) {
  const [loading, setLoading] = useState(false);
  const [reason, setReason] = useState("");
  const [additionalNotes, setAdditionalNotes] = useState("");

  if (!member) return null;

  const obligation = calculateClosureObligation(member);

  function handleConfirm() {
    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      onClosure(member.id, `Closed: ${reason || "No reason provided"}. ${obligation.type === "credit"
        ? "Transferred balance"
        : "Requested outstanding payment"
      }. ${additionalNotes}`);
      onOpenChange(false);
      toast({
        title: "Account Successfully Closed",
        description: `Membership for "${member.fullName}" has been suspended. ${obligation.type === "credit"
          ? "Their net balance will be transferred out."
          : "Member must settle outstanding obligations."
        }`,
      });
    }, 850);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Close Member Account</DialogTitle>
          <DialogDescription>
            This will suspend <b>{member.fullName}</b>&apos;s membership after accounting for all obligations and balances.<br />
            For audit integrity, the record remains for accounting purposes.
          </DialogDescription>
        </DialogHeader>
        <div className="py-2 mb-1">
          <div className="mb-1 text-sm font-semibold">Settlement Summary</div>
          <div className="rounded-lg bg-muted/40 p-3 text-sm">
            <div className="mb-1">
              <span className="font-semibold">Result: </span>
              {obligation.type === "credit" ? (
                <>
                  <span className="text-green-700">Balance to transfer to member</span>
                </>
              ) : (
                <>
                  <span className="text-red-700">Outstanding to be paid by member</span>
                </>
              )}
            </div>
            <div>
              <span className="font-semibold">Amount: </span>
              <span className={obligation.type === "credit" ? "text-green-700" : "text-red-700"}>
                ₦{formatAmount(obligation.amount)}
              </span>
            </div>
            <div className="mt-2 text-muted-foreground">{obligation.message}</div>
          </div>
        </div>
        <div className="mb-2">
          <label className="block mb-1 text-xs font-medium">
            Reason for Closure <span className="text-muted-foreground">(optional)</span>
          </label>
          <input
            className="w-full border rounded px-2 py-2 text-sm"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Member request, management policy"
            disabled={loading}
          />
        </div>
        <div className="mb-1">
          <label className="block mb-1 text-xs font-medium">
            Additional Notes <span className="text-muted-foreground">(for audit)</span>
          </label>
          <textarea
            className="w-full border rounded px-2 py-2 text-sm"
            value={additionalNotes}
            onChange={(e) => setAdditionalNotes(e.target.value)}
            placeholder="Optional administrative notes"
            disabled={loading}
            rows={2}
          />
        </div>
        <div className="text-xs text-muted-foreground mt-2">
          Note: This action cannot be undone. The membership will be suspended but not deleted.
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline" disabled={loading}>Cancel</Button>
          </DialogClose>
          <Button
            variant="destructive"
            disabled={loading}
            onClick={handleConfirm}
          >
            {loading ? "Processing..." : "Confirm & Close Account"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
