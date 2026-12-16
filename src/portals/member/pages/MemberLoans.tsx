import RequestAvailabilityNotice, { useRequestAvailability } from "@/portals/member/components/RequestAvailabilityNotice";
import { useState, useMemo, useEffect, useCallback } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Landmark, Plus, Clock, CheckCircle2, XCircle, AlertTriangle, ChevronRight, ChevronLeft, Search, X, Trash2, Info, Loader2, FileText, ArrowRightLeft, History as HistoryIcon } from "lucide-react";
import { Card, CardContent } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import { Progress } from "@/shared/ui/progress";
import { Input } from "@/shared/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { Checkbox } from "@/shared/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import { useMemberAuth } from "@/portals/member/context/MemberAuthContext";
import { useAuth } from "@/shared/AuthContext";
import { listGuarantorCandidates, type GuarantorCandidate } from "@/shared/services/members";
import {
  submitLoanRequest,
  listLoanRequestsForMember,
  listActiveLoansForMember,
  type LoanPayload,
  type LoanRequestRow,
  type ActiveLoanRow,
} from "@/shared/services/requests";
import { listBanks, type Bank } from "@/shared/services/banks";
import { formatAmount } from "@/shared/utils/formatAmount";
import {
  loadLedgerStatements,
  type LedgerStatement,
  type LedgerTypeDef,
} from "@/shared/services/memberStatement";
import { toast } from "sonner";
import {
  fetchAvailableLoanTypes,
  fetchLoanLedgerTypes,
  type LoanTypeOption,
  type LoanLedgerType,
} from "@/shared/services/loanTypes";
import {
  fetchProfitRateBands,
  formatProfitRate,
  profitRateForTenor,
  quoteForTenor,
  type ProfitRateBand,
} from "@/shared/services/profitRates";
import { DEFAULT_SALARY_TRANCHES, getAppSettings, salaryTranchesFromSettings, type SalaryTranche } from "@/shared/services/appSettings";
import { ProfilePhotoGateNotice, useHasProfilePhoto } from "@/portals/member/components/ProfilePhotoGate";
import LoanStatementPanel from "@/portals/member/components/LoanStatementPanel";
import AccountStatementList from "@/portals/member/components/AccountStatementList";
import LoanProgressStepper from "@/shared/components/LoanProgressStepper";

type Payee = { accountName: string; bank: string; accountNumber: string; amount: string };

const readMoney = (value: string) => Number(String(value).replace(/,/g, "")) || 0;
const formatMoneyInput = (value: number) =>
  Number(value || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Live payee input formatting: commas while typing, without forcing decimals. */
const formatMoneyTyping = (value: string) => {
  const clean = value.replace(/[^\d.]/g, "");
  const [whole, ...rest] = clean.split(".");
  const decimals = rest.join("").slice(0, 2);
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return decimals.length || clean.includes(".") ? `${grouped}.${decimals}` : grouped;
};

const MemberLoans = () => {
  const { member } = useMemberAuth();
  const { member: authMember } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [wizardOpen, setWizardOpen] = useState(false);
  const [step, setStep] = useState(0);

  // Wizard form state
  const [loanType, setLoanType] = useState<string>("");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [partPayEnabled, setPartPayEnabled] = useState(false);
  const [partPayAmount, setPartPayAmount] = useState("");
  const [guarantorSearch, setGuarantorSearch] = useState("");
  const [selectedGuarantor, setSelectedGuarantor] = useState<GuarantorCandidate | null>(null);
  const [recoveryAmount, setRecoveryAmount] = useState("");
  const [recoveryStartMonth, setRecoveryStartMonth] = useState("");
  const [duration, setDuration] = useState("");
  const [trancheSelection, setTrancheSelection] = useState<"both" | "tranche1" | "tranche2">("both");
  const [salaryTrancheDefs, setSalaryTrancheDefs] = useState<SalaryTranche[]>(DEFAULT_SALARY_TRANCHES);
  const [trancheAmounts, setTrancheAmounts] = useState<string[]>([]);
  const [banks, setBanks] = useState<Bank[]>([]);
  const [payees, setPayees] = useState<Payee[]>([{ accountName: "", bank: "", accountNumber: "", amount: "" }]);
  const [authConsent, setAuthConsent] = useState(false);
  const [activeWarningAck, setActiveWarningAck] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [applicationsOpen, setApplicationsOpen] = useState(false);
  const hasPhoto = useHasProfilePhoto();

  // Loan policy / products
  const [availableTypes, setAvailableTypes] = useState<LoanTypeOption[]>([]);
  const [loanLedgerTypes, setLoanLedgerTypes] = useState<LoanLedgerType[]>([]);
  const [profitBands, setProfitBands] = useState<ProfitRateBand[]>([]);
  const [policyLoading, setPolicyLoading] = useState(true);
  const [policyError, setPolicyError] = useState<string | null>(null);
  const [allowMultipleLoans, setAllowMultipleLoans] = useState(false);

  // Statement disclosures
  const [statementLoanId, setStatementLoanId] = useState<string | null>(null);
  const [openLegacyLedgerType, setOpenLegacyLedgerType] = useState<string | null>(null);

  // Live data
  const [loans, setLoans] = useState<ActiveLoanRow[]>([]);
  const [applications, setApplications] = useState<LoanRequestRow[]>([]);
  const [memberList, setMemberList] = useState<GuarantorCandidate[]>([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [activeLoanType, setActiveLoanType] = useState<string>("");
  const [loanStatements, setLoanStatements] = useState<LedgerStatement[]>([]);
  const [statementLoading, setStatementLoading] = useState(true);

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

  const refreshData = useCallback(async () => {
    if (!authMember?.id) return;
    setDataLoading(true);
    try {
      const [activeLoans, apps, members] = await Promise.all([
        listActiveLoansForMember(authMember.id),
        listLoanRequestsForMember(authMember.id),
        listGuarantorCandidates(),
      ]);
      setLoans(activeLoans);
      setApplications(apps);
      setMemberList(members.filter((m) => m.id !== authMember.id));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setDataLoading(false);
    }
  }, [authMember?.id]);

  useEffect(() => { refreshData(); }, [refreshData]);

  useEffect(() => {
    let active = true;
    setPolicyLoading(true);
    setPolicyError(null);
    Promise.all([
      fetchAvailableLoanTypes(),
      fetchLoanLedgerTypes(),
      fetchProfitRateBands(),
    ])
      .then(([types, ledgerTypes, bands]) => {
        if (!active) return;
        setAvailableTypes(types);
        setLoanLedgerTypes(ledgerTypes);
        setProfitBands(bands);
        setLoanType((prev) =>
          types.some((t) => t.code === prev) ? prev : (types[0]?.code ?? ""),
        );
      })
      .catch((e) => {
        if (active) setPolicyError((e as Error).message);
      })
      .finally(() => {
        if (active) setPolicyLoading(false);
      });

    getAppSettings()
      .then((settings) => {
        if (active) {
          setAllowMultipleLoans(!!settings.allow_multiple_active_loans);
          setSalaryTrancheDefs(salaryTranchesFromSettings(settings));
        }
      })
      .catch(() => {
        // False is the safe default: do not silently allow a second loan.
      });

    return () => {
      active = false;
    };
  }, []);

  const selectedType = useMemo(
    () => availableTypes.find((t) => t.code === loanType) ?? null,
    [availableTypes, loanType],
  );

  const allLedgerDefs = useMemo<LedgerTypeDef[]>(
    () =>
      loanLedgerTypes.map((t) => ({
        ledgerType: t.ledger_type,
        label: t.label,
      })),
    [loanLedgerTypes],
  );

  const statementMemberId = member?.id;
  useEffect(() => {
    if (!statementMemberId || allLedgerDefs.length === 0) {
      setLoanStatements([]);
      setStatementLoading(false);
      return;
    }
    let active = true;
    setStatementLoading(true);
    loadLedgerStatements(statementMemberId, allLedgerDefs)
      .then((rows) => {
        if (active) setLoanStatements(rows);
      })
      .catch(() => {
        if (active) setLoanStatements([]);
      })
      .finally(() => {
        if (active) setStatementLoading(false);
      });
    return () => {
      active = false;
    };
  }, [statementMemberId, allLedgerDefs]);

  const legacyStatements = useMemo(
    () =>
      loanStatements.filter(
        (s) =>
          s.balance !== 0 &&
          !loans.some((l) => l.ledgerType === s.ledgerType),
      ),
    [loanStatements, loans],
  );

  // Tabs are the products available to members, followed by a hidden/retired
  // ledger type only when this member actually holds a loan or a brought-forward
  // balance there. Empty hidden products must not appear.
  const knownTabTypes = useMemo(() => {
    const seen = new Set<string>();
    const values: string[] = [];
    for (const t of availableTypes) {
      if (!seen.has(t.ledger_type)) {
        seen.add(t.ledger_type);
        values.push(t.ledger_type);
      }
    }
    const held = new Set<string>([
      ...loans.map((l) => l.ledgerType),
      ...legacyStatements.map((s) => s.ledgerType),
    ]);
    for (const t of loanLedgerTypes) {
      if (held.has(t.ledger_type) && !seen.has(t.ledger_type)) {
        seen.add(t.ledger_type);
        values.push(t.ledger_type);
      }
    }
    return values;
  }, [availableTypes, loanLedgerTypes, loans, legacyStatements]);

  useEffect(() => {
    if (knownTabTypes.length === 0) return;
    if (!activeLoanType || !knownTabTypes.includes(activeLoanType)) {
      setActiveLoanType(knownTabTypes[0]);
    }
  }, [knownTabTypes, activeLoanType]);

  useEffect(() => {
    if (searchParams.get("apply") === "true") setWizardOpen(true);
  }, [searchParams]);
  useEffect(() => {
    listBanks(true).then(setBanks).catch(() => setBanks([]));
  }, []);

  const requestAvailability = useRequestAvailability("loan");
  useEffect(() => {
    if (!selectedType || !duration) return;
    const principal = Math.max(
      0,
      (Number(amount) || 0) - (partPayEnabled ? Number(partPayAmount) || 0 : 0),
    );
    if (principal <= 0) return;
    const q = quoteForTenor(
      principal,
      Number(duration),
      profitBands,
      Number(selectedType.default_profit_rate) || null,
    );
    if (!q) return;
    const count = salaryTrancheDefs.length || 1;
    const share = q.monthly / count;
    setTrancheAmounts(
      salaryTrancheDefs.map((_, index) =>
        formatMoneyInput(index === count - 1 ? q.monthly - share * (count - 1) : share),
      ),
    );
    setRecoveryAmount(String(q.monthly));
  }, [selectedType, duration, amount, partPayEnabled, partPayAmount, profitBands, salaryTrancheDefs.length]);

  if (!member || !authMember) return null;

  const hasActiveLoanOfType = selectedType
    ? loans.some(
        (l) => l.categoryCode === selectedType.code && l.status === "Active",
      )
    : false;
  const hasOutstandingOfType = selectedType
    ? (loanStatements.find((s) => s.ledgerType === selectedType.ledger_type)?.balance ?? 0) > 0.005
    : false;
  const hasPendingOfType = selectedType
    ? applications.some(
        (a) => a.payload?.category === selectedType.code && a.status === "Pending",
      )
    : false;

  const filteredGuarantors = memberList.filter((g) => {
    const q = guarantorSearch.toLowerCase();
    const name = `${g.surname} ${g.other_names}`.toLowerCase();
    return name.includes(q) || g.staff_id.toLowerCase().includes(q);
  }).slice(0, 20);

  const numAmount = Number(amount) || 0;
  const numPartPay = partPayEnabled ? Number(partPayAmount) || 0 : 0;
  const principalAmount = Math.max(0, numAmount - numPartPay);
  // Duration is always chosen; it determines the profit band and repayment.
  const numDuration = Number(duration) || 0;
  const typeRateOverride = selectedType
    ? Number(selectedType.default_profit_rate) || 0
    : 0;
  const quote =
    selectedType && principalAmount > 0 && numDuration > 0
      ? quoteForTenor(
          principalAmount,
          numDuration,
          profitBands,
          typeRateOverride || null,
        )
      : null;
  const profitRate = quote?.rate ?? 0;
  const profit = quote?.profit ?? 0;
  const totalLoanAmount = quote?.total ?? 0;
  const computedMonthly = quote?.monthly ?? 0;
  const disbursementAmount = principalAmount;

  const loanTypeLabel = (code?: string | null) => {
    if (!code) return "Loan";
    return availableTypes.find((t) => t.code === code)?.label ?? code;
  };

  const ledgerTypeForCategory = (code?: string | null) => {
    if (!code) return "";
    return availableTypes.find((t) => t.code === code)?.ledger_type ?? code;
  };

  const historyTypeOptions = knownTabTypes.map((value) => {
    const available = availableTypes.find((t) => t.ledger_type === value);
    const ledger = loanLedgerTypes.find((t) => t.ledger_type === value);
    return {
      value,
      label: available?.label ?? ledger?.label ?? value,
    };
  });

  const existingDeductions = member.deductionInstructions;
  const existingLoanDeductions = loans.filter((l) => l.status === "Active").reduce((sum, l) => sum + l.monthlyRepayment, 0);

  const payeeTotal = payees.reduce((sum, p) => sum + readMoney(p.amount), 0);

  const resetWizard = () => {
    setStep(0); setLoanType(availableTypes[0]?.code ?? ""); setDescription(""); setAmount("");
    setPartPayEnabled(false); setPartPayAmount(""); setGuarantorSearch(""); setSelectedGuarantor(null);
    setRecoveryAmount(""); setRecoveryStartMonth(""); setDuration("");
    setTrancheSelection("both"); setTrancheAmounts([]);
    setPayees([{ accountName: "", bank: "", accountNumber: "", amount: "" }]);
    setAuthConsent(false); setActiveWarningAck(false);
  };

  const openWizard = (ledgerType?: string) => {
    resetWizard();
    const preset = availableTypes.find(
      (t) => t.ledger_type === (ledgerType ?? activeLoanType),
    );
    if (preset) setLoanType(preset.code);
    setWizardOpen(true);
  };

  const handleSubmit = async () => {
    if (!selectedGuarantor) { toast.error("Please select a guarantor."); return; }
    if (!selectedType || !quote) {
      toast.error("Select a loan product and a tenor covered by the profit policy.");
      return;
    }
    setSubmitting(true);
    try {
      const monthlyRecovery = computedMonthly;
      const salaryTranches = salaryTrancheDefs.map((tranche, index) => ({
        ...tranche,
        amount: readMoney(trancheAmounts[index] || ""),
      }));
      const firstTrancheAmount = salaryTranches[0]?.amount ?? (salaryTranches.length === 0 ? computedMonthly : 0);
      const secondTrancheAmount = salaryTranches[1]?.amount ?? 0;
      const payload: LoanPayload = {
        category: selectedType.code,
        staffId: member.memberId,
        fullName: member.fullName,
        phone: member.telephone || "",
        location: member.location || "",
        description: selectedType.code.toLowerCase() === "regular"
          ? description.trim()
          : selectedType.label,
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
          staffId: selectedGuarantor.staff_id,
          memberId: selectedGuarantor.id,
          fullName: `${selectedGuarantor.surname} ${selectedGuarantor.other_names}`.trim(),
          phone: selectedGuarantor.phone || "",
          acceptanceStatus: "pending",
        },
        payees: payees.map((p) => ({
          accountName: p.accountName,
          bank: p.bank,
          accountNumber: p.accountNumber,
          amount: readMoney(p.amount),
        })),
      };
      await submitLoanRequest(authMember.id, authMember.user_id ?? null, payload);
      toast.success("Loan application submitted successfully!");
      setWizardOpen(false);
      resetWizard();
      await refreshData();
    } catch (e) {
      toast.error("Submission failed: " + (e as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const statusIcon = (status: string) => {
    switch (status) {
      case "Pending": return <Clock className="h-3.5 w-3.5 text-yellow-600" />;
      case "Approved": return <CheckCircle2 className="h-3.5 w-3.5 text-primary" />;
      case "Rejected": return <XCircle className="h-3.5 w-3.5 text-destructive" />;
      default: return null;
    }
  };

  const updatePayee = (index: number, field: keyof Payee, value: string) => {
    setPayees((prev) => prev.map((p, i) => i === index ? { ...p, [field]: value } : p));
  };
  const addPayee = () => { if (payees.length < 4) setPayees((prev) => [...prev, { accountName: "", bank: "", accountNumber: "", amount: "" }]); };
  const removePayee = (index: number) => { if (payees.length > 1) setPayees((prev) => prev.filter((_, i) => i !== index)); };

  // Wizard content
  const renderWizardStep = () => {
    switch (step) {
      case 0: // Compliance
        return (
          <div className="space-y-4">
            <h3 className="text-base font-semibold">1. Eligibility & Loan Type</h3>
            <div className="space-y-2">
              <label className="text-sm font-medium">Select Loan Type</label>
              <Select
                value={loanType}
                onValueChange={setLoanType}
                disabled={policyLoading || availableTypes.length === 0}
              >
                <SelectTrigger>
                  <SelectValue
                    placeholder={policyLoading ? "Loading loan products…" : "Select a loan product"}
                  />
                </SelectTrigger>
                <SelectContent>
                  {availableTypes.map((type) => (
                    <SelectItem key={type.code} value={type.code}>
                      {type.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {policyError && (
                <p className="text-xs text-destructive">
                  Could not load loan products: {policyError}
                </p>
              )}
              {!policyLoading && !policyError && availableTypes.length === 0 && (
                <p className="text-xs text-muted-foreground">
                  No loan products are currently available. Contact the office.
                </p>
              )}
            </div>

            {hasPendingOfType && (
              <Card className="border-yellow-300 bg-yellow-50/50">
                <CardContent className="p-4 flex gap-3">
                  <Clock className="h-5 w-5 text-yellow-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold text-yellow-800">Pending Application</p>
                    <p className="text-xs text-yellow-700">You already have a pending {selectedType?.label ?? "loan"} application. Please wait for it to be processed.</p>
                  </div>
                </CardContent>
              </Card>
            )}

            {(hasActiveLoanOfType || hasOutstandingOfType) && !allowMultipleLoans && (
              <Card className="border-destructive/30 bg-destructive/5">
                <CardContent className="p-4 flex gap-3">
                  <XCircle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold text-destructive">Outstanding Loan Exists</p>
                    <p className="text-xs text-muted-foreground">
                      You currently owe on your {selectedType?.label ?? "loan"}, including any brought-forward balance. Please offset it before applying for a new one.
                    </p>
                  </div>
                </CardContent>
              </Card>
            )}

            {(hasActiveLoanOfType || hasOutstandingOfType) && allowMultipleLoans && (
              <Card className="border-orange-300 bg-orange-50/50">
                <CardContent className="p-4 space-y-3">
                  <div className="flex gap-3">
                    <AlertTriangle className="h-5 w-5 text-orange-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-semibold text-orange-800">Outstanding Loan Warning</p>
                      <p className="text-xs text-orange-700">You already owe on a {selectedType?.label ?? "loan"}. If approved, the new amount will be added to your current balance.</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 pl-8">
                    <Checkbox checked={activeWarningAck} onCheckedChange={(v) => setActiveWarningAck(v === true)} className="mt-0.5" />
                    <label className="text-xs text-muted-foreground cursor-pointer" onClick={() => setActiveWarningAck(!activeWarningAck)}>
                      I understand and wish to proceed
                    </label>
                  </div>
                </CardContent>
              </Card>
            )}

            <Card className="border-primary/20 bg-primary/5">
              <CardContent className="p-4 space-y-2">
                <div className="flex gap-3">
                  <Info className="h-5 w-5 text-primary shrink-0 mt-0.5" />
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    By clicking <strong className="text-foreground">Proceed</strong>, you agree to be guided by the Commission's{" "}
                    <button
                      onClick={() => navigate("/members/loans/threshold")}
                      className="text-primary font-semibold underline underline-offset-2 hover:text-primary/80"
                    >
                      33⅓
                    </button>{" "}
                    deduction threshold.
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>
        );

      case 1: // Loan Details
        return (
          <div className="space-y-4">
            <h3 className="text-base font-semibold">2. Loan Details</h3>
            <div className="flex items-center gap-2 mb-1">
              <Badge variant="outline">{selectedType?.label ?? "Loan"}</Badge>
            </div>

            <div className="space-y-2">
              {selectedType?.code?.toLowerCase() === "regular" ? (
                <>
                  <label className="text-sm font-medium">Purpose *</label>
                  <Input
                    placeholder="Purpose of this loan"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                  {!description.trim() && <p className="text-xs text-destructive">Purpose is required for a Regular loan.</p>}
                </>
              ) : (
                <>
                  <label className="text-sm font-medium">Purpose</label>
                  <p className="rounded-md border bg-muted/30 px-3 py-2 text-sm">{selectedType?.label ?? "Loan"}</p>
                </>
              )}
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Loan Amount (₦)</label>
              <Input
                type="text"
                inputMode="numeric"
                placeholder="Enter amount"
                value={amount}
                onChange={(e) => setAmount(e.target.value.replace(/[^0-9]/g, ""))}
              />
              {numAmount > 0 && <p className="text-xs text-muted-foreground">NGN {formatAmount(numAmount)} requested</p>}
              {numPartPay > 0 && <p className="text-xs text-muted-foreground">Net financed after savings: NGN {formatAmount(principalAmount)}</p>}
            </div>

            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <Checkbox checked={partPayEnabled} onCheckedChange={(v) => setPartPayEnabled(v === true)} />
                <label className="text-sm font-medium cursor-pointer" onClick={() => setPartPayEnabled(!partPayEnabled)}>Part payment from savings</label>
              </div>
              {partPayEnabled && (
                <div className="pl-7 space-y-2">
                  <Input
                    type="text"
                    inputMode="numeric"
                    placeholder="Amount from savings"
                    value={partPayAmount}
                    onChange={(e) => setPartPayAmount(e.target.value.replace(/[^0-9]/g, ""))}
                  />
                  <p className="text-xs text-muted-foreground">Available savings: ₦{formatAmount(member.balances.monthlySavings)}</p>
                  {Number(partPayAmount) > member.balances.monthlySavings && (
                    <p className="text-xs text-destructive">Exceeds available savings</p>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Guarantor</label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  className="pl-9"
                  placeholder="Search by name or ID..."
                  value={guarantorSearch}
                  onChange={(e) => { setGuarantorSearch(e.target.value); setSelectedGuarantor(null); }}
                  onFocus={() => { if (selectedGuarantor) { setGuarantorSearch(""); setSelectedGuarantor(null); }}}
                />
              </div>
              {guarantorSearch && !selectedGuarantor && (
                <div className="border rounded-lg max-h-40 overflow-y-auto bg-background shadow-md">
                  {filteredGuarantors.length === 0 ? (
                    <p className="px-3 py-2 text-xs text-muted-foreground">No members found</p>
                  ) : filteredGuarantors.map((g) => {
                    const name = `${g.surname} ${g.other_names}`.trim();
                    return (
                      <button
                        key={g.id}
                        className="w-full text-left px-3 py-2.5 text-sm hover:bg-muted/50 flex justify-between border-b last:border-0 transition-colors"
                        onClick={() => { setSelectedGuarantor(g); setGuarantorSearch(name); }}
                      >
                        <span>{name}</span>
                        <span className="text-muted-foreground text-xs">{g.staff_id}</span>
                      </button>
                    );
                  })}
                </div>
              )}
              {selectedGuarantor && (
                <div className="flex items-center gap-2">
                  <Badge variant="secondary">{guarantorSearch}</Badge>
                  <button onClick={() => { setSelectedGuarantor(null); setGuarantorSearch(""); }}>
                    <X className="h-3 w-3 text-muted-foreground" />
                  </button>
                </div>
              )}
            </div>
          </div>
        );

      case 2: // Duration & Recovery
        return (
          <div className="space-y-4">
            <h3 className="text-base font-semibold">3. Duration & Recovery</h3>

            <div className="space-y-2">
              <label className="text-sm font-medium">Duration (months) *</label>
              <Select value={duration} onValueChange={setDuration}>
                <SelectTrigger><SelectValue placeholder="Select duration" /></SelectTrigger>
                <SelectContent>
                  {Array.from({ length: 24 }, (_, i) => i + 1).map((m) => {
                    const rate = typeRateOverride > 0
                      ? typeRateOverride
                      : profitRateForTenor(profitBands, m);
                    return (
                      <SelectItem key={m} value={String(m)}>
                        {m} month{m > 1 ? "s" : ""}{rate != null ? ` (${formatProfitRate(rate)} profit)` : ""}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Recovery Start *</label>
              <Select value={recoveryStartMonth} onValueChange={setRecoveryStartMonth}>
                <SelectTrigger><SelectValue placeholder="Select month" /></SelectTrigger>
                <SelectContent>
                  {recoveryMonthOptions.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Monthly Recovery</label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">NGN</span>
                <Input value={formatAmount(computedMonthly)} readOnly className="pl-12 text-right font-semibold bg-muted/40" />
              </div>
            </div>

            {salaryTrancheDefs.length === 0 ? (
              <div className="rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                Salary is paid once. Recovery is a single monthly deduction.
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-medium">Salary Tranches</label>
                  <span className="text-xs text-muted-foreground">Set in Organisation Settings</span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {salaryTrancheDefs.map((tranche, index) => (
                    <div key={`${tranche.label}-${tranche.day}`} className="space-y-1">
                      <label className="text-[11px] text-muted-foreground">{tranche.label} (on the {tranche.day}{tranche.day === 1 ? "st" : tranche.day === 2 ? "nd" : tranche.day === 3 ? "rd" : "th"})</label>
                      <div className="relative">
                        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">NGN</span>
                        <Input
                          inputMode="decimal"
                          value={trancheAmounts[index] ?? ""}
                          onChange={(e) => {
                            const next = Math.min(readMoney(e.target.value), computedMonthly);
                            const others = Math.max(1, salaryTrancheDefs.length - 1);
                            const remainder = computedMonthly - next;
                            setTrancheAmounts((rows) => {
                              const updated = [...rows];
                              updated[index] = formatMoneyInput(next);
                              salaryTrancheDefs.forEach((_, i) => {
                                if (i !== index) updated[i] = formatMoneyInput(remainder / others);
                              });
                              return updated;
                            });
                          }}
                          className="pl-12 text-right"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="rounded-lg border bg-muted/30 px-3 py-2 text-xs">
              <div className="flex justify-between"><span className="text-muted-foreground">Financed principal</span><span>NGN {formatAmount(principalAmount)}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Total repayable</span><span className="font-semibold">NGN {formatAmount(totalLoanAmount)}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Current deductions</span><span>NGN {formatAmount(existingDeductions.tranche1.amount + existingDeductions.tranche2.amount + existingLoanDeductions)}</span></div>
            </div>
          </div>
        );

      case 3: // Payee Details
        return (
          <div className="space-y-4">
            <h3 className="text-base font-semibold">4. Payees</h3>
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium">Payee Details</p>
              <p className="text-xs text-muted-foreground">Disbursement: ₦{formatAmount(disbursementAmount)}</p>
            </div>

            {payees.map((p, i) => (
              <Card key={i}>
                <CardContent className="p-3 space-y-3">
                  <div className="flex items-center justify-between">
                    <Badge variant="outline" className="text-xs">Payee {i + 1}</Badge>
                    {payees.length > 1 && (
                      <button onClick={() => removePayee(i)} className="text-destructive hover:text-destructive/80">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Input
                      placeholder="Amount (₦)"
                      type="text"
                      inputMode="decimal"
                      value={p.amount}
                      onChange={(e) => updatePayee(i, "amount", formatMoneyTyping(e.target.value))}
                    />
                    <Input placeholder="Account Name" value={p.accountName} onChange={(e) => updatePayee(i, "accountName", e.target.value)} />
                    <div className="grid grid-cols-2 gap-2">
                      <Select value={p.bank} onValueChange={(v) => updatePayee(i, "bank", v)}>
                        <SelectTrigger><SelectValue placeholder="Select Bank" /></SelectTrigger>
                        <SelectContent>
                          {banks.map((b) => (
                            <SelectItem key={b.id} value={b.name}>{b.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Input
                        placeholder="Account Number"
                        inputMode="numeric"
                        maxLength={10}
                        value={p.accountNumber}
                        onChange={(e) => updatePayee(i, "accountNumber", e.target.value.replace(/[^0-9]/g, ""))}
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}

            {payees.length < 4 && (
              <Button variant="outline" size="sm" className="w-full" onClick={addPayee}>
                <Plus className="h-4 w-4 mr-1" /> Add Payee
              </Button>
            )}

            {payeeTotal > disbursementAmount && (
              <p className="text-xs text-destructive flex items-center gap-1">
                <AlertTriangle className="h-3 w-3" />
                Payee total (NGN {formatAmount(payeeTotal)}) cannot exceed the loan disbursement (NGN {formatAmount(disbursementAmount)})
              </p>
            )}
          </div>
        );

      case 4: // Review
        return (
          <div className="space-y-4">
            <h3 className="text-base font-semibold">5. Review & Submit</h3>
            <Card>
              <CardContent className="p-4 space-y-2 text-sm">
                <p className="font-semibold mb-2">Loan Summary</p>
                <div className="grid grid-cols-2 gap-y-1.5 text-xs">
                  <span className="text-muted-foreground">Type</span><span className="text-right">{selectedType?.label ?? "—"}</span>
                  <span className="text-muted-foreground">Requested</span><span className="text-right">₦{formatAmount(numAmount)}</span>
                  <span className="text-muted-foreground">Profit ({formatProfitRate(profitRate)})</span><span className="text-right">₦{formatAmount(profit)}</span>
                  <span className="text-muted-foreground">Savings part-payment</span><span className="text-right">-₦{formatAmount(numPartPay)}</span><span className="text-muted-foreground">Financed principal</span><span className="text-right">₦{formatAmount(principalAmount)}</span><span className="text-muted-foreground font-semibold">Total</span><span className="text-right font-semibold">₦{formatAmount(totalLoanAmount)}</span>
                  {numPartPay > 0 && (<><span className="text-muted-foreground">Part Payment</span><span className="text-right">₦{formatAmount(numPartPay)}</span></>)}
                  <span className="text-muted-foreground">Duration</span><span className="text-right">{numDuration} months</span>
                  <span className="text-muted-foreground">Monthly Recovery</span><span className="text-right">NGN {formatAmount(computedMonthly)}</span>
                  <span className="text-muted-foreground">Guarantor</span><span className="text-right">{guarantorSearch || "—"}</span>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4 space-y-2">
                <p className="text-sm font-semibold mb-1">Payees</p>
                {payees.map((p, i) => (
                  <div key={i} className="text-xs flex justify-between border-b last:border-0 pb-1.5">
                    <span>{p.accountName} — {p.bank} ({p.accountNumber})</span>
                    <span className="font-semibold">₦{formatAmount(readMoney(p.amount))}</span>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card className="border-primary/20 bg-primary/5">
              <CardContent className="p-4">
                <p className="text-xs leading-relaxed text-muted-foreground">
                  I hereby authorize <strong className="text-foreground">Cooperative Limited</strong>, 
                  to recover the above total amount due over the stated period from my monthly contributions 
                  effectively from the date stated above.
                </p>
              </CardContent>
            </Card>

            <div className="flex items-start gap-3 p-3 bg-muted/40 rounded-lg">
              <Checkbox checked={authConsent} onCheckedChange={(v) => setAuthConsent(v === true)} className="mt-0.5" />
              <label className="text-xs text-muted-foreground cursor-pointer" onClick={() => setAuthConsent(!authConsent)}>
                I agree to the above authorization and confirm all details are correct.
              </label>
            </div>
          </div>
        );
    }
  };

  const stepLabels = ["Eligibility", "Details", "Duration & Recovery", "Payees", "Review"];

  const canProceedStep0 = !!selectedType && !policyLoading && !statementLoading && !hasPendingOfType
    && !((hasActiveLoanOfType || hasOutstandingOfType) && !allowMultipleLoans)
    && (!(hasActiveLoanOfType || hasOutstandingOfType) || activeWarningAck);
  const canProceedStep1 = !!selectedType && numAmount > 0 && !!selectedGuarantor
    && (selectedType.code.toLowerCase() !== "regular" || description.trim().length > 0)
    && (!partPayEnabled || (Number(partPayAmount) <= member.balances.monthlySavings && Number(partPayAmount) > 0))
    && principalAmount > 0;
  const monthlyRecoveryValue = computedMonthly;
  const canProceedStep2 = monthlyRecoveryValue > 0 && !!recoveryStartMonth && numDuration > 0 && !!quote
    && (salaryTrancheDefs.length === 0
      || (trancheAmounts.reduce((sum, value) => sum + readMoney(value), 0) > 0
        && Math.abs(trancheAmounts.reduce((sum, value) => sum + readMoney(value), 0) - monthlyRecoveryValue) < 0.01));
  const canProceedStep3 = payees.length > 0 && payees.every((p) => p.accountName && p.bank && p.accountNumber && readMoney(p.amount) > 0)
    && payeeTotal > 0 && payeeTotal <= disbursementAmount;

  const renderLoanTypeContent = (ledgerType: string) => {
    const option = historyTypeOptions.find((t) => t.value === ledgerType);
    const label = option?.label ?? "Loans";
    const tabLoans = loans
      .filter((l) => l.ledgerType === ledgerType)
      .sort((a, b) =>
        a.status === "Active" && b.status !== "Active"
          ? -1
          : b.status === "Active" && a.status !== "Active"
            ? 1
            : 0,
      );
    const tabApplications = applications.filter(
      (a) =>
        a.status !== "Approved" &&
        ledgerTypeForCategory(a.payload?.category) === ledgerType,
    );
    const tabLegacy = legacyStatements.find((s) => s.ledgerType === ledgerType);
    const tabAccount = loanStatements.find((s) => s.ledgerType === ledgerType);
    const activeForTab = tabLoans.filter((l) => l.status === "Active");
    const outstanding =
      activeForTab.reduce((sum, l) => sum + l.balance, 0) +
      (tabLegacy?.balance ?? 0);

    return (
      <div className="space-y-4">
        <Card className="app-rise bg-gradient-to-br from-primary/10 to-primary/5 border-primary/20">
          <CardContent className="flex items-end justify-between gap-3 p-4">
            <div>
              <p className="text-xs text-muted-foreground">{label} outstanding</p>
              <p className="text-2xl font-bold text-foreground">
                ₦{formatAmount(outstanding)}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {activeForTab.length} active loan
                {activeForTab.length === 1 ? "" : "s"}
              </p>
            </div>
            {outstanding > 0 && tabAccount?.accountId && (
              <Button
                size="sm"
                variant="outline"
                className="shrink-0 gap-1.5"
                onClick={() => navigate(`/members/balance-offset?target=${tabAccount.accountId}`)}
              >
                <ArrowRightLeft className="h-3.5 w-3.5" /> Offset
              </Button>
            )}
          </CardContent>
        </Card>

        {tabLoans.length > 0 && (
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-foreground">Loans</h2>
            {tabLoans.map((loan) => {
              const total = loan.totalRepayable || loan.principal;
              const paidPct =
                total > 0
                  ? Math.min(
                      100,
                      Math.max(0, ((total - loan.balance) / total) * 100),
                    )
                  : 0;
              const monthsRemaining = Math.max(
                0,
                Math.ceil(loan.tenorMonths * (1 - paidPct / 100)),
              );
              return (
                <Card key={loan.id} className={loan.status === "Active" ? "app-rise" : "opacity-90"}>
                  <CardContent className="p-4">
                    <div className="flex items-center gap-3">
                      <div className="min-w-0 flex-1">
                        <p className={`text-sm font-semibold ${paidPct >= 100 ? "text-muted-foreground line-through" : ""}`}>
                          NGN {formatAmount(loan.principal)}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {(loan.approvedAt ?? loan.createdAt).split("T")[0]}
                        </p>
                      </div>
                      <Badge variant={loan.status === "Active" ? "default" : loan.status === "Cancelled" ? "outline" : "secondary"}>
                        {loan.status}
                      </Badge>
                      {loan.status === "Active" && loan.balance > 0 && tabAccount?.accountId && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-8 shrink-0 gap-1 text-xs"
                          onClick={() => navigate(`/members/balance-offset?target=${tabAccount.accountId}`)}
                          title="Offset with savings"
                        >
                          <ArrowRightLeft className="h-3.5 w-3.5" /> Offset
                        </Button>
                      )}
                      <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={() => setStatementLoanId(loan.id)} title="View statement">
                        <FileText className="h-4 w-4" />
                      </Button>
                    </div>
                    <div className="mt-3 flex items-center justify-between text-[11px] text-muted-foreground">
                      <span>Repayment progress</span>
                      <span>{paidPct.toFixed(0)}%</span>
                    </div>
                    <Progress value={paidPct} className="mt-1 h-1.5" />
                    {loan.status === "Active" && monthsRemaining > 0 && (
                      <p className="mt-1 text-[11px] text-muted-foreground">Approx. {monthsRemaining} month{monthsRemaining === 1 ? "" : "s"} remaining</p>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        {tabApplications.length > 0 && (
          <div className="space-y-2">
            <Button
              variant="outline"
              size="sm"
              className="w-full justify-between"
              onClick={() => setApplicationsOpen((open) => !open)}
            >
              <span className="flex items-center gap-2"><HistoryIcon className="h-4 w-4" /> Applications</span>
              <span className="flex items-center gap-1 text-xs text-muted-foreground">{tabApplications.length} <ChevronRight className={`h-3 w-3 transition-transform ${applicationsOpen ? "rotate-90" : ""}`} /></span>
            </Button>
            {applicationsOpen && (
              <Card>
                <CardContent className="divide-y p-0">
                  {tabApplications.map((app) => (
                    <div key={app.id} className="flex items-center gap-3 px-3 py-2.5">
                      <span className="w-20 shrink-0 text-[11px] text-muted-foreground">{app.createdAt.split("T")[0]}</span>
                      <span className="flex-1 font-mono text-xs font-semibold">NGN {formatAmount(app.amount)}</span>
                      <Badge variant={app.status === "Pending" ? "secondary" : app.status === "Rejected" ? "destructive" : app.status === "Cancelled" ? "outline" : "default"} className={app.status === "Cancelled" ? "border-slate-500 text-slate-700 bg-slate-50" : undefined}>{app.status}</Badge>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}
          </div>
        )}

        {tabLegacy && (
          <Card className="app-rise">
            <CardContent className="space-y-3 p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold">{tabLegacy.label}</p>
                  <p className="text-xs text-muted-foreground">Current balance</p>
                </div>
                {tabLegacy.accountCode && (
                  <p className="font-mono text-[10px] text-muted-foreground">
                    {tabLegacy.accountCode}
                  </p>
                )}
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">Balance</span>
                <span className="font-semibold text-destructive">
                  ₦{formatAmount(tabLegacy.balance)}
                </span>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                onClick={() => setOpenLegacyLedgerType(tabLegacy.ledgerType)}
              >
                <FileText className="mr-1 h-4 w-4" />
                View statement
              </Button>
            </CardContent>
          </Card>
        )}

        {statementLoading && tabLoans.length === 0 && tabApplications.length === 0 && !tabLegacy && (
          <div className="py-4 text-center">
            <Loader2 className="mx-auto h-4 w-4 animate-spin text-muted-foreground" />
          </div>
        )}

        {!statementLoading &&
          tabLoans.length === 0 &&
          tabApplications.length === 0 &&
          !tabLegacy && (
            <Card>
              <CardContent className="py-10 text-center">
                <Landmark className="mx-auto mb-3 h-10 w-10 text-muted-foreground/30" />
                <p className="text-sm text-muted-foreground">
                  No {label.toLowerCase()} records yet.
                </p>
              </CardContent>
            </Card>
          )}
      </div>
    );
  };

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-2xl app-stagger">
      {!requestAvailability.loading && !requestAvailability.open && (
        <RequestAvailabilityNotice message={requestAvailability.message} />
      )}
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-foreground">Loans</h1>
        <Button
          disabled={policyLoading || availableTypes.length === 0}
          onClick={() => openWizard()}
          className="app-press rounded-full bg-gradient-to-r from-primary to-primary/80 px-5 font-semibold shadow-md shadow-primary/25 transition-all hover:-translate-y-0.5 hover:shadow-lg hover:brightness-105 disabled:hover:translate-y-0 disabled:hover:shadow-md"
        >
          <Plus className="mr-1.5 h-4 w-4" /> Apply
        </Button>
      </div>

      {!policyLoading && policyError && (
        <Card className="border-destructive/30 bg-destructive/5">
          <CardContent className="p-4 text-xs text-destructive">
            Could not load loan products: {policyError}
          </CardContent>
        </Card>
      )}

      {(policyLoading || dataLoading) && (
        <div className="py-10 text-center">
          <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      )}

      {!dataLoading && !policyLoading && historyTypeOptions.length > 0 && (
        <Tabs
          value={activeLoanType}
          onValueChange={(value) => {
            setActiveLoanType(value);
            setStatementLoanId(null);
            setOpenLegacyLedgerType(null);
          }}
        >
          <TabsList className="scrollbar-hide w-full !flex-nowrap justify-start overflow-x-auto">
            {historyTypeOptions.map((type) => (
              <TabsTrigger
                key={type.value}
                value={type.value}
                className="shrink-0 gap-1.5 app-press"
              >
                {type.label}
              </TabsTrigger>
            ))}
          </TabsList>
          {historyTypeOptions.map((type) => (
            <TabsContent
              key={type.value}
              value={type.value}
              className="space-y-4 mt-4 app-page"
            >
              {renderLoanTypeContent(type.value)}
            </TabsContent>
          ))}
        </Tabs>
      )}

      {!dataLoading && !policyLoading && !policyError && historyTypeOptions.length === 0 && (
        <Card>
          <CardContent className="py-10 text-center">
            <Landmark className="mx-auto mb-3 h-10 w-10 text-muted-foreground/30" />
            <p className="text-sm text-muted-foreground">
              No loan products are configured.
            </p>
          </CardContent>
        </Card>
      )}

      {/* Loan Wizard Dialog */}
      <Dialog open={wizardOpen} onOpenChange={(v) => { setWizardOpen(v); if (!v) resetWizard(); }}>
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base">Loan Application</DialogTitle>
          </DialogHeader>

          {!hasPhoto && (
            <div className="mb-2">
              <ProfilePhotoGateNotice action="a loan application" />
            </div>
          )}

          <div className="mb-4">
            <LoanProgressStepper steps={stepLabels} current={step} />
          </div>

          {renderWizardStep()}

          {/* Navigation */}
          <div className="flex gap-2 pt-2">
            {step > 0 && (
              <Button variant="outline" className="flex-1" onClick={() => setStep(step - 1)}>
                <ChevronLeft className="h-4 w-4 mr-1" /> Back
              </Button>
            )}
            {step < 4 ? (
              <Button
                className="flex-1"
                disabled={
                  (step === 0 && !canProceedStep0) ||
                  (step === 1 && !canProceedStep1) ||
                  (step === 2 && !canProceedStep2) ||
                  (step === 3 && !canProceedStep3)
                }
                onClick={() => setStep(step + 1)}
              >
                Proceed <ChevronRight className="h-4 w-4 ml-1" />
              </Button>
            ) : (
              <Button className="flex-1" disabled={!authConsent || submitting || !hasPhoto || !selectedType || !quote} onClick={handleSubmit}>
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Submit Application"}
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!statementLoanId} onOpenChange={(open) => { if (!open) setStatementLoanId(null); }}>
        <DialogContent className="w-[calc(100vw-2rem)] max-w-lg max-h-[90vh] overflow-x-hidden overflow-y-auto p-4 sm:p-6">
          <DialogHeader><DialogTitle>Loan Statement</DialogTitle></DialogHeader>
          {statementLoanId && <LoanStatementPanel loanId={statementLoanId} />}
        </DialogContent>
      </Dialog>

      <Dialog open={!!openLegacyLedgerType} onOpenChange={(open) => { if (!open) setOpenLegacyLedgerType(null); }}>
        <DialogContent className="w-[calc(100vw-2rem)] max-w-lg max-h-[90vh] overflow-x-hidden overflow-y-auto p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle>
              {legacyStatements.find((s) => s.ledgerType === openLegacyLedgerType)?.label ?? "Loan"} Statement
            </DialogTitle>
          </DialogHeader>
          {(() => {
            const statement = legacyStatements.find((s) => s.ledgerType === openLegacyLedgerType);
            if (!statement) return null;
            return (
              <div className="w-full min-w-0 overflow-hidden">
                <AccountStatementList
                  rows={statement.rows}
                  emptyLabel="No transactions on this loan account yet."
                />
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default MemberLoans;
