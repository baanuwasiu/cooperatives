import React, { useEffect, useMemo, useState } from "react";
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
import { Input } from "@/shared/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import { Checkbox } from "@/shared/ui/checkbox";
import { formatAmount } from "@/shared/utils/formatAmount";
import { supabase } from "@/shared/integrations/supabase/client";
import { listAdminUsers, StaffUser } from "@/shared/services/staffUsers";
import { createJournalEntry } from "@/shared/services/journal";
import { getMemberAccountBalances } from "@/shared/services/memberAccounts";
import { useAuth } from "@/shared/AuthContext";
import { toast } from "@/shared/hooks/use-toast";
import { Loader2 } from "lucide-react";

export type LiquidateAccount = {
  id: string;
  code: string;
  name: string;
  normalSide: "Debit" | "Credit";
};

interface LiquidateAccountDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accountBalance: number;
  accountType: string;
  memberName: string;
  memberRowId: string | null;
  account: LiquidateAccount;
  onSubmitted?: () => void;
  onConfirm?: (data: {
    method: string;
    methodDetail?: string;
    administrator: string;
    amount: number;
  }) => void;
}

type OffsetAccount = { id: string; code: string; name: string; balance: number };

const METHODS = [
  { value: "from-savings", label: "Savings" },
  { value: "bank-transfer", label: "Bank Transfer" },
  { value: "allowances", label: "Allowances" },
  { value: "others", label: "Others" },
];

function approverLabel(admin: StaffUser) {
  const id = admin.staffId || String(admin.userId ?? "").slice(0, 8) || "No ID";
  return `${admin.firstName} ${admin.lastName}`.trim() + ` — ${id}`;
}

function formatAmountInput(value: string): string {
  const clean = value.replace(/[^\d.]/g, "");
  const [whole, ...rest] = clean.split(".");
  const decimals = rest.join("").slice(0, 2);
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return decimals.length || clean.includes(".") ? `${grouped}.${decimals}` : grouped;
}

function numberFromInput(value: string): number {
  const parsed = Number(value.replace(/,/g, ""));
  return Number.isFinite(parsed) ? parsed : 0;
}

export default function LiquidateAccountDialog({
  open,
  onOpenChange,
  accountBalance,
  accountType,
  memberName,
  memberRowId,
  account,
  onSubmitted,
  onConfirm,
}: LiquidateAccountDialogProps) {
  const { user, member } = useAuth();
  const [fullBalance, setFullBalance] = useState(false);
  const [partialAmount, setPartialAmount] = useState("");
  const [method, setMethod] = useState("");
  const [otherSourceName, setOtherSourceName] = useState("");
  const [offsetAccountId, setOffsetAccountId] = useState("");
  const [administrator, setAdministrator] = useState("");
  const [admins, setAdmins] = useState<StaffUser[]>([]);
  const [memberSavings, setMemberSavings] = useState<OffsetAccount[]>([]);
  const [cashAccounts, setCashAccounts] = useState<OffsetAccount[]>([]);
  const [loadingRefs, setLoadingRefs] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      setFullBalance(false);
      setPartialAmount("");
      setMethod("");
      setOtherSourceName("");
      setOffsetAccountId("");
      setAdministrator("");
      return;
    }
    setLoadingRefs(true);
    Promise.all([
      listAdminUsers(),
      memberRowId
        ? getMemberAccountBalances(memberRowId)
        : Promise.resolve(null),
      supabase
        .from("accounts")
        .select("id, code, name")
        .eq("is_active", true)
        .is("member_id", null)
        .order("code"),
    ])
      .then(([adminUsers, savingsData, orgRes]) => {
        setAdmins(adminUsers.filter((a) => String(a.userId) !== String(user?.id ?? "")));
        const savings = (savingsData?.accounts ?? [])
          .filter((row: any) => /savings/i.test(String(row.linkedLedgerType ?? row.linked_ledger_type ?? "")))
          .map((row: any) => ({
            id: row.id,
            code: row.code,
            name: row.name,
            balance: Number(row.balance) || 0,
          }));
        setMemberSavings(savings);
        const cash = ((orgRes.data ?? []) as any[])
          .filter((row) => /cash book|cash and cash equivalent/i.test(row.name) || String(row.code).startsWith("104"))
          .map((row) => ({ id: row.id, code: row.code, name: row.name, balance: 0 }));
        setCashAccounts(cash);
      })
      .catch((e: any) =>
        toast({ title: "Failed to load options", description: e.message, variant: "destructive" })
      )
      .finally(() => setLoadingRefs(false));
  }, [open, memberRowId, user?.id]);

  const availableOffsets = useMemo(
    () => (method === "from-savings" ? memberSavings : method ? cashAccounts : []),
    [method, memberSavings, cashAccounts],
  );

  useEffect(() => {
    setOffsetAccountId(availableOffsets[0]?.id ?? "");
  }, [method, availableOffsets]);

  const amount = fullBalance ? accountBalance : numberFromInput(partialAmount);
  const amountValid = fullBalance ? accountBalance > 0 : amount > 0 && amount <= accountBalance;
  const otherValid = method !== "others" || otherSourceName.trim().length > 0;
  const selectedOffset = availableOffsets.find((offset) => offset.id === offsetAccountId);
  const savingsSufficient =
    method !== "from-savings" || (!!selectedOffset && amount <= selectedOffset.balance);
  const canSubmit =
    !!method &&
    !!offsetAccountId &&
    !!administrator &&
    amountValid &&
    otherValid &&
    savingsSufficient;

  async function handleSubmit() {
    if (!canSubmit || !user || submitting) return;
    setSubmitting(true);
    try {
      const offset = availableOffsets.find((o) => o.id === offsetAccountId);
      if (!offset) throw new Error("Offset account not found");
      if (method === "from-savings" && amount > offset.balance) {
        throw new Error(
          `Insufficient savings: only ${formatAmount(offset.balance)} is available in ${offset.name}.`,
        );
      }

      const methodLabel = METHODS.find((option) => option.value === method)?.label ?? method;
      const detail = method === "others" ? otherSourceName.trim() : methodLabel;
      const particular = `Liquidation of ${account.name} via ${detail}`;
      const ledgerDebit = account.normalSide === "Credit" ? amount : 0;
      const ledgerCredit = account.normalSide === "Debit" ? amount : 0;
      const offsetDebit = ledgerCredit;
      const offsetCredit = ledgerDebit;

      const actorName = member
        ? `${member.other_names ?? ""} ${member.surname ?? ""}`.trim() || "Admin"
        : "Admin";

      await createJournalEntry({
        date: new Date().toISOString().split("T")[0],
        description: `Liquidation – ${account.name} (${account.code})`,
        status: "pending-approval",
        source: "liquidation",
        approverId: administrator,
        actorId: user.id,
        actorName,
        notes: `Member: ${memberName}. Source: ${detail}.`,
        lines: [
          {
            accountCode: account.code,
            accountName: account.name,
            debit: ledgerDebit,
            credit: ledgerCredit,
            memo: particular,
          },
          {
            accountCode: offset.code,
            accountName: offset.name,
            debit: offsetDebit,
            credit: offsetCredit,
            memo: particular,
          },
        ],
      });

      toast({
        title: "Liquidation request submitted",
        description: `Journal entry for ${formatAmount(amount)} sent for approval.`,
      });
      onConfirm?.({ method, methodDetail: method === "others" ? otherSourceName.trim() : methodLabel, administrator, amount });
      onSubmitted?.();
      onOpenChange(false);
    } catch (e: any) {
      toast({ title: "Failed to submit", description: e.message, variant: "destructive" });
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
          <SheetTitle>Liquidate {accountType} Account</SheetTitle>
          <SheetDescription>
            Reduce the member's outstanding balance through their savings or a confirmed deposit.
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-3 rounded-xl border bg-muted/30 p-4">
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Member</p>
                <p className="mt-0.5 font-medium text-foreground">{memberName}</p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Account</p>
                <p className="mt-0.5 font-mono text-xs text-foreground">{account.code} · {account.name}</p>
              </div>
              <div className="col-span-2">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Outstanding Balance</p>
                <p className="mt-0.5 text-lg font-bold text-destructive">{formatAmount(accountBalance)}</p>
              </div>
            </div>
            <div className="border-t pt-3">
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Current Savings</p>
              {loadingRefs ? (
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" /> Loading savings…</p>
              ) : memberSavings.length === 0 ? (
                <p className="text-xs text-muted-foreground">No savings accounts found for this member.</p>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {memberSavings.map((saving) => (
                    <div key={saving.id} className="rounded-lg border bg-background px-3 py-2">
                      <p className="truncate text-[11px] text-muted-foreground">{saving.name}</p>
                      <p className="mt-0.5 font-mono text-sm font-semibold text-foreground">{formatAmount(saving.balance)}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <Label>Amount to Liquidate</Label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">NGN</span>
              <Input
                inputMode="decimal"
                placeholder="0.00"
                value={fullBalance ? formatAmount(accountBalance) : partialAmount}
                onChange={(event) => setPartialAmount(formatAmountInput(event.target.value))}
                disabled={fullBalance}
                className="pl-12"
              />
            </div>
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <Checkbox
                checked={fullBalance}
                onCheckedChange={(checked) => {
                  setFullBalance(checked === true);
                  if (checked) setPartialAmount("");
                }}
              />
              Liquidate full outstanding balance ({formatAmount(accountBalance)})
            </label>
            {!fullBalance && partialAmount && !amountValid && (
              <p className="text-xs text-destructive">Amount must be between 0.01 and {formatAmount(accountBalance)}</p>
            )}
            {!fullBalance && amountValid && amount > 0 && (
              <p className="text-xs text-muted-foreground">Remaining after liquidation: {formatAmount(accountBalance - amount)}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label>Source / Narration</Label>
            <Select
              value={method}
              onValueChange={(value) => {
                setMethod(value);
                setOtherSourceName("");
                setOffsetAccountId("");
              }}
            >
              <SelectTrigger><SelectValue placeholder="Select source" /></SelectTrigger>
              <SelectContent>
                {METHODS.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
              </SelectContent>
            </Select>
            {method === "others" && (
              <Input
                placeholder="Describe the source for the narration"
                value={otherSourceName}
                onChange={(event) => setOtherSourceName(event.target.value)}
                autoFocus
              />
            )}
          </div>

          <div className="space-y-2">
            <Label>Offset Account</Label>
            <Select
              value={offsetAccountId}
              onValueChange={setOffsetAccountId}
              disabled={loadingRefs || !method || availableOffsets.length === 0}
            >
              <SelectTrigger>
                <SelectValue placeholder={
                  loadingRefs ? "Loading…" : !method ? "Select a source first" : availableOffsets.length ? "Select offset account" : "No matching account"
                } />
              </SelectTrigger>
              <SelectContent>
                {availableOffsets.map((offset) => (
                  <SelectItem key={offset.id} value={offset.id}>
                    {offset.code} — {offset.name}{method === "from-savings" ? ` (${formatAmount(offset.balance)})` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-[11px] text-muted-foreground">
              {method === "from-savings"
                ? "Only this member's savings accounts are available."
                : "Bank transfers, allowances and other receipts are posted through the Cash Book."}
            </p>
            {method === "from-savings" && selectedOffset && amount > selectedOffset.balance && (
              <p className="text-xs text-destructive">
                Insufficient balance. Available: {formatAmount(selectedOffset.balance)}.
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label>Approver</Label>
            <Select value={administrator} onValueChange={setAdministrator} disabled={loadingRefs}>
              <SelectTrigger>
                <SelectValue placeholder={loadingRefs ? "Loading…" : "Choose an approver"} />
              </SelectTrigger>
              <SelectContent>
                {admins.map((admin) => (
                  <SelectItem key={admin.userId} value={admin.userId}>{approverLabel(admin)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <SheetFooter className="pt-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>Cancel</Button>
          <Button onClick={handleSubmit} disabled={!canSubmit || submitting}>
            {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Submit Liquidation
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
