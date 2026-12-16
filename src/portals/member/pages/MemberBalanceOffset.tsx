import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, ArrowRightLeft, Loader2 } from "lucide-react";
import { useMemberAuth } from "@/portals/member/context/MemberAuthContext";
import { useAuth } from "@/shared/AuthContext";
import { getMemberAccountBalances, type MemberAccountBalance } from "@/shared/services/memberAccounts";
import {
  listOffsetRequestsForMember,
  submitOffsetRequest,
  type OffsetRequestRow,
} from "@/shared/services/offsetRequests";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { Badge } from "@/shared/ui/badge";
import { Checkbox } from "@/shared/ui/checkbox";
import { formatAmount } from "@/shared/utils/formatAmount";
import { toast } from "sonner";

const LOAN_OR_PURCHASE = new Set([
  "regular_loans", "special_loans", "ram_loans", "admin_loans", "credit_sales",
]);

function accountLabel(account: { name: string; linkedLedgerType: string | null }) {
  const type = String(account.linkedLedgerType ?? "").toLowerCase();
  const known: Record<string, string> = {
    monthly_savings: "Monthly Savings",
    target_savings: "Target Savings",
    regular_loans: "Regular Loans",
    special_loans: "Special Loans",
    ram_loans: "RAM Loans",
    admin_loans: "Administrator Loans",
    credit_sales: "Credit Purchases",
  };
  if (known[type]) return known[type];
  // Strip the member-name prefix used in account names: "Name — Monthly Savings".
  const parts = account.name.split(/[—–]/);
  return (parts.length > 1 ? parts[parts.length - 1] : account.name).trim();
}

function formatMoneyInput(value: string) {
  const clean = value.replace(/[^\d.]/g, "");
  const [whole, ...rest] = clean.split(".");
  const decimals = rest.join("").slice(0, 2);
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return decimals.length || clean.includes(".") ? `${grouped}.${decimals}` : grouped;
}

export default function MemberBalanceOffset() {
  const { member } = useMemberAuth();
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const requestedTarget = searchParams.get("target") ?? "";
  const [accounts, setAccounts] = useState<MemberAccountBalance[]>([]);
  const [requests, setRequests] = useState<OffsetRequestRow[]>([]);
  const [sourceId, setSourceId] = useState("");
  const [targetId, setTargetId] = useState("");
  const [amount, setAmount] = useState("");
  const [fullLiability, setFullLiability] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!member?.id) return;
    setLoading(true);
    Promise.all([getMemberAccountBalances(member.id), listOffsetRequestsForMember(member.id)])
      .then(([balances, history]) => {
        setAccounts(balances.accounts);
        setRequests(history);
        if (requestedTarget && balances.accounts.some((account) => account.id === requestedTarget && account.balance > 0)) {
          setTargetId(requestedTarget);
        }
      })
      .catch((error) => toast.error("Could not load balances", { description: error.message }))
      .finally(() => setLoading(false));
  }, [member?.id, requestedTarget]);

  const savings = useMemo(
    () => accounts.filter((account) => /savings/i.test(account.linkedLedgerType ?? "") && account.balance > 0),
    [accounts],
  );
  const obligations = useMemo(
    () => accounts.filter((account) => LOAN_OR_PURCHASE.has(account.linkedLedgerType ?? "") && account.balance > 0),
    [accounts],
  );
  const source = savings.find((account) => account.id === sourceId);
  const target = obligations.find((account) => account.id === targetId);
  const fullValue = target?.balance ?? 0;
  const numericAmount = fullLiability ? fullValue : (Number(amount.replace(/,/g, "")) || 0);
  const maxAmount = Math.min(source?.balance ?? 0, target?.balance ?? 0);
  const canUseFull = !!source && !!target && fullValue > 0 && fullValue <= source.balance;
  const valid = !!source && !!target && numericAmount > 0 && numericAmount <= maxAmount;

  async function handleSubmit() {
    if (!member || !source || !target || !valid || submitting) return;
    setSubmitting(true);
    try {
      const next = await submitOffsetRequest({
        memberId: member.id,
        submittedBy: user?.id ?? null,
        amount: numericAmount,
        source: { id: source.id, code: source.code, name: accountLabel(source) },
        target: { id: target.id, code: target.code, name: accountLabel(target) },
        memberName: member.fullName,
        staffId: member.memberId,
      });
      setRequests((rows) => [next, ...rows]);
      setAmount("");
      setFullLiability(false);
      toast.success("Offset request submitted", {
        description: `${next.reference ?? "Request"} is awaiting staff approval.`,
      });
    } catch (error: any) {
      toast.error("Could not submit offset", { description: error.message });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="p-4 md:p-6 space-y-5 max-w-2xl">
      <Link to="/members/dashboard" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Back to Home
      </Link>

      <div>
        <h1 className="text-xl font-bold text-foreground">Balance Offset</h1>
        <p className="mt-1 text-xs text-muted-foreground">
          Apply part or all of your savings to a loan or purchase balance.
        </p>
      </div>

      {loading ? (
        <div className="py-10 text-center text-muted-foreground"><Loader2 className="mx-auto h-5 w-5 animate-spin" /></div>
      ) : (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-sm"><ArrowRightLeft className="h-4 w-4" /> New Offset Request</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>From Savings</Label>
                <Select value={sourceId} onValueChange={(value) => { setSourceId(value); setFullLiability(false); setAmount(""); }}>
                  <SelectTrigger><SelectValue placeholder="Select savings account" /></SelectTrigger>
                  <SelectContent>
                    {savings.map((account) => (
                      <SelectItem key={account.id} value={account.id}>
                        {accountLabel(account)} — ₦{formatAmount(account.balance)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Offset Against</Label>
                <Select value={targetId} onValueChange={(value) => { setTargetId(value); setFullLiability(false); setAmount(""); }}>
                  <SelectTrigger><SelectValue placeholder="Select loan or purchase" /></SelectTrigger>
                  <SelectContent>
                    {obligations.map((account) => (
                      <SelectItem key={account.id} value={account.id}>
                        {accountLabel(account)} — ₦{formatAmount(account.balance)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Amount</Label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">NGN</span>
                <Input
                  value={fullLiability ? formatMoneyInput(String(fullValue)) : amount}
                  onChange={(e) => setAmount(formatMoneyInput(e.target.value))}
                  inputMode="decimal"
                  className="pl-12"
                  placeholder="0.00"
                  disabled={fullLiability}
                />
              </div>
              <label className={`flex items-center gap-2 text-sm ${canUseFull ? "text-muted-foreground" : "text-muted-foreground/60"}`}>
                <Checkbox
                  checked={fullLiability}
                  disabled={!canUseFull}
                  onCheckedChange={(checked) => {
                    setFullLiability(checked === true);
                    if (checked) setAmount("");
                  }}
                />
                Use full outstanding liability ({formatAmount(fullValue)})
              </label>
              <div className="space-y-0.5 text-[11px] leading-5 text-muted-foreground">
                <p>Savings available: ₦{formatAmount(source?.balance ?? 0)}</p>
                <p>Liability outstanding: ₦{formatAmount(target?.balance ?? 0)}</p>
                <p>Maximum offset: ₦{formatAmount(maxAmount)}</p>
              </div>
              {!canUseFull && source && target && fullValue > source.balance ? (
                <p className="text-xs text-muted-foreground">
                  The full liability exceeds this savings account. Enter a partial amount instead.
                </p>
              ) : null}
              {numericAmount > 0 && !valid && <p className="text-xs text-destructive">Amount must be between ₦0.01 and ₦{formatAmount(maxAmount)}.</p>}
            </div>
            {savings.length === 0 || obligations.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                You need both a savings balance and an outstanding loan or purchase to use this service.
              </p>
            ) : null}
            <Button onClick={handleSubmit} disabled={!valid || submitting} className="w-full">
              {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Submit Request
            </Button>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">Offset History</CardTitle></CardHeader>
        <CardContent>
          {requests.length === 0 ? (
            <p className="text-xs text-muted-foreground">No offset requests yet.</p>
          ) : (
            <div className="space-y-2">
              {requests.map((row) => (
                <div key={row.id} className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium">
                      {row.payload.targetName
                        ? row.payload.targetName.split(/[—–]/).pop()?.trim()
                        : "Balance offset"}
                    </p>
                    <p className="text-[11px] text-muted-foreground">{row.reference ?? "Pending reference"}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono">₦{formatAmount(row.amount)}</p>
                    <Badge variant="outline" className="mt-1 text-[10px]">{row.status}</Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
