import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import {
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter,
} from "@/shared/ui/sheet";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Textarea } from "@/shared/ui/textarea";
import { Checkbox } from "@/shared/ui/checkbox";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/shared/ui/select";
import { formatAmount } from "@/shared/utils/formatAmount";
import { toast } from "sonner";
import { useAuth } from "@/shared/AuthContext";
import { listSuppliers, type Supplier } from "@/shared/services/suppliers";
import { listAdminUsers, type StaffUser } from "@/shared/services/staffUsers";
import { submitPaymentRequest } from "@/shared/services/requests";

type PayableAccount = {
  id: string;
  code: string;
  name: string;
  normalSide: "Debit" | "Credit";
};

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

function approverLabel(admin: StaffUser) {
  return `${admin.firstName} ${admin.lastName}`.trim() +
    ` — ${admin.staffId ?? String(admin.userId).slice(0, 8)}`;
}

export default function PayablePaymentSheet({
  open,
  onOpenChange,
  account,
  balance,
  onSubmitted,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  account: PayableAccount;
  balance: number;
  onSubmitted?: () => void;
}) {
  const { user, member } = useAuth();
  const [supplier, setSupplier] = useState<Supplier | null>(null);
  const [admins, setAdmins] = useState<StaffUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [amount, setAmount] = useState("");
  const [fullBalance, setFullBalance] = useState(false);
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [paymentMethod, setPaymentMethod] = useState("bank-transfer");
  const [bankName, setBankName] = useState("");
  const [accountName, setAccountName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [description, setDescription] = useState("");
  const [verifierId, setVerifierId] = useState("");

  useEffect(() => {
    if (!open) {
      setAmount("");
      setFullBalance(false);
      setDescription("");
      setVerifierId("");
      setSupplier(null);
      setAdmins([]);
      return;
    }
    setLoading(true);
    Promise.all([listSuppliers(), listAdminUsers()])
      .then(([suppliers, adminUsers]) => {
        const linked = suppliers.find((row) => row.account_id === account.id);
        setSupplier(linked ?? null);
        setBankName(linked?.bank_name ?? "");
        setAccountName(linked?.bank_account_name ?? linked?.name ?? "");
        setAccountNumber(linked?.bank_account_no ?? "");
        setAdmins(adminUsers.filter((admin) => String(admin.userId) !== String(user?.id ?? "")));
      })
      .catch((error) => toast.error("Could not load vendor details", { description: error.message }))
      .finally(() => setLoading(false));
  }, [open, account.id, user?.id]);

  const numericAmount = fullBalance ? balance : numberFromInput(amount);
  const amountValid = numericAmount > 0 && numericAmount <= balance;
  const canSubmit = !!supplier && amountValid && !!verifierId && !!bankName.trim() &&
    !!accountName.trim() && !!accountNumber.trim() && !submitting;

  async function handleSubmit() {
    if (!canSubmit || !supplier || !user) return;
    const verifier = admins.find((admin) => admin.userId === verifierId);
    if (!verifier) return;
    setSubmitting(true);
    try {
      const createdByName =
        (member && `${member.other_names ?? ""} ${member.surname ?? ""}`.trim()) ||
        user.email || "Staff";
      await submitPaymentRequest(String(user.id), {
        type: "vendor-expense",
        description: description.trim() || `Payment of payable — ${supplier.name}`,
        amount: numericAmount,
        paymentDate,
        paymentMethod,
        bankName: bankName.trim(),
        accountName: accountName.trim(),
        accountNumber: accountNumber.trim(),
        vendorId: supplier.id,
        vendorName: supplier.name,
        expenseAccountCode: account.code,
        expenseAccountName: account.name,
        createdBy: String(user.id),
        createdByName,
        verifierId: verifier.userId,
        verifierName: `${verifier.firstName} ${verifier.lastName}`.trim(),
        paymentTypeId: "vendor",
        comments: [],
      });
      toast.success("Payable payment request submitted", {
        description: `${formatAmount(numericAmount)} sent to ${verifier.firstName} ${verifier.lastName} for approval.`,
      });
      onSubmitted?.();
      onOpenChange(false);
    } catch (error: any) {
      toast.error("Could not submit payment", { description: error.message });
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
          <SheetTitle>Pay Payable</SheetTitle>
          <SheetDescription>
            Raise a vendor payment request for {account.name}. Approval queues the payment and clears the payable.
          </SheetDescription>
        </SheetHeader>

        {loading ? (
          <div className="py-12 text-center text-muted-foreground">
            <Loader2 className="mx-auto h-5 w-5 animate-spin" />
          </div>
        ) : (
          <div className="space-y-4 py-2">
            <div className="rounded-xl border bg-muted/30 p-4">
              <p className="text-sm font-semibold">{supplier?.name ?? "Vendor not linked"}</p>
              <p className="text-xs text-muted-foreground">{account.code} · {account.name}</p>
              <div className="mt-3 flex items-end justify-between">
                <span className="text-xs text-muted-foreground">Outstanding payable</span>
                <span className="font-mono text-lg font-bold text-foreground">{formatAmount(balance)}</span>
              </div>
            </div>

            {!supplier ? (
              <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
                This payable account is not linked to a vendor, so it cannot be paid from here.
              </div>
            ) : null}

            <div className="space-y-2">
              <Label>Amount to Pay</Label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">NGN</span>
                <Input
                  inputMode="decimal"
                  placeholder="0.00"
                  value={fullBalance ? formatAmount(balance) : amount}
                  onChange={(event) => setAmount(formatAmountInput(event.target.value))}
                  disabled={fullBalance}
                  className="pl-12"
                />
              </div>
              <label className="flex items-center gap-2 text-sm text-muted-foreground">
                <Checkbox
                  checked={fullBalance}
                  onCheckedChange={(checked) => {
                    setFullBalance(checked === true);
                    if (checked) setAmount("");
                  }}
                />
                Pay full outstanding balance ({formatAmount(balance)})
              </label>
              {amount && !amountValid && (
                <p className="text-xs text-destructive">Amount must be between 0.01 and {formatAmount(balance)}.</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Payment Date</Label>
                <Input type="date" value={paymentDate} onChange={(event) => setPaymentDate(event.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Method</Label>
                <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="bank-transfer">Bank Transfer</SelectItem>
                    <SelectItem value="cheque">Cheque</SelectItem>
                    <SelectItem value="cash">Cash</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Bank Name</Label>
              <Input value={bankName} onChange={(event) => setBankName(event.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Account Name</Label>
                <Input value={accountName} onChange={(event) => setAccountName(event.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Account Number</Label>
                <Input value={accountNumber} onChange={(event) => setAccountNumber(event.target.value)} />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Description</Label>
              <Textarea
                rows={2}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder={`Payment of payable — ${supplier?.name ?? "vendor"}`}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Approver</Label>
              <Select value={verifierId} onValueChange={setVerifierId}>
                <SelectTrigger><SelectValue placeholder="Choose an approver" /></SelectTrigger>
                <SelectContent>
                  {admins.map((admin) => (
                    <SelectItem key={admin.userId} value={admin.userId}>{approverLabel(admin)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        )}

        <SheetFooter className="pt-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>Cancel</Button>
          <Button onClick={handleSubmit} disabled={!canSubmit || loading}>
            {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Submit Payment Request
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
