import RequestAvailabilityNotice, { useRequestAvailability } from "@/portals/member/components/RequestAvailabilityNotice";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Landmark, Info } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { Input } from "@/shared/ui/input";
import DatePicker from "@/shared/ui/date-picker";
import { Label } from "@/shared/ui/label";
import { Button } from "@/shared/ui/button";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/shared/ui/select";
import { toast } from "sonner";
import { useAuth } from "@/shared/AuthContext";
import { listBanks, type Bank } from "@/shared/services/banks";
import { getAppSettings, type AppSettings } from "@/shared/services/appSettings";
import { submitDirectDepositRequest } from "@/shared/services/requests";
import { formatAmount } from "@/shared/utils/formatAmount";
import { ProfilePhotoGateNotice, useHasProfilePhoto } from "@/portals/member/components/ProfilePhotoGate";

const PURPOSES = [
  { v: "Monthly Savings",  depositTo: "monthly-savings" },
  { v: "Target Savings",   depositTo: "special-deposit" },
  { v: "Loan Repayment",   depositTo: "special-deposit" },
  { v: "Registration Fee", depositTo: "special-deposit" },
  { v: "Other",            depositTo: "special-deposit" },
] as const;

export default function MemberDirectDeposit() {
  const navigate = useNavigate();
  const { member, user } = useAuth();

  const [banks, setBanks] = useState<Bank[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);

  const [amount, setAmount] = useState("");
  const [depositDate, setDepositDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [bankName, setBankName] = useState("");
  const [bankReference, setBankReference] = useState("");
  const [purpose, setPurpose] = useState<(typeof PURPOSES)[number]["v"]>("Monthly Savings");
  const [submitting, setSubmitting] = useState(false);
  const hasPhoto = useHasProfilePhoto();

  useEffect(() => {
    listBanks(true).then(setBanks).catch(() => setBanks([]));
    getAppSettings().then(setSettings).catch(() => {});
  }, []);

  // Every confirmed deposit lands in monthly savings first; purpose is informational.
  const depositTo = "monthly-savings";
  const todayStr = new Date().toISOString().slice(0, 10);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    const amt = Number(amount);
    if (!(amt > 0)) return toast.error("Enter a valid amount");
    if (!depositDate)  return toast.error("Select the deposit date");
    if (!bankName)     return toast.error("Select your bank (the payer's bank)");
    if (!bankReference.trim()) return toast.error("Enter the bank reference / teller number");
    if (!member?.id)   return toast.error("Member profile not found");

    setSubmitting(true);
    try {
      await submitDirectDepositRequest(member.id, user?.id ?? null, {
        staffId: member.staff_id,
        fullName: `${member.surname} ${member.other_names}`.trim(),
        phone: (member as any).phone ?? "",
        location: (member as any).location ?? "",
        depositDate,
        amount: amt,
        purpose,
        depositTo,
        bankReference: bankReference.trim(),
        bankName,
      });
      toast.success("Direct deposit submitted", {
        description: "Admin will verify and post it to your account.",
      });
      navigate("/members/dashboard");
    } catch (e) {
      toast.error("Submission failed", { description: (e as Error).message });
    } finally {
      setSubmitting(false);
    }
  }

  const requestAvailability = useRequestAvailability("direct-deposit");
  return (
    <div className="p-4 md:p-6 space-y-4 max-w-2xl app-stagger">
      {!requestAvailability.loading && !requestAvailability.open && (
        <RequestAvailabilityNotice message={requestAvailability.message} />
      )}
      <button
        className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
        onClick={() => navigate(-1)}
      >
        <ArrowLeft className="h-4 w-4" /> Back
      </button>

      <div>
        <h1 className="text-lg font-bold text-foreground">Submit a Direct Deposit</h1>
        <p className="text-sm text-muted-foreground">
          For payments you have already made into the cooperative bank account.
        </p>
      </div>

      {!hasPhoto && <ProfilePhotoGateNotice action="a deposit notification" />}

      {settings?.receiving_bank && (
        <Card className="border-primary/20 bg-primary/5">
          <CardContent className="p-4 flex items-start gap-3">
            <Landmark className="h-5 w-5 text-primary shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-semibold text-foreground">Cooperative Receiving Account</p>
              <p className="text-muted-foreground">
                {settings.receiving_bank} — {settings.receiving_account_number}
              </p>
              <p className="text-muted-foreground">{settings.receiving_account_name}</p>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">Payment Details</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Amount (₦) *</Label>
                <Input
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))}
                  placeholder="0.00"
                />
                {amount && Number(amount) > 0 && (
                  <p className="text-[11px] text-muted-foreground">
                    ₦{formatAmount(Number(amount))}
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Deposit Date *</Label>
                <DatePicker
                  value={depositDate}
                  max={todayStr}
                  onChange={setDepositDate}
                  placeholder="Select deposit date"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Payer's Bank *</Label>
              <Select value={bankName} onValueChange={setBankName}>
                <SelectTrigger><SelectValue placeholder="Select bank" /></SelectTrigger>
                <SelectContent>
                  {banks.map((b) => (
                    <SelectItem key={b.id} value={b.name}>{b.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Bank Reference / Teller No. *</Label>
              <Input
                value={bankReference}
                onChange={(e) => setBankReference(e.target.value)}
                placeholder="e.g. TRF-12345"
              />
              <p className="text-[11px] text-muted-foreground">
                Any reference the bank issued (transfer ref, teller number, transaction ID).
              </p>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Purpose *</Label>
              <Select value={purpose} onValueChange={(v) => setPurpose(v as typeof purpose)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PURPOSES.map((p) => (
                    <SelectItem key={p.v} value={p.v}>{p.v}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-start gap-2 p-2.5 rounded-lg bg-muted/40 border">
              <Info className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
              <p className="text-[11px] text-muted-foreground">
                Your submission becomes a <strong className="text-foreground">Direct Deposit request</strong>.
                An accountant will verify against the bank statement before posting it to your account.
              </p>
            </div>

            <Button type="submit" className="w-full h-11" disabled={submitting || !hasPhoto}>
              {submitting ? "Submitting…" : "Submit Direct Deposit"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
