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
import { RadioGroup, RadioGroupItem } from "@/shared/ui/radio-group";
import { formatAmount } from "@/shared/utils/formatAmount";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/shared/AuthContext";
import { toast } from "@/shared/hooks/use-toast";
import { listAdminUsers, StaffUser } from "@/shared/services/staffUsers";
import {
  listConversionTargets,
  ConversionTarget,
} from "@/shared/services/ledgers";
import { createJournalEntry } from "@/shared/services/journal";

function approverLabel(admin: StaffUser) {
  const id = admin.staffId || String(admin.userId ?? "").slice(0, 8) || "No ID";
  return `${admin.firstName} ${admin.lastName}`.trim() + ` — ${id}`;
}

export type ConvertSourceAccount = {
  id: string;
  code: string;
  name: string;
  normalSide: "Debit" | "Credit";
};

interface ConvertSavingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accountBalance: number;
  accountType: string;
  memberName: string;
  memberRowId: string | null;
  categorySlug: string; // "savings" | "loans" | ...
  account: ConvertSourceAccount;
  title?: string;
  onSubmitted?: () => void;
}

export default function ConvertSavingsDialog({
  open,
  onOpenChange,
  accountBalance,
  accountType,
  memberName,
  memberRowId,
  categorySlug,
  account,
  title,
  onSubmitted,
}: ConvertSavingsDialogProps) {
  const { user, member } = useAuth();
  const [convertToId, setConvertToId] = useState<string>("");
  const [administrator, setAdministrator] = useState<string>("");
  const [targets, setTargets] = useState<ConversionTarget[]>([]);
  const [admins, setAdmins] = useState<StaffUser[]>([]);
  const [loadingRefs, setLoadingRefs] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      setConvertToId("");
      setAdministrator("");
      return;
    }
    setLoadingRefs(true);
    Promise.all([
      listAdminUsers(),
      listConversionTargets(account.id, memberRowId, categorySlug),
    ])
      .then(([adminUsers, targetAccounts]) => {
        setAdmins(adminUsers.filter((a) => String(a.userId) !== String(user?.id ?? "")));
        setTargets(targetAccounts);
      })
      .catch((e: any) =>
        toast({
          title: "Failed to load options",
          description: e.message,
          variant: "destructive",
        })
      )
      .finally(() => setLoadingRefs(false));
  }, [open, account.id, memberRowId, categorySlug, user?.id]);

  const canSubmit =
    !!convertToId && !!administrator && accountBalance > 0 && !submitting;

  async function handleConfirm() {
    if (!canSubmit || !user) return;
    const target = targets.find((t) => t.id === convertToId);
    if (!target) return;
    setSubmitting(true);
    try {
      const amount = accountBalance;
      const actorName =
        (member &&
          `${member.other_names ?? ""} ${member.surname ?? ""}`.trim()) ||
        "Admin";

      // Reduce source → opposite of its normal side.
      // Increase target → on its normal side.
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
        notes: `Member: ${memberName}. Full-balance conversion within ${categorySlug}.`,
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
          <SheetTitle>{title ?? `Convert ${accountType} Account`}</SheetTitle>
          <SheetDescription>
            {categorySlug === "loans"
              ? "Select the loan account to move this outstanding balance into."
              : "Select the member savings account to move this balance into."}
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-4">
          <div className="bg-muted/50 border rounded-md p-3">
            <p className="text-sm">
              <strong>Member:</strong> {memberName}
            </p>
            <p className="text-sm">
              <strong>Source:</strong> {account.code} — {account.name}
            </p>
            <p className="text-sm">
              <strong>Available Balance:</strong> {formatAmount(accountBalance)}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              {categorySlug === "loans"
                ? "Only the member's loan accounts can be selected."
                : "Only the member's savings accounts can be selected."}
            </p>
          </div>

          <div className="space-y-2">
            <Label>Convert To</Label>
            {loadingRefs ? (
              <p className="text-sm text-muted-foreground flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading targets…
              </p>
            ) : targets.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No other accounts available in this category for this member.
              </p>
            ) : (
              <RadioGroup value={convertToId} onValueChange={setConvertToId}>
                {targets.map((t) => (
                  <div key={t.id} className="flex items-center space-x-2">
                    <RadioGroupItem value={t.id} id={t.id} />
                    <Label htmlFor={t.id} className="text-sm">
                      {t.code} — {t.name}
                    </Label>
                  </div>
                ))}
              </RadioGroup>
            )}
          </div>

          <div className="space-y-2">
            <Label>Approver</Label>
            <Select
              value={administrator}
              onValueChange={setAdministrator}
              disabled={loadingRefs}
            >
              <SelectTrigger>
                <SelectValue
                  placeholder={loadingRefs ? "Loading…" : "Choose an administrator"}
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

        <SheetFooter className="border-t pt-4">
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
