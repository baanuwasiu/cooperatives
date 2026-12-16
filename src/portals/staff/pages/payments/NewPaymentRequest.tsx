import { useState, useMemo, useEffect } from "react";
import { useToast } from "@/shared/hooks/use-toast";
import { useAuth } from "@/shared/AuthContext";
import { getSoftwareBillingConfig, type SoftwareBillingConfig } from "@/shared/services/softwareBilling";
import { useAccounts } from "@/portals/staff/context/AccountsContext";
import { getPaymentTypes } from "@/portals/staff/data/paymentTypes";
import { listSuppliers, type Supplier } from "@/shared/services/suppliers";
import { listBanks, type Bank } from "@/shared/services/banks";
import { listAdminUsers, type StaffUser } from "@/shared/services/staffUsers";
import { listMembers, type MemberRow } from "@/shared/services/members";
import {
  submitPaymentRequest,
  type PaymentRequestKind,
  type PaymentRequestPayload,
} from "@/shared/services/requests";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/shared/ui/select";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/shared/ui/dialog";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import DatePicker from "@/shared/ui/date-picker";
import { Label } from "@/shared/ui/label";
import { Textarea } from "@/shared/ui/textarea";
import { Separator } from "@/shared/ui/separator";
import { formatAmount } from "@/shared/utils/formatAmount";
import { cn } from "@/shared/lib/utils";
import { AlertTriangle, Info, Lock, Send, Loader2 } from "lucide-react";

const PAYMENT_METHODS = [
  { value: "bank-transfer", label: "Bank Transfer" },
  { value: "cheque", label: "Cheque" },
  { value: "cash", label: "Cash Payment" },
  { value: "mobile-money", label: "Mobile Money" },
];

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

type InitialPayment = {
  type?: string;
  amount?: number;
  description?: string;
  vendorName?: string;
  bankName?: string;
  accountName?: string;
  accountNumber?: string;
};

export default function NewPaymentRequest({
  onSuccess,
  initial,
}: {
  onSuccess?: () => void;
  initial?: InitialPayment;
}) {
  const { toast } = useToast();
  const { user, member } = useAuth();
  const currentUserId = user?.id ?? "";
  const currentUserName = member
    ? `${member.other_names ?? ""} ${member.surname ?? ""}`.trim()
    : (user?.email ?? "User");

  const { getAllAccounts, getAccountTotals, refresh: refreshAccounts } = useAccounts();
  const paymentTypes = useMemo(() => getPaymentTypes().filter((pt) => pt.isActive), []);
  const allAccounts = useMemo(() => getAllAccounts(), [getAllAccounts]);

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [administrators, setAdministrators] = useState<StaffUser[]>([]);
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [banks, setBanks] = useState<Bank[]>([]);
  const [softwareConfig, setSoftwareConfig] = useState<SoftwareBillingConfig | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    void refreshAccounts();
  }, [refreshAccounts]);

  useEffect(() => {
    listSuppliers().then((s) => setSuppliers(s.filter((x) => x.is_active))).catch(() => {});
    listAdminUsers().then((users) => setAdministrators(users.filter((a) => String(a.userId) !== String(user?.id ?? "")))).catch(() => {});
    listMembers().then((m) => setMembers(m.filter((x) => x.status !== "Closed"))).catch(() => {});
    listBanks(true).then(setBanks).catch(() => {});
    getSoftwareBillingConfig().then(setSoftwareConfig).catch(() => {});
  }, [user?.id]);

  const [formType, setFormType] = useState<string>(initial?.type || paymentTypes[0]?.id || "vendor");
  const [formVendorId, setFormVendorId] = useState("");
  const [formExpenseAccount, setFormExpenseAccount] = useState("");
  const [formPayeeMemberId, setFormPayeeMemberId] = useState("");
  const [formAmount, setFormAmount] = useState(
    initial?.amount ? formatAmountInput(String(initial.amount)) : "",
  );
  const [formPaymentDate, setFormPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [formDescription, setFormDescription] = useState(initial?.description ?? "");
  const [formPaymentMethod, setFormPaymentMethod] = useState("");
  const [formReference, setFormReference] = useState("");
  const [formBankName, setFormBankName] = useState(initial?.bankName ?? "");
  const [formAccountName, setFormAccountName] = useState(initial?.accountName ?? "");
  const [formAccountNumber, setFormAccountNumber] = useState(initial?.accountNumber ?? "");
  const [formVerifierId, setFormVerifierId] = useState("");

  const expenseAccounts = useMemo(
    () => allAccounts.filter((a) => a.categorySlug === "expenses"),
    [allAccounts]
  );
  const staffAdvancesAccount = useMemo(
    () => allAccounts.find((a) => a.name.toLowerCase().includes("staff advance")) ?? null,
    [allAccounts]
  );

  const selectedPaymentType = useMemo(
    () => paymentTypes.find((pt) => pt.id === formType) || null,
    [paymentTypes, formType]
  );
  const selectedVendor = useMemo(
    () => suppliers.find((s) => s.id === formVendorId) ?? null,
    [suppliers, formVendorId]
  );
  const selectedMember = useMemo(
    () => members.find((m) => m.id === formPayeeMemberId) ?? null,
    [members, formPayeeMemberId]
  );
  const selectedExpense = useMemo(
    () => expenseAccounts.find((a) => a.code === formExpenseAccount) ?? null,
    [expenseAccounts, formExpenseAccount]
  );

  const isVendor = !!selectedPaymentType?.requires.vendor;
  const isExpense = !!selectedPaymentType?.requires.expenseAccount;
  const isCashAdvance = !!selectedPaymentType?.requires.member;
  const isSoftware = formType === "software";
  const bankLocked = isVendor || isCashAdvance;

  useEffect(() => {
    if (!isSoftware || !softwareConfig) return;
    const account = softwareConfig.bank_accounts?.[0];
    if (!account) return;
    setFormBankName((value) => value || account.bank_name);
    setFormAccountName((value) => value || account.account_name);
    setFormAccountNumber((value) => value || account.account_number);
  }, [isSoftware, softwareConfig]);

  const vendorBalance = Number(selectedVendor?.account_balance ?? 0);
  const expenseBalance = formExpenseAccount ? getAccountTotals(formExpenseAccount).balance : 0;
  const softwarePayable = softwareConfig?.payable_account ?? null;
  const softwarePayableBalance = softwarePayable ? getAccountTotals(softwarePayable.code).balance : 0;
  const amount = numberFromInput(formAmount);

  const availableVerifiers = useMemo(() => {
    const seen = new Set<string>();
    return administrators.filter((a) => {
      if (!a.userId || seen.has(a.userId)) return false;
      if (a.userId === currentUserId) return false;
      if (selectedMember?.user_id && a.userId === selectedMember.user_id) return false;
      seen.add(a.userId);
      return true;
    });
  }, [administrators, selectedMember, currentUserId]);

  const debitAccountLabel = isVendor
    ? selectedVendor?.account_code
      ? `${selectedVendor.account_code} — Vendor payable`
      : "Vendor payable account not linked"
    : isExpense
      ? selectedExpense
        ? `${selectedExpense.code} — ${selectedExpense.name}`
        : "Select an expense account"
      : isSoftware
        ? softwarePayable
          ? `${softwarePayable.code} — ${softwarePayable.name}`
          : "Software Licensing Payable"
        : staffAdvancesAccount
          ? `${staffAdvancesAccount.code} — ${staffAdvancesAccount.name}`
          : "Cash Advance account is missing";

  const handleMemberChange = (memberId: string) => {
    setFormPayeeMemberId(memberId);
    setFormVerifierId("");
    const m = members.find((x) => x.id === memberId);
    if (m) {
      setFormBankName(m.bank_name ?? "");
      setFormAccountName(m.bank_account_name ?? "");
      setFormAccountNumber(m.bank_account_no ?? "");
    }
  };

  const handleVendorChange = (vendorId: string) => {
    setFormVendorId(vendorId);
    const vendor = suppliers.find((s) => s.id === vendorId);
    if (vendor) {
      setFormBankName(vendor.bank_name ?? "");
      setFormAccountName(vendor.bank_account_name ?? "");
      setFormAccountNumber(vendor.bank_account_no ?? "");
    }
  };

  const reset = () => {
    setFormType(paymentTypes[0]?.id || "vendor");
    setFormVendorId(""); setFormExpenseAccount(""); setFormPayeeMemberId("");
    setFormAmount(""); setFormPaymentDate(new Date().toISOString().slice(0, 10));
    setFormDescription(""); setFormPaymentMethod("");
    setFormReference(""); setFormBankName(""); setFormAccountName("");
    setFormAccountNumber(""); setFormVerifierId("");
  };

  const handleCreate = () => {
    if (!isFormValid) {
      toast({
        title: "Cannot submit yet",
        description: missingFields.length ? `Missing: ${missingFields.join(", ")}.` : "Check the payment details.",
        variant: "destructive",
      });
      return;
    }
    setConfirmOpen(true);
  };

  const submitPayment = async () => {
    const selectedVerifier = administrators.find((a) => a.userId === formVerifierId);
    const kind: PaymentRequestKind = isSoftware
      ? "software"
      : isCashAdvance ? "cash-advance" : "vendor-expense";

    const payload: PaymentRequestPayload = {
      type: kind,
      description: formDescription,
      amount,
      paymentDate: formPaymentDate,
      paymentMethod: formPaymentMethod,
      reference: formReference || undefined,
      bankName: formBankName,
      accountName: formAccountName,
      accountNumber: formAccountNumber,
      ...(isSoftware ? {
        vendorName: softwareConfig?.licensor_name || initial?.vendorName || undefined,
      } : {}),
      ...(isVendor ? {
        vendorId: formVendorId || undefined,
        vendorName: selectedVendor?.name || undefined,
      } : {}),
      ...(isExpense ? {
        expenseAccountCode: formExpenseAccount || undefined,
        expenseAccountName: selectedExpense?.name || undefined,
      } : {}),
      ...(isCashAdvance ? {
        payeeUserId: selectedMember?.user_id ?? undefined,
        payeeName: selectedMember?.full_name ?? "",
      } : {}),
      createdBy: currentUserId,
      createdByName: currentUserName,
      verifierId: formVerifierId,
      verifierName: selectedVerifier ? `${selectedVerifier.firstName} ${selectedVerifier.lastName}`.trim() : "",
      paymentTypeId: selectedPaymentType?.id,
      comments: [],
    };

    setBusy(true);
    try {
      const created = await submitPaymentRequest(currentUserId || null, payload);
      toast({
        title: "Payment Request Created",
        description: `Request ${created.id.slice(0, 8).toUpperCase()} sent to ${payload.verifierName || "an administrator"} for verification.`,
      });
      setConfirmOpen(false);
      reset();
      onSuccess?.();
    } catch (e) {
      toast({ title: "Submission failed", description: (e as Error).message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const hasBankDetails = formBankName.trim().length > 0
    && formAccountName.trim().length > 0
    && formAccountNumber.trim().length > 0;
  const vendorHasCredit = isVendor && vendorBalance > 0;
  const amountWithinVendorBalance = !isVendor || amount <= vendorBalance;
  const advanceAccountReady = !isCashAdvance || !!staffAdvancesAccount;
  const softwarePayableReady = !isSoftware || !!softwarePayable;
  const softwarePayableHasCredit = !isSoftware || softwarePayableBalance > 0;
  const amountWithinSoftwarePayable = !isSoftware || amount <= softwarePayableBalance;
  const missingFields = [
    amount <= 0 && "Payment amount",
    !formPaymentDate && "Payment date",
    !formDescription.trim() && "Description / purpose",
    !formPaymentMethod && "Payment method",
    !formVerifierId && (availableVerifiers.length ? "Verifier" : "Eligible verifier"),
    !hasBankDetails && "Bank details",
    isVendor && !formVendorId && "Vendor",
    isVendor && !!formVendorId && !vendorHasCredit && "Vendor with a credit balance",
    isVendor && !!formVendorId && vendorHasCredit && !amountWithinVendorBalance && "Amount within vendor balance",
    isExpense && !formExpenseAccount && "Expense account",
    isCashAdvance && !formPayeeMemberId && "Member payee",
    isCashAdvance && !advanceAccountReady && "Cash Advance account",
    isSoftware && !softwarePayableReady && "Software Licensing Payable account",
    isSoftware && softwarePayableReady && !softwarePayableHasCredit && "Outstanding Software Licensing Payable balance",
    isSoftware && softwarePayableHasCredit && !amountWithinSoftwarePayable && "Amount within Software Licensing Payable balance",
  ].filter(Boolean) as string[];

  const isFormValid = missingFields.length === 0;

  const selectedVerifierName = () => {
    const verifier = administrators.find((a) => a.userId === formVerifierId);
    return verifier ? `${verifier.firstName} ${verifier.lastName}`.trim() : "-";
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-2">
          <Label>Payment Type</Label>
          <Select value={formType} onValueChange={(v) => {
            setFormType(v);
            setFormVendorId(""); setFormExpenseAccount(""); setFormPayeeMemberId("");
            setFormBankName(""); setFormAccountName(""); setFormAccountNumber(""); setFormVerifierId("");
          }}>
            <SelectTrigger><SelectValue placeholder="Select payment type" /></SelectTrigger>
            <SelectContent>
              {paymentTypes.map((pt) => (
                <SelectItem key={pt.id} value={pt.id}>{pt.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {isVendor && (
          <div className="space-y-2">
            <Label>Vendor</Label>
            <Select value={formVendorId} onValueChange={handleVendorChange}>
              <SelectTrigger><SelectValue placeholder="Select a vendor" /></SelectTrigger>
              <SelectContent>
                {suppliers.map((s) => (
                  <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        {isExpense && (
          <div className="space-y-2">
            <Label>Expense Account</Label>
            <Select value={formExpenseAccount} onValueChange={setFormExpenseAccount}>
              <SelectTrigger><SelectValue placeholder="Select expense account" /></SelectTrigger>
              <SelectContent>
                {expenseAccounts.map((a) => (
                  <SelectItem key={a.code} value={a.code}>{a.code} — {a.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        {isCashAdvance && (
          <div className="space-y-2">
            <Label>Member (Payee)</Label>
            <Select value={formPayeeMemberId} onValueChange={handleMemberChange}>
              <SelectTrigger><SelectValue placeholder="Select member" /></SelectTrigger>
              <SelectContent>
                {members.map((m) => (
                  <SelectItem key={m.id} value={m.id}>{m.staff_id} — {m.full_name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>

      <div className="rounded-lg border bg-muted/30 p-3 text-sm">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-muted-foreground">Debit account</p>
            <p className="font-mono text-sm">{debitAccountLabel}</p>
          </div>
          <div className="text-right">
            <p className="text-xs font-medium text-muted-foreground">
              {isVendor
                ? "Vendor credit balance"
                : isExpense
                  ? "Account balance"
                  : isSoftware
                    ? "Software Licensing Payable"
                    : "Holding credit"}
            </p>
            <p className="font-mono font-semibold">
              {isVendor
                ? `NGN ${formatAmount(vendorBalance)}`
                : isExpense
                  ? `NGN ${formatAmount(expenseBalance)}`
                  : isSoftware
                    ? `NGN ${formatAmount(softwarePayableBalance)}`
                    : "Payment Holding"}
            </p>
          </div>
        </div>
        {isVendor && !vendorHasCredit && formVendorId && (
          <p className="mt-2 flex items-center gap-1 text-xs text-destructive">
            <AlertTriangle className="h-3.5 w-3.5" /> This vendor has no credit balance. Payment cannot be requested.
          </p>
        )}
        {isCashAdvance && !advanceAccountReady && (
          <p className="mt-2 flex items-center gap-1 text-xs text-destructive">
            <AlertTriangle className="h-3.5 w-3.5" /> Cash Advance account is missing from the Chart of Accounts. Payment is blocked.
          </p>
        )}
        {isExpense && selectedExpense && (
          <p className="mt-2 text-xs text-muted-foreground">
            Expense balances are shown for information; expenses are not limited by a credit balance.
          </p>
        )}
        {isSoftware && !softwarePayableReady && (
          <p className="mt-2 flex items-center gap-1 text-xs text-destructive">
            <AlertTriangle className="h-3.5 w-3.5" /> Software Licensing Payable account is missing.
          </p>
        )}
        {isSoftware && softwarePayableReady && !softwarePayableHasCredit && (
          <p className="mt-2 flex items-center gap-1 text-xs text-destructive">
            <AlertTriangle className="h-3.5 w-3.5" /> There is no outstanding Software Licensing Payable balance.
          </p>
        )}
        {isSoftware && softwarePayableHasCredit && !amountWithinSoftwarePayable && (
          <p className="mt-2 flex items-center gap-1 text-xs text-destructive">
            <AlertTriangle className="h-3.5 w-3.5" /> Amount exceeds the Software Licensing Payable balance.
          </p>
        )}
      </div>

      <Separator />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="space-y-2">
          <Label>Amount (NGN)</Label>
          <Input
            inputMode="decimal"
            placeholder="0.00"
            value={formAmount}
            onChange={(e) => setFormAmount(formatAmountInput(e.target.value))}
          />
          {isVendor && formVendorId && (
            <p className={cn("text-[11px]", amountWithinVendorBalance ? "text-muted-foreground" : "text-destructive")}>
              Available vendor credit: NGN {formatAmount(vendorBalance)}
            </p>
          )}
        </div>
        <div className="space-y-2">
          <Label>Payment Date</Label>
          <DatePicker value={formPaymentDate} onChange={setFormPaymentDate} placeholder="Select payment date" />
        </div>
        <div className="space-y-2">
          <Label>Payment Method</Label>
          <Select value={formPaymentMethod} onValueChange={setFormPaymentMethod}>
            <SelectTrigger><SelectValue placeholder="Select method" /></SelectTrigger>
            <SelectContent>
              {PAYMENT_METHODS.map((m) => (
                <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="space-y-2">
        <Label>Description / Purpose</Label>
        <Textarea placeholder="Describe the purpose of this payment..." value={formDescription} onChange={(e) => setFormDescription(e.target.value)} rows={2} />
      </div>

      <div className="space-y-2">
        <Label>Reference (Optional)</Label>
        <Input placeholder="e.g. Invoice #, PO #" value={formReference} onChange={(e) => setFormReference(e.target.value)} />
      </div>

      <Separator />

      <div className="flex items-center justify-between">
        <p className="text-sm font-medium">Bank Details</p>
        {bankLocked && (
          <p className="flex items-center gap-1 text-xs text-muted-foreground">
            <Lock className="h-3.5 w-3.5" /> Auto-filled and locked
          </p>
        )}
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="space-y-2">
          <Label>Bank Name</Label>
          {bankLocked ? (
            <Input value={formBankName} readOnly className="bg-muted" />
          ) : (
            <Select value={formBankName} onValueChange={setFormBankName}>
              <SelectTrigger><SelectValue placeholder="Select bank" /></SelectTrigger>
              <SelectContent>
                {banks.map((bank) => (
                  <SelectItem key={bank.id} value={bank.name}>{bank.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
        <div className="space-y-2">
          <Label>Account Name</Label>
          <Input value={formAccountName} onChange={(e) => setFormAccountName(e.target.value)} placeholder="Account name" readOnly={bankLocked} className={bankLocked ? "bg-muted" : ""} />
        </div>
        <div className="space-y-2">
          <Label>Account Number</Label>
          <Input value={formAccountNumber} onChange={(e) => setFormAccountNumber(e.target.value)} placeholder="Account number" readOnly={bankLocked} className={bankLocked ? "bg-muted" : ""} />
        </div>
      </div>

      <Separator />

      <div className="space-y-2">
        <Label>Send to Administrator for Verification</Label>
        <Select value={formVerifierId} onValueChange={setFormVerifierId}>
          <SelectTrigger><SelectValue placeholder={availableVerifiers.length ? "Select verifier" : "No eligible verifier"} /></SelectTrigger>
          <SelectContent>
            {availableVerifiers.map((a) => (
              <SelectItem key={a.userId} value={a.userId}>
                {a.firstName} {a.lastName}{a.staffId ? ` (${a.staffId})` : ""}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {availableVerifiers.length === 0 && (
          <p className="flex items-center gap-1 text-xs text-destructive">
            <AlertTriangle className="h-3.5 w-3.5" /> No eligible verifier is available. Ask another administrator to verify.
          </p>
        )}
        {selectedMember?.user_id && formVerifierId === selectedMember.user_id && (
          <p className="text-xs text-destructive">The selected payee cannot be the verifier.</p>
        )}
      </div>

      <div className="flex justify-end pt-1">
        <Button onClick={handleCreate} disabled={busy} className="gap-2">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          Submit Request
        </Button>
      </div>
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Confirm Payment Request</DialogTitle>
            <DialogDescription>Review the payment details before sending this request for verification.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-2 rounded-md border bg-muted/30 p-3">
              <span className="text-muted-foreground">Payment type</span><span className="font-medium">{selectedPaymentType?.label ?? (isSoftware ? "Software" : "-")}</span>
              <span className="text-muted-foreground">Payee</span><span className="font-medium">{isVendor ? selectedVendor?.name : isCashAdvance ? selectedMember?.full_name : isSoftware ? (softwareConfig?.licensor_name || formAccountName || "-") : formAccountName || "-"}</span>
              <span className="text-muted-foreground">Debit account</span><span className="font-mono text-xs">{debitAccountLabel}</span>
              <span className="text-muted-foreground">Amount</span><span className="font-mono font-semibold">NGN {formatAmount(amount)}</span>
              <span className="text-muted-foreground">Payment date</span><span>{formPaymentDate || "-"}</span>
              <span className="text-muted-foreground">Method</span><span>{PAYMENT_METHODS.find((m) => m.value === formPaymentMethod)?.label ?? formPaymentMethod}</span>
              <span className="text-muted-foreground">Bank</span><span>{formBankName || "-"}</span>
              <span className="text-muted-foreground">Account name</span><span>{formAccountName || "-"}</span>
              <span className="text-muted-foreground">Account number</span><span className="font-mono">{formAccountNumber || "-"}</span>
              <span className="text-muted-foreground">Purpose</span><span>{formDescription || "-"}</span>
              <span className="text-muted-foreground">Verifier</span><span>{selectedVerifierName()}</span>
            </div>
            <p className="text-xs text-muted-foreground">
              Approval will debit the selected account and credit Payment Holding. Payment will later debit Payment Holding and credit Cash Book.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOpen(false)} disabled={busy}>Back</Button>
            <Button onClick={submitPayment} disabled={busy} className="gap-2">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Confirm & Submit
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  );
}
