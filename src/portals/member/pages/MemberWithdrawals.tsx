import RequestAvailabilityNotice, { useRequestAvailability } from "@/portals/member/components/RequestAvailabilityNotice";

import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ArrowUpRight, Banknote, AlertTriangle } from "lucide-react";
import { Card, CardContent } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/shared/ui/dialog";
import { Input } from "@/shared/ui/input";
import { Checkbox } from "@/shared/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { useMemberAuth } from "@/portals/member/context/MemberAuthContext";
import { useAuth } from "@/shared/AuthContext";
import { defaultBanks } from "@/shared/data/banks";
import { formatAmount } from "@/shared/utils/formatAmount";
import { toast } from "sonner";
import { submitWithdrawalRequest, listMyWithdrawalRequests, type WithdrawalRequestRow } from "@/shared/services/requests";
import { getMember, type MemberRow } from "@/shared/services/members";
import { ProfilePhotoGateNotice, useHasProfilePhoto } from "@/portals/member/components/ProfilePhotoGate";

function formatAmountInput(value: string): string {
  const digits = value.replace(/\D/g, "");
  return digits ? Number(digits).toLocaleString("en-NG") : "";
}

function parseAmountInput(value: string): number {
  return Number(value.replace(/,/g, "")) || 0;
}

const MemberWithdrawals = () => {
  const { member } = useMemberAuth();
  const { member: dbMember, user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [consent, setConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [requests, setRequests] = useState<WithdrawalRequestRow[]>([]);
  const [profile, setProfile] = useState<MemberRow | null>(null);
  const hasPhoto = useHasProfilePhoto();

  // Pull bank details from the full member profile — user cannot change them here.
  useEffect(() => {
    if (!dbMember?.id) return;
    getMember(dbMember.id).then(setProfile).catch(() => setProfile(null));
  }, [dbMember?.id]);

  // Opening the form directly from Home / Savings: consume the query once so a
  // close does not immediately reopen it.
  useEffect(() => {
    if (searchParams.get("request") !== "true" || open) return;
    setOpen(true);
    const next = new URLSearchParams(searchParams);
    next.delete("request");
    setSearchParams(next, { replace: true });
  }, [searchParams, open, setSearchParams]);

  const bankName = profile?.bank_name ?? (dbMember as any)?.bank_name ?? "";
  const accountNumber = profile?.bank_account_no ?? (dbMember as any)?.bank_account_no ?? "";
  const accountName = profile?.bank_account_name ?? (dbMember as any)?.bank_account_name ?? "";
  const bankDetailsComplete = Boolean(bankName && accountNumber && accountName);

  const refresh = async () => {
    if (!dbMember?.id) return;
    try {
      const all = await listMyWithdrawalRequests();
      setRequests(all);
    } catch {
      /* ignore */
    }
  };

  useEffect(() => { void refresh(); }, [dbMember?.id]);

  const requestAvailability = useRequestAvailability("withdrawal");
  if (!member) return null;

  const numAmount = parseAmountInput(amount);
  const adminCharge = numAmount > 0 ? Math.round((100 + numAmount * 0.001) * 100) / 100 : 0;
  const totalDebit = numAmount + adminCharge;

  const canSubmit = hasPhoto && numAmount > 0 && bankDetailsComplete && consent && totalDebit <= member.balances.monthlySavings;

  const handleSubmit = async () => {
    if (!canSubmit || submitting) return;
    setSubmitting(true);
    try {
      await submitWithdrawalRequest(dbMember?.id ?? null, user?.id ?? null, {
        staffId: member.memberId,
        fullName: member.fullName,
        phone: member.telephone,
        location: member.location,
        requestedAmount: numAmount,
        adminCharge,
        personalAccount: { bankName, accountName, accountNumber },
      });
      toast.success("Withdrawal request submitted!");
      setOpen(false);
      setAmount(""); setConsent(false);
      await refresh();
    } catch (e) {
      toast.error("Submission failed", { description: (e as Error).message });
    } finally {
      setSubmitting(false);
    }
  };

  const statusColor = (s: string) => {
    switch (s) {
      case "Pending": return "secondary";
      case "Approved": return "default";
      case "Paid": return "default";
      case "Reversed": return "destructive";
      case "Rejected": return "destructive";
      default: return "outline" as const;
    }
  };

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-2xl app-stagger">
      {!requestAvailability.loading && !requestAvailability.open && (
        <RequestAvailabilityNotice message={requestAvailability.message} />
      )}
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-foreground">Withdrawals</h1>
        <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) setConsent(false); }}>
          <DialogTrigger asChild>
            <Button className="app-press shrink-0 rounded-full bg-gradient-to-r from-primary to-primary/80 px-5 font-semibold shadow-md shadow-primary/25 transition-all hover:-translate-y-0.5 hover:shadow-lg hover:brightness-105">
              <ArrowUpRight className="mr-1.5 h-4 w-4" />
              Withdraw
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Request Withdrawal</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 pt-2">
              {!hasPhoto && <ProfilePhotoGateNotice action="a withdrawal request" />}
              <Card className="bg-primary/5 border-primary/20">
                <CardContent className="p-3 flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">Available Savings</span>
                  <span className="font-bold text-foreground">₦{formatAmount(member.balances.monthlySavings)}</span>
                </CardContent>
              </Card>

              <div className="space-y-2">
                <label className="text-sm font-medium">Amount (₦)</label>
                <Input
                  type="text"
                  inputMode="numeric"
                  value={amount}
                  placeholder="0"
                  onChange={(e) => {
                    setAmount(formatAmountInput(e.target.value));
                    setConsent(false);
                  }}
                />
              </div>

              <Card className="bg-muted/30 border">
                <CardContent className="p-3 space-y-1 text-xs">
                  <p className="font-semibold text-foreground">Payout Account (from your profile)</p>
                  {bankDetailsComplete ? (
                    <div className="text-muted-foreground space-y-0.5">
                      <p><span className="text-foreground">{bankName}</span></p>
                      <p>{accountNumber} — {accountName}</p>
                    </div>
                  ) : (
                    <p className="text-destructive">
                      Bank details missing. Update your profile before requesting a withdrawal.
                    </p>
                  )}
                </CardContent>
              </Card>

              {numAmount > 0 && (
                <Card className="border-orange-200 bg-orange-50/50">
                  <CardContent className="p-4 space-y-2">
                    <div className="flex items-center gap-2 mb-1">
                      <AlertTriangle className="h-4 w-4 text-orange-600" />
                      <p className="text-sm font-semibold text-orange-800">Charge Breakdown</p>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Withdrawal Amount</span>
                      <span>₦{formatAmount(numAmount)}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Admin Charge (₦100 + 0.1%)</span>
                      <span>₦{formatAmount(adminCharge)}</span>
                    </div>
                    <div className="border-t pt-2 flex justify-between text-sm font-bold">
                      <span>Total Amount to be Debited</span>
                      <span className={totalDebit > member.balances.monthlySavings ? "text-destructive" : "text-foreground"}>
                        ₦{formatAmount(totalDebit)}
                      </span>
                    </div>
                    {totalDebit > member.balances.monthlySavings && (
                      <p className="text-xs text-destructive">Total exceeds your available savings balance.</p>
                    )}
                  </CardContent>
                </Card>
              )}

              {numAmount > 0 && totalDebit <= member.balances.monthlySavings && (
                <div className="flex items-start gap-3 p-3 bg-muted/40 rounded-lg">
                  <Checkbox id="consent" checked={consent} onCheckedChange={(v) => setConsent(v === true)} className="mt-0.5" />
                  <label htmlFor="consent" className="text-xs leading-relaxed text-muted-foreground cursor-pointer">
                    I agree that <strong className="text-foreground">₦{formatAmount(totalDebit)}</strong> will be charged to my savings (₦{formatAmount(numAmount)} withdrawal + ₦{formatAmount(adminCharge)} admin charge).
                  </label>
                </div>
              )}

              <Button className="w-full" onClick={handleSubmit} disabled={!canSubmit || submitting}>
                {submitting ? "Submitting…" : "Submit Request"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardContent className="p-4">
          <p className="text-sm font-medium text-foreground mb-3">Account Summary</p>
          <div className="grid grid-cols-2 gap-3 text-center">
            <div className="bg-muted/30 rounded-lg p-3">
              <p className="text-xs text-muted-foreground">Savings</p>
              <p className="text-sm font-bold text-primary">₦{formatAmount(member.balances.monthlySavings)}</p>
            </div>
            <div className="bg-muted/30 rounded-lg p-3">
              <p className="text-xs text-muted-foreground">Loans Outstanding</p>
              <p className="text-sm font-bold text-destructive">₦{formatAmount(member.balances.outstandingLoans)}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <div>
        <h2 className="text-sm font-semibold text-foreground mb-3">Request History</h2>
        <div className="space-y-2">
          {requests.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center">
                <Banknote className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
                <p className="text-sm text-muted-foreground">No withdrawal requests yet</p>
              </CardContent>
            </Card>
          ) : requests.map((req) => (
            <Card key={req.id}>
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold">₦{formatAmount(req.payload.requestedAmount)}</p>
                  <p className="text-xs text-muted-foreground">{new Date(req.createdAt).toLocaleDateString("en-GB")}</p>
                  <p className="text-xs text-muted-foreground">{req.payload.personalAccount?.bankName} — {req.payload.personalAccount?.accountNumber}</p>
                  {req.paymentNo && (
                    <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">{req.paymentNo}</p>
                  )}
                </div>
                <Badge variant={statusColor(req.paymentStatus ?? req.status) as any}>
                  {req.paymentStatus === "Paid" || req.paymentStatus === "Reversed"
                    ? req.paymentStatus
                    : req.status}
                </Badge>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
};

export default MemberWithdrawals;
