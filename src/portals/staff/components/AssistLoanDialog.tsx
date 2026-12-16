import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle, ChevronLeft, ChevronRight, Clock, Info, Loader2, Plus, Search, Trash2, X, XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Label } from "@/shared/ui/label";
import { Input } from "@/shared/ui/input";
import { Textarea } from "@/shared/ui/textarea";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import { Card, CardContent } from "@/shared/ui/card";
import { Checkbox } from "@/shared/ui/checkbox";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/shared/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import LoanProgressStepper from "@/shared/components/LoanProgressStepper";
import type { MemberRow } from "@/shared/services/members";
import { listGuarantorCandidates, type GuarantorCandidate } from "@/shared/services/members";
import { getMemberAccountBalances, type MemberBalances } from "@/shared/services/memberAccounts";
import { listBanks, type Bank } from "@/shared/services/banks";
import {
  submitLoanRequest, listActiveLoansForMember, listLoanRequestsForMember, type LoanPayload,
} from "@/shared/services/requests";
import {
  fetchAvailableLoanTypes, fetchLoanLedgerTypes, type LoanTypeOption, type LoanLedgerType,
} from "@/shared/services/loanTypes";
import {
  fetchProfitRateBands, formatProfitRate, profitRateForTenor, quoteForTenor, type ProfitRateBand,
} from "@/shared/services/profitRates";
import {
  DEFAULT_SALARY_TRANCHES, getAppSettings, salaryTranchesFromSettings, type SalaryTranche,
} from "@/shared/services/appSettings";
import { loadLedgerStatements, type LedgerStatement } from "@/shared/services/memberStatement";
import { formatAmount } from "@/shared/utils/formatAmount";
import { logActivity } from "@/shared/services/activityLog";

type Payee = { accountName: string; bank: string; accountNumber: string; amount: string };

const readMoney = (value: string) => Number(String(value).replace(/,/g, "")) || 0;
const formatMoneyInput = (value: number) =>
  Number(value || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const formatMoneyTyping = (value: string) => {
  const clean = value.replace(/[^\d.]/g, "");
  const [whole, ...rest] = clean.split(".");
  const decimals = rest.join("").slice(0, 2);
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return decimals.length || clean.includes(".") ? `${grouped}.${decimals}` : grouped;
};

const STEPS = ["Eligibility", "Details", "Duration & Recovery", "Payees", "Review"];

export default function AssistLoanDialog({
  member, submittedBy, onClose, onSubmitted,
}: {
  member: MemberRow;
  submittedBy: string | null;
  onClose: () => void;
  onSubmitted: () => void;
}) {
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const [loanType, setLoanType] = useState("");
  const [availableTypes, setAvailableTypes] = useState<LoanTypeOption[]>([]);
  const [ledgerTypes, setLedgerTypes] = useState<LoanLedgerType[]>([]);
  const [profitBands, setProfitBands] = useState<ProfitRateBand[]>([]);
  const [allowMultipleLoans, setAllowMultipleLoans] = useState(false);
  const [salaryTrancheDefs, setSalaryTrancheDefs] = useState<SalaryTranche[]>(DEFAULT_SALARY_TRANCHES);
  const [balances, setBalances] = useState<MemberBalances | null>(null);
  const [loans, setLoans] = useState<Awaited<ReturnType<typeof listActiveLoansForMember>>>([]);
  const [applications, setApplications] = useState<Awaited<ReturnType<typeof listLoanRequestsForMember>>>([]);
  const [statements, setStatements] = useState<LedgerStatement[]>([]);
  const [candidates, setCandidates] = useState<GuarantorCandidate[]>([]);
  const [banks, setBanks] = useState<Bank[]>([]);
  const [policyError, setPolicyError] = useState<string | null>(null);

  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [partPayEnabled, setPartPayEnabled] = useState(false);
  const [partPayAmount, setPartPayAmount] = useState("");
  const [guarantorQuery, setGuarantorQuery] = useState("");
  const [guarantor, setGuarantor] = useState<GuarantorCandidate | null>(null);
  const [activeWarningAck, setActiveWarningAck] = useState(false);

  const [duration, setDuration] = useState("");
  const [recoveryStartMonth, setRecoveryStartMonth] = useState("");
  const [trancheAmounts, setTrancheAmounts] = useState<string[]>([]);
  const [recoveryAmount, setRecoveryAmount] = useState("");

  const [payees, setPayees] = useState<Payee[]>([{
    accountName: member.bank_account_name ?? "",
    bank: member.bank_name ?? "",
    accountNumber: member.bank_account_no ?? "",
    amount: "",
  }]);
  const [authConsent, setAuthConsent] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      fetchAvailableLoanTypes(),
      fetchLoanLedgerTypes(),
      fetchProfitRateBands(),
      getAppSettings(),
      getMemberAccountBalances(member.id),
      listGuarantorCandidates(),
      listBanks(true),
      listActiveLoansForMember(member.id),
      listLoanRequestsForMember(member.id),
    ]).then(async ([types, ledgers, bands, settings, bal, members, bankRows, activeLoans, apps]) => {
      if (!active) return;
      setAvailableTypes(types);
      setLedgerTypes(ledgers);
      setProfitBands(bands);
      setAllowMultipleLoans(!!settings.allow_multiple_active_loans);
      setSalaryTrancheDefs(salaryTranchesFromSettings(settings));
      setBalances(bal);
      setCandidates(members.filter((row) => row.id !== member.id));
      setBanks(bankRows);
      setLoans(activeLoans);
      setApplications(apps);
      setLoanType((prev) => types.some((type) => type.code === prev) ? prev : (types[0]?.code ?? ""));
      if (ledgers.length) {
        const rows = await loadLedgerStatements(member.id, ledgers.map((ledger) => ({
          ledgerType: ledger.ledger_type,
          label: ledger.label,
        })));
        if (active) setStatements(rows);
      }
    }).catch((error: Error) => {
      if (active) setPolicyError(error.message);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [member.id]);

  const selectedType = useMemo(
    () => availableTypes.find((type) => type.code === loanType) ?? null,
    [availableTypes, loanType],
  );

  const recoveryMonthOptions = useMemo(() => {
    const opts: { value: string; label: string }[] = [];
    const now = new Date();
    for (let i = 1; i <= 3; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
      opts.push({
        value: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
        label: d.toLocaleDateString("en-US", { month: "long", year: "numeric" }),
      });
    }
    return opts;
  }, []);

  const filteredGuarantors = candidates.filter((candidate) => {
    const q = guarantorQuery.toLowerCase();
    const name = `${candidate.surname} ${candidate.other_names}`.toLowerCase();
    return name.includes(q) || candidate.staff_id.toLowerCase().includes(q);
  }).slice(0, 20);

  const hasActiveLoanOfType = selectedType
    ? loans.some((loan) => loan.categoryCode === selectedType.code && loan.status === "Active")
    : false;
  const hasOutstandingOfType = selectedType
    ? (statements.find((statement) => statement.ledgerType === selectedType.ledger_type)?.balance ?? 0) > 0.005
    : false;
  const hasPendingOfType = selectedType
    ? applications.some((application) => application.payload?.category === selectedType.code && application.status === "Pending")
    : false;

  const numAmount = Number(amount) || 0;
  const numPartPay = partPayEnabled ? Number(partPayAmount) || 0 : 0;
  const principalAmount = Math.max(0, numAmount - numPartPay);
  const numDuration = Number(duration) || 0;
  const typeRateOverride = selectedType ? Number(selectedType.default_profit_rate) || 0 : 0;
  const quote = selectedType && principalAmount > 0 && numDuration > 0
    ? quoteForTenor(principalAmount, numDuration, profitBands, typeRateOverride || null)
    : null;
  const profitRate = quote?.rate ?? 0;
  const profit = quote?.profit ?? 0;
  const totalLoanAmount = quote?.total ?? 0;
  const computedMonthly = quote?.monthly ?? 0;

  useEffect(() => {
    if (!selectedType || !duration) return;
    if (!quote || quote.monthly <= 0) return;
    const count = salaryTrancheDefs.length || 1;
    const share = quote.monthly / count;
    setTrancheAmounts(
      salaryTrancheDefs.map((_, index) =>
        formatMoneyInput(index === count - 1 ? quote.monthly - share * (count - 1) : share),
      ),
    );
    setRecoveryAmount(String(quote.monthly));
  }, [selectedType, duration, amount, partPayEnabled, partPayAmount, profitBands, salaryTrancheDefs.length]);

  const savingsAvailable = balances?.totals.monthlySavings ?? 0;
  const bankComplete = !!member.bank_name && !!member.bank_account_no && !!member.bank_account_name;
  const payeeTotal = payees.reduce((sum, payee) => sum + readMoney(payee.amount), 0);
  const existingLoanDeductions = loans.filter((loan) => loan.status === "Active").reduce((sum, loan) => sum + loan.monthlyRepayment, 0);

  const canProceed0 = !!selectedType && !loading
    && !hasPendingOfType
    && !((hasActiveLoanOfType || hasOutstandingOfType) && !allowMultipleLoans)
    && (!(hasActiveLoanOfType || hasOutstandingOfType) || activeWarningAck)
    && !!member.photo_url && bankComplete;
  const canProceed1 = !!selectedType && numAmount > 0 && !!guarantor
    && (selectedType.code.toLowerCase() !== "regular" || description.trim().length > 0)
    && (!partPayEnabled || (numPartPay > 0 && numPartPay <= savingsAvailable))
    && principalAmount > 0;
  const canProceed2 = computedMonthly > 0 && !!recoveryStartMonth && numDuration > 0 && !!quote
    && (salaryTrancheDefs.length === 0
      || (trancheAmounts.reduce((sum, value) => sum + readMoney(value), 0) > 0
        && Math.abs(trancheAmounts.reduce((sum, value) => sum + readMoney(value), 0) - computedMonthly) < 0.01));
  const canProceed3 = payees.length > 0
    && payees.every((payee) => payee.accountName && payee.bank && payee.accountNumber && readMoney(payee.amount) > 0)
    && payeeTotal > 0 && payeeTotal <= principalAmount;

  function updatePayee(index: number, field: keyof Payee, value: string) {
    setPayees((rows) => rows.map((row, i) => i === index ? { ...row, [field]: value } : row));
  }

  async function submit() {
    if (!selectedType || !quote || !guarantor) {
      toast.error("Select a loan product, duration and guarantor.");
      return;
    }
    if (!authConsent) {
      toast.error("Confirm the authorization to continue.");
      return;
    }
    const monthlyRecovery = computedMonthly;
    const salaryTranches = salaryTrancheDefs.map((tranche, index) => ({
      ...tranche,
      amount: readMoney(trancheAmounts[index] || ""),
    }));
    const firstTrancheAmount = salaryTranches[0]?.amount ?? (salaryTranches.length === 0 ? computedMonthly : 0);
    const secondTrancheAmount = salaryTranches[1]?.amount ?? 0;
    const payload: LoanPayload = {
      category: selectedType.code as LoanPayload["category"],
      staffId: member.staff_id,
      fullName: member.full_name,
      phone: member.phone ?? "",
      location: member.location ?? "",
      description: selectedType.code.toLowerCase() === "regular" ? description.trim() : selectedType.label,
      amount: numAmount,
      partPayAmount: numPartPay || undefined,
      profitRate: quote.rate,
      totalAmount: quote.total,
      durationMonths: numDuration,
      monthlyRecovery,
      recoveryStartMonth: recoveryStartMonth || recoveryMonthOptions[0]?.value,
      trancheSelection: firstTrancheAmount > 0 && secondTrancheAmount > 0 ? "both" : firstTrancheAmount > 0 ? "tranche1" : "tranche2",
      firstTrancheAmount,
      secondTrancheAmount,
      salaryTranches,
      guarantor: {
        staffId: guarantor.staff_id,
        memberId: guarantor.id,
        fullName: `${guarantor.surname} ${guarantor.other_names}`.trim(),
        phone: guarantor.phone || "",
        acceptanceStatus: "pending",
      },
      payees: payees.map((payee) => ({
        accountName: payee.accountName,
        bank: payee.bank,
        accountNumber: payee.accountNumber,
        amount: readMoney(payee.amount),
      })),
      remarks: "Submitted by administrator on behalf of member.",
    };

    setBusy(true);
    try {
      await submitLoanRequest(member.id, submittedBy, payload);
      await logActivity({
        action: "assist.loan.submit",
        entityType: "member", entityId: member.id,
        summary: `Admin-submitted ${selectedType.label} loan of ₦${numAmount.toLocaleString()} for ${member.full_name}`,
        metadata: { category: selectedType.code, amount: numAmount, tenor: numDuration },
      });
      toast.success("Loan request submitted", { description: "Awaiting the standard approval workflow." });
      onSubmitted();
      onClose();
    } catch (error: any) {
      toast.error("Submit failed", { description: error.message });
    } finally {
      setBusy(false);
    }
  }

  const renderStep = () => {
    switch (step) {
      case 0:
        return (
          <div className="space-y-4">
            <h3 className="text-base font-semibold">1. Eligibility & Loan Type</h3>
            {!member.photo_url && <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">This member has no profile photo. Upload one from Edit Profile & Records first.</div>}
            {!bankComplete && <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">The member has no complete bank details.</div>}
            <div className="space-y-2">
              <Label>Select Loan Type</Label>
              <Select value={loanType} onValueChange={setLoanType} disabled={loading || availableTypes.length === 0}>
                <SelectTrigger><SelectValue placeholder={loading ? "Loading loan products…" : "Select a loan product"} /></SelectTrigger>
                <SelectContent>
                  {availableTypes.map((type) => <SelectItem key={type.code} value={type.code}>{type.label}</SelectItem>)}
                </SelectContent>
              </Select>
              {policyError && <p className="text-xs text-destructive">Could not load loan products: {policyError}</p>}
            </div>

            {hasPendingOfType && (
              <Card className="border-yellow-300 bg-yellow-50/50"><CardContent className="flex gap-3 p-4">
                <Clock className="mt-0.5 h-5 w-5 shrink-0 text-yellow-600" />
                <div><p className="text-sm font-semibold text-yellow-800">Pending Application</p><p className="text-xs text-yellow-700">The member already has a pending {selectedType?.label ?? "loan"} application.</p></div>
              </CardContent></Card>
            )}
            {(hasActiveLoanOfType || hasOutstandingOfType) && !allowMultipleLoans && (
              <Card className="border-destructive/30 bg-destructive/5"><CardContent className="flex gap-3 p-4">
                <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
                <div><p className="text-sm font-semibold text-destructive">Outstanding Loan Exists</p><p className="text-xs text-muted-foreground">The member currently owes on their {selectedType?.label ?? "loan"}. Offset it before applying for a new one.</p></div>
              </CardContent></Card>
            )}
            {(hasActiveLoanOfType || hasOutstandingOfType) && allowMultipleLoans && (
              <Card className="border-orange-300 bg-orange-50/50"><CardContent className="space-y-3 p-4">
                <div className="flex gap-3"><AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-orange-600" /><div><p className="text-sm font-semibold text-orange-800">Outstanding Loan Warning</p><p className="text-xs text-orange-700">If approved, the new amount will be added to the current balance.</p></div></div>
                <label className="flex items-start gap-2 pl-8 text-xs text-muted-foreground"><Checkbox checked={activeWarningAck} onCheckedChange={(v) => setActiveWarningAck(v === true)} className="mt-0.5" /> I understand and wish to proceed</label>
              </CardContent></Card>
            )}
            <div className="flex gap-3 rounded-lg border border-primary/20 bg-primary/5 p-4">
              <Info className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
              <p className="text-xs leading-relaxed text-muted-foreground">The member agrees to be guided by the Commission's <strong className="text-foreground">33⅓</strong> deduction threshold.</p>
            </div>
          </div>
        );
      case 1:
        return (
          <div className="space-y-4">
            <h3 className="text-base font-semibold">2. Loan Details</h3>
            <Badge variant="outline">{selectedType?.label ?? "Loan"}</Badge>
            <div className="space-y-2">
              {selectedType?.code.toLowerCase() === "regular" ? (
                <><Label>Purpose *</Label><Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Purpose of this loan" /></>
              ) : (
                <><Label>Purpose</Label><p className="rounded-md border bg-muted/30 px-3 py-2 text-sm">{selectedType?.label ?? "Loan"}</p></>
              )}
            </div>
            <div className="space-y-2">
              <Label>Loan Amount (₦)</Label>
              <Input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9]/g, ""))} />
              {numAmount > 0 && <p className="text-xs text-muted-foreground">₦{formatAmount(numAmount)} requested</p>}
            </div>
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-sm"><Checkbox checked={partPayEnabled} onCheckedChange={(v) => setPartPayEnabled(v === true)} /> Part payment from savings</label>
              {partPayEnabled && (
                <div className="space-y-2 pl-6">
                  <Input inputMode="numeric" placeholder="Amount from savings" value={partPayAmount} onChange={(e) => setPartPayAmount(e.target.value.replace(/[^0-9]/g, ""))} />
                  <p className="text-xs text-muted-foreground">Available monthly savings: ₦{formatAmount(savingsAvailable)}</p>
                </div>
              )}
            </div>
            <div className="space-y-2">
              <Label>Guarantor</Label>
              {guarantor ? (
                <div className="flex items-center justify-between rounded-md border p-2">
                  <div><p className="text-sm font-medium">{guarantor.surname} {guarantor.other_names}</p><p className="font-mono text-[11px] text-muted-foreground">{guarantor.staff_id}</p></div>
                  <Button type="button" size="sm" variant="outline" onClick={() => { setGuarantor(null); setGuarantorQuery(""); }}>Change</Button>
                </div>
              ) : (
                <>
                  <div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" value={guarantorQuery} onChange={(e) => setGuarantorQuery(e.target.value)} placeholder="Search by name or Staff ID…" /></div>
                  {guarantorQuery && (
                    <div className="max-h-40 overflow-y-auto rounded-md border">
                      {filteredGuarantors.length === 0 ? <p className="px-3 py-2 text-xs text-muted-foreground">No members found</p> : filteredGuarantors.map((candidate) => (
                        <button key={candidate.id} type="button" className="flex w-full justify-between border-b px-3 py-2 text-left text-sm last:border-0 hover:bg-muted/50" onClick={() => { setGuarantor(candidate); setGuarantorQuery(`${candidate.surname} ${candidate.other_names}`.trim()); }}>
                          <span>{candidate.surname} {candidate.other_names}</span><span className="font-mono text-xs text-muted-foreground">{candidate.staff_id}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        );
      case 2:
        return (
          <div className="space-y-4">
            <h3 className="text-base font-semibold">3. Duration & Recovery</h3>
            <div className="space-y-2">
              <Label>Duration (months) *</Label>
              <Select value={duration} onValueChange={setDuration}>
                <SelectTrigger><SelectValue placeholder="Select duration" /></SelectTrigger>
                <SelectContent>
                  {Array.from({ length: 24 }, (_, index) => index + 1).map((month) => {
                    const rate = typeRateOverride > 0 ? typeRateOverride : profitRateForTenor(profitBands, month);
                    return <SelectItem key={month} value={String(month)}>{month} month{month > 1 ? "s" : ""}{rate != null ? ` (${formatProfitRate(rate)} profit)` : ""}</SelectItem>;
                  })}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Recovery Start *</Label>
              <Select value={recoveryStartMonth} onValueChange={setRecoveryStartMonth}>
                <SelectTrigger><SelectValue placeholder="Select month" /></SelectTrigger>
                <SelectContent>{recoveryMonthOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Monthly Recovery</Label>
              <Input value={formatAmount(computedMonthly)} readOnly className="bg-muted/40 text-right font-semibold" />
            </div>
            {salaryTrancheDefs.length > 0 && (
              <div className="space-y-2">
                <Label>Salary Tranches</Label>
                <div className="grid grid-cols-2 gap-3">
                  {salaryTrancheDefs.map((tranche, index) => (
                    <div key={`${tranche.label}-${tranche.day}`} className="space-y-1">
                      <label className="text-[11px] text-muted-foreground">{tranche.label} (day {tranche.day})</label>
                      <Input inputMode="decimal" value={trancheAmounts[index] ?? ""} onChange={(e) => {
                        const next = Math.min(readMoney(e.target.value), computedMonthly);
                        const others = Math.max(1, salaryTrancheDefs.length - 1);
                        const remainder = computedMonthly - next;
                        setTrancheAmounts((rows) => {
                          const updated = [...rows];
                          updated[index] = formatMoneyInput(next);
                          salaryTrancheDefs.forEach((_, i) => { if (i !== index) updated[i] = formatMoneyInput(remainder / others); });
                          return updated;
                        });
                      }} className="text-right" />
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div className="space-y-1 rounded-lg border bg-muted/30 p-3 text-xs">
              <div className="flex justify-between"><span className="text-muted-foreground">Financed principal</span><span>₦{formatAmount(principalAmount)}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Profit ({formatProfitRate(profitRate)})</span><span>₦{formatAmount(profit)}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Total repayable</span><span className="font-semibold">₦{formatAmount(totalLoanAmount)}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Existing loan deductions</span><span>₦{formatAmount(existingLoanDeductions)}</span></div>
            </div>
          </div>
        );
      case 3:
        return (
          <div className="space-y-4">
            <h3 className="text-base font-semibold">4. Payees</h3>
            <div className="flex items-center justify-between"><span className="text-sm font-medium">Disbursement</span><span className="text-xs text-muted-foreground">₦{formatAmount(principalAmount)}</span></div>
            {payees.map((payee, index) => (
              <Card key={index}><CardContent className="space-y-3 p-3">
                <div className="flex items-center justify-between"><Badge variant="outline">Payee {index + 1}</Badge>{payees.length > 1 && <button type="button" onClick={() => setPayees((rows) => rows.filter((_, i) => i !== index))} className="text-destructive"><Trash2 className="h-4 w-4" /></button>}</div>
                <Input placeholder="Amount (₦)" inputMode="decimal" value={payee.amount} onChange={(e) => updatePayee(index, "amount", formatMoneyTyping(e.target.value))} />
                <Input placeholder="Account Name" value={payee.accountName} onChange={(e) => updatePayee(index, "accountName", e.target.value)} />
                <div className="grid grid-cols-2 gap-2">
                  <Select value={payee.bank} onValueChange={(value) => updatePayee(index, "bank", value)}>
                    <SelectTrigger><SelectValue placeholder="Select Bank" /></SelectTrigger>
                    <SelectContent>{banks.map((bank) => <SelectItem key={bank.id} value={bank.name}>{bank.name}</SelectItem>)}</SelectContent>
                  </Select>
                  <Input placeholder="Account Number" inputMode="numeric" maxLength={10} value={payee.accountNumber} onChange={(e) => updatePayee(index, "accountNumber", e.target.value.replace(/[^0-9]/g, ""))} />
                </div>
              </CardContent></Card>
            ))}
            {payees.length < 4 && <Button type="button" variant="outline" size="sm" className="w-full" onClick={() => setPayees((rows) => [...rows, { accountName: "", bank: "", accountNumber: "", amount: "" }])}><Plus className="mr-1 h-4 w-4" /> Add Payee</Button>}
            {payeeTotal > principalAmount && <p className="flex items-center gap-1 text-xs text-destructive"><AlertTriangle className="h-3 w-3" /> Payee total cannot exceed the disbursement.</p>}
          </div>
        );
      default:
        return (
          <div className="space-y-4">
            <h3 className="text-base font-semibold">5. Review & Submit</h3>
            <Card><CardContent className="space-y-2 p-4 text-sm">
              <p className="mb-2 font-semibold">Loan Summary</p>
              <div className="grid grid-cols-2 gap-y-1.5 text-xs">
                <span className="text-muted-foreground">Type</span><span className="text-right">{selectedType?.label ?? "—"}</span>
                <span className="text-muted-foreground">Requested</span><span className="text-right">₦{formatAmount(numAmount)}</span>
                <span className="text-muted-foreground">Profit ({formatProfitRate(profitRate)})</span><span className="text-right">₦{formatAmount(profit)}</span>
                <span className="text-muted-foreground">Savings part-payment</span><span className="text-right">-₦{formatAmount(numPartPay)}</span>
                <span className="text-muted-foreground">Financed principal</span><span className="text-right">₦{formatAmount(principalAmount)}</span>
                <span className="text-muted-foreground">Duration</span><span className="text-right">{numDuration} months</span>
                <span className="text-muted-foreground">Monthly recovery</span><span className="text-right">₦{formatAmount(computedMonthly)}</span>
                <span className="text-muted-foreground">Guarantor</span><span className="text-right">{guarantor ? `${guarantor.surname} ${guarantor.other_names}` : "—"}</span>
              </div>
            </CardContent></Card>
            <Card><CardContent className="space-y-2 p-4">
              <p className="text-sm font-semibold">Payees</p>
              {payees.map((payee, index) => (
                <div key={index} className="flex justify-between border-b pb-1.5 text-xs last:border-0">
                  <span>{payee.accountName} — {payee.bank} ({payee.accountNumber})</span>
                  <span className="font-semibold">₦{formatAmount(readMoney(payee.amount))}</span>
                </div>
              ))}
            </CardContent></Card>
            <div className="rounded-lg border border-primary/20 bg-primary/5 p-4 text-xs leading-relaxed text-muted-foreground">
              I hereby authorize <strong className="text-foreground">Cooperative Limited</strong> to recover the above total amount due over the stated period from the member's monthly contributions.
            </div>
            <label className="flex items-start gap-2 rounded-lg bg-muted/40 p-3 text-xs text-muted-foreground">
              <Checkbox checked={authConsent} onCheckedChange={(v) => setAuthConsent(v === true)} className="mt-0.5" />
              I agree to the authorization and confirm the details are correct on behalf of the member.
            </label>
          </div>
        );
    }
  };

  return (
    <Sheet open onOpenChange={(v) => !v && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-3xl" onInteractOutside={(event) => event.preventDefault()} onEscapeKeyDown={(event) => event.preventDefault()}>
        <SheetHeader>
          <SheetTitle>Apply for Loan</SheetTitle>
          <SheetDescription>{member.full_name} · {member.staff_id} — admin-assisted application using the standard loan process.</SheetDescription>
        </SheetHeader>
        <div className="mt-4 space-y-4">
          <LoanProgressStepper steps={STEPS} current={step} />
          {loading ? <div className="py-12 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" /></div> : renderStep()}
        </div>
        <SheetFooter className="mt-5 gap-2 pt-4">
          <Button type="button" variant="outline" onClick={step === 0 ? onClose : () => setStep((s) => Math.max(0, s - 1))} disabled={busy}>
            {step === 0 ? "Cancel" : <><ChevronLeft className="mr-1 h-4 w-4" /> Back</>}
          </Button>
          {step < STEPS.length - 1 ? (
            <Button type="button" disabled={busy || !(step === 0 ? canProceed0 : step === 1 ? canProceed1 : step === 2 ? canProceed2 : canProceed3)} onClick={() => setStep((s) => s + 1)}>
              Proceed <ChevronRight className="ml-1 h-4 w-4" />
            </Button>
          ) : (
            <Button type="button" onClick={submit} disabled={busy || !authConsent || !canProceed0 || !canProceed1 || !canProceed2 || !canProceed3}>
              {busy ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Submitting…</> : "Submit Application"}
            </Button>
          )}
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
