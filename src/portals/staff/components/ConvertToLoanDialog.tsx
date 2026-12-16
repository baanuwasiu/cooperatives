import React, { useState, useEffect } from "react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
} from "@/shared/ui/sheet";
import { Button } from "@/shared/ui/button";
import { Label } from "@/shared/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import { formatAmount } from "@/shared/utils/formatAmount";
import { AlertTriangle, Loader2 } from "lucide-react";
import { useAuth } from "@/shared/AuthContext";
import { toast } from "@/shared/hooks/use-toast";
import { listAdminUsers, StaffUser } from "@/shared/services/staffUsers";
import {
  findMemberAccountByLedger,
  ConversionTarget,
} from "@/shared/services/ledgers";
import { createJournalEntry } from "@/shared/services/journal";

function approverLabel(admin: StaffUser) {
  const id = admin.staffId || String(admin.userId ?? "").slice(0, 8) || "No ID";
  return `${admin.firstName} ${admin.lastName}`.trim() + ` — ${id}`;
}

export type ConvertToLoanSource = {
  id: string;
  code: string;
  name: string;
  normalSide: "Debit" | "Credit";
};

interface ConvertToLoanDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accountBalance: number;
  accountType: string;
  memberName: string;
  memberRowId: string | null;
  account: ConvertToLoanSource;
  /** Defaults to "loans/regular". */
  targetLedgerKey?: string;
  onSubmitted?: () => void;
}

export default function ConvertToLoanDialog({
  open,
  onOpenChange,
  accountBalance,
  accountType,
  memberName,
  memberRowId,
  account,
  targetLedgerKey = "loans/regular",
  onSubmitted,
}: ConvertToLoanDialogProps) {
  const { user, member } = useAuth();
  const [administrator, setAdministrator] = useState<string>("");
  const [admins, setAdmins] = useState<StaffUser[]>([]);
  const [target, setTarget] = useState<ConversionTarget | null>(null);
  const [loadingRefs, setLoadingRefs] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      setAdministrator("");
      setTarget(null);
      return;
    }
    setLoadingRefs(true);
    Promise.all([
      listAdminUsers(),
      memberRowId
        ? findMemberAccountByLedger(memberRowId, targetLedgerKey)
        : Promise.resolve(null),
    ])
      .then(([adminUsers, regularLoan]) => {
        setAdmins(adminUsers.filter((a) => String(a.userId) !== String(user?.id ?? "")));
        setTarget(regularLoan);
      })
      .catch((e: any) =>
        toast({
          title: "Failed to load options",
          description: e.message,
          variant: "destructive",
        })
      )
      .finally(() => setLoadingRefs(false));
  }, [open, memberRowId, targetLedgerKey, user?.id]);

  const canSubmit =
    !!administrator && !!target && accountBalance > 0 && !submitting;

  async function handleConfirm() {
    if (!canSubmit || !user || !target) return;
    setSubmitting(true);
    try {
      const amount = accountBalance;
      const actorName =
        (member &&
          `${member.other_names ?? ""} ${member.surname ?? ""}`.trim()) ||
        "Admin";

      // Reduce source on its opposite side; increase loan on loan's normal side.
      const sourceDebit = account.normalSide === "Credit" ? amount : 0;
      const sourceCredit = account.normalSide === "Debit" ? amount : 0;
      const targetDebit = target.normalSide === "Debit" ? amount : 0;
      const targetCredit = target.normalSide === "Credit" ? amount : 0;

      const particular = `Conversion: ${account.name} → ${target.name}`;

      await createJournalEntry({
        date: new Date().toISOString().split("T")[0],
        description: particular,
        status: "pending-approval",
        source: "conversion",
        approverId: administrator,
        actorId: user.id,
        actorName,
        notes: `Member: ${memberName}. ${accountType} outstanding rolled into ${target.name}.`,
        lines: [
          {
            accountCode: account.code,
            accountName: account.name,
            debit: sourceDebit,
            credit: sourceCredit,
            memo: particular,
          },
          {
            accountCode: target.code,
            accountName: target.name,
            debit: targetDebit,
            credit: targetCredit,
            memo: particular,
          },
        ],
      });

      toast({
        title: "Conversion request submitted",
        description: `Journal entry for ${formatAmount(amount)} sent for approval.`,
      });
      onSubmitted?.();
      onOpenChange(false);
    } catch (e: any) {
      toast({
        title: "Failed to submit",
        description: e.message,
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full overflow-y-auto sm:max-w-md"
        onInteractOutside={(event) => event.preventDefault()}
        onEscapeKeyDown={(event) => event.preventDefault()}
      >
        <SheetHeader>
          <SheetTitle>Convert {accountType} to Regular Loan</SheetTitle>
          <SheetDescription>
            Move this outstanding purchase balance into the member's Regular Loan account.
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-4">
          <div className="bg-amber-50 border border-amber-200 rounded-md p-3 flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
            <p className="text-sm text-amber-800">
              This submits a journal request that closes the outstanding{" "}
              {accountType.toLowerCase()} balance and increases the member's
              Regular Loan account. Requires administrator approval before
              posting.
            </p>
          </div>

          <div className="bg-muted/50 border rounded-md p-3 space-y-1.5">
            <p className="text-sm">
              <strong>Member:</strong> {memberName}
            </p>
            <p className="text-sm">
              <strong>Source:</strong> {account.code} — {account.name}
            </p>
            <p className="text-sm">
              <strong>{accountType} Outstanding Balance:</strong>{" "}
              <span className="text-destructive font-semibold">
                {formatAmount(accountBalance)}
              </span>
            </p>
            <p className="text-sm">
              <strong>Target:</strong>{" "}
              {loadingRefs
                ? "Loading…"
                : target
                ? `${target.code} — ${target.name}`
                : "No Regular Loan account on file for this member"}
            </p>
          </div>

          <div className="space-y-2">
            <Label>Select Administrator for Approval</Label>
            <Select
              value={administrator}
              onValueChange={setAdministrator}
              disabled={loadingRefs}
            >
              <SelectTrigger>
                <SelectValue
                  placeholder={
                    loadingRefs ? "Loading…" : "Choose an administrator"
                  }
                />
              </SelectTrigger>
              <SelectContent>
                {admins.map((a) => (
                  <SelectItem key={a.userId} value={a.userId}>
                    {approverLabel(a)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <SheetFooter className="pt-2">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={submitting}
          >
            Cancel
          </Button>
          <Button onClick={handleConfirm} disabled={!canSubmit}>
            {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Submit Conversion Request
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
