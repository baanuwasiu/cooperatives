import { useState, useMemo, useRef, useEffect, useCallback } from "react";
import {
  listPendingPayments,
  markPaymentsPaid,
  reversePayment,
  type PaymentRow,
  type PaymentSourceType,
} from "@/shared/services/payments";
import { listAdminUsers, type StaffUser } from "@/shared/services/staffUsers";
import { getAppSettings, type AppSettings } from "@/shared/services/appSettings";
import { formatAmount } from "@/shared/utils/formatAmount";
import { useToast } from "@/shared/hooks/use-toast";
import { useAuth } from "@/shared/AuthContext";
import {
  Table, TableHeader, TableBody, TableRow, TableHead, TableCell,
} from "@/shared/ui/table";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/shared/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/shared/ui/select";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Badge } from "@/shared/ui/badge";
import { Checkbox } from "@/shared/ui/checkbox";
import { Label } from "@/shared/ui/label";
import { Textarea } from "@/shared/ui/textarea";
import {
  Search, Download, Landmark, Banknote, CreditCard, RotateCcw, Loader2,
} from "lucide-react";
import { cn } from "@/shared/lib/utils";
import logo from "@/shared/assets/images/cmsmcs_logo.png";
import PaymentVoucherDialog, { paymentVoucherNumber } from "@/portals/staff/components/payments/PaymentVoucherDialog";

type SourceFilter = "all" | PaymentSourceType;

function SourceBadge({ source }: { source: PaymentSourceType }) {
  switch (source) {
    case "loan":
      return <Badge variant="outline" className="whitespace-nowrap border-blue-500 text-blue-600 bg-blue-50"><Landmark className="h-3 w-3 mr-1" />Loan</Badge>;
    case "withdrawal":
      return <Badge variant="outline" className="whitespace-nowrap border-green-600 text-green-700 bg-green-50"><Banknote className="h-3 w-3 mr-1" />Withdrawal</Badge>;
    case "bill-payment":
      return <Badge variant="outline" className="whitespace-nowrap border-orange-500 text-orange-600 bg-orange-50"><CreditCard className="h-3 w-3 mr-1" />Bill Payment</Badge>;
    case "software":
      return <Badge variant="outline" className="whitespace-nowrap border-emerald-600 text-emerald-700 bg-emerald-50"><CreditCard className="h-3 w-3 mr-1" />Software</Badge>;
    default:
      return null;
  }
}

export default function PendingPayments() {
  const { toast } = useToast();
  const { user } = useAuth();
  const actorId = user?.id ?? "";

  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [administrators, setAdministrators] = useState<StaffUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("all");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showSchedule, setShowSchedule] = useState(false);
  const [schoolFeesIncluded, setSchoolFeesIncluded] = useState(false);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const scheduleRef = useRef<HTMLDivElement>(null);

  const [reversalTarget, setReversalTarget] = useState<PaymentRow | null>(null);
  const [reversalReason, setReversalReason] = useState("");
  const [reversalVerifier, setReversalVerifier] = useState("");
  const [voucherPayments, setVoucherPayments] = useState<PaymentRow[]>([]);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setPayments(await listPendingPayments());
    } catch (e) {
      toast({ title: "Failed to load", description: (e as Error).message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => { listAdminUsers().then(setAdministrators).catch(() => {}); }, []);
  useEffect(() => { getAppSettings().then(setSettings).catch(() => setSettings(null)); }, []);

  const filtered = useMemo(() => {
    let list = payments;
    if (sourceFilter !== "all") list = list.filter((p) => p.sourceType === sourceFilter);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (p) =>
          p.payeeName.toLowerCase().includes(q) ||
          p.bankAccountNo.includes(q) ||
          p.description.toLowerCase().includes(q)
      );
    }
    return list;
  }, [payments, sourceFilter, search]);

  const allVisibleSelected = filtered.length > 0 && filtered.every((p) => selectedIds.has(p.id));
  const toggleAll = () => {
    if (allVisibleSelected) setSelectedIds(new Set());
    else setSelectedIds(new Set(filtered.map((p) => p.id)));
  };
  const toggleOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const selectedPayments = useMemo(
    () => payments.filter((p) => selectedIds.has(p.id)),
    [payments, selectedIds]
  );
  const totalSelected = selectedPayments.reduce((s, p) => s + p.amount, 0);

  const today = new Date().toLocaleDateString("en-GB", {
    day: "numeric", month: "long", year: "numeric",
  });
  const scheduleDate = selectedPayments[0]?.paymentDate
    ? new Date(`${selectedPayments[0].paymentDate}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })
    : today;
  const instructionBank = settings?.receiving_bank
    || (selectedPayments.length > 0 ? selectedPayments[0].bankName : "")
    || "____";
  const instructionAccount = settings?.receiving_account_number || "____";
  const scheduleReference = selectedPayments.length
    ? `BS-${selectedPayments[0].paymentNo}-${selectedPayments.length}`
    : "-";
  const voucherNo = selectedPayments.length
    ? paymentVoucherNumber(selectedPayments)
    : "-";

  const handlePayNow = () => {
    if (selectedPayments.length === 0) return;
    setSchoolFeesIncluded(false);
    setShowSchedule(true);
  };

  const handlePrintAndDownload = async () => {
    if (!scheduleRef.current) return;
    const ids = Array.from(selectedIds);
    setBusy(true);
    try {
      const html2pdf = (await import("html2pdf.js")).default;
      await html2pdf()
        .set({
          margin: [10, 10, 10, 10],
          filename: `Bank_Schedule_Instruction_${Date.now()}.pdf`,
          html2canvas: { scale: 2 },
          jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
        })
        .from(scheduleRef.current)
        .save();
    } catch {
      window.print();
    }

    try {
      await markPaymentsPaid(ids, actorId, schoolFeesIncluded);
      const paidRows = selectedPayments.map((payment) => ({
        ...payment,
        status: "Paid" as const,
        paidAt: new Date().toISOString(),
      }));
      setSelectedIds(new Set());
      setShowSchedule(false);
      setVoucherPayments(paidRows);
      await refresh();
      toast({
        title: "Payments Processed",
        description: `${ids.length} payment(s) marked as paid.`,
      });
    } catch (e) {
      toast({ title: "Could not mark paid", description: (e as Error).message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmReversal = async () => {
    if (!reversalTarget || !reversalReason.trim() || !reversalVerifier) return;
    setBusy(true);
    try {
      await reversePayment(reversalTarget.id, actorId, reversalReason, reversalVerifier);
      const verifier = administrators.find((a) => a.userId === reversalVerifier);
      toast({
        title: "Reversal requested",
        description: `${reversalTarget.payeeName} remains pending until the reversal journal is approved.${verifier ? ` Sent to ${verifier.firstName} ${verifier.lastName}.` : ""}`,
      });
      setReversalTarget(null);
      await refresh();
    } catch (e) {
      toast({ title: "Reversal failed", description: (e as Error).message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search payee, account, description…"
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select value={sourceFilter} onValueChange={(v) => setSourceFilter(v as SourceFilter)}>
          <SelectTrigger className="w-[180px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Sources</SelectItem>
            <SelectItem value="loan">Loans</SelectItem>
            <SelectItem value="withdrawal">Withdrawals</SelectItem>
            <SelectItem value="bill-payment">Bill Payments</SelectItem>
            <SelectItem value="software">Software</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="rounded-md border bg-card overflow-x-auto">
        <Table className="table-fixed min-w-[1100px]">
          <TableHeader>
            <TableRow className="bg-muted/50">
              <TableHead className="w-10">
                <Checkbox checked={allVisibleSelected} onCheckedChange={toggleAll} aria-label="Select all" />
              </TableHead>
              <TableHead className="w-[90px]">User ID</TableHead>
              <TableHead className="w-[130px]">Payee Name</TableHead>
              <TableHead className="w-[130px]">Bank</TableHead>
              <TableHead className="w-[120px]">Account No.</TableHead>
              <TableHead className="w-[110px] text-right">Amount (NGN)</TableHead>
              <TableHead className="w-[140px]">Source</TableHead>
              <TableHead className="w-[200px]">Purpose</TableHead>
              <TableHead className="w-[100px]">Payment Date</TableHead>
              <TableHead className="w-[70px] text-center">Action</TableHead>            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={10} className="text-center py-8"><Loader2 className="h-5 w-5 animate-spin mx-auto text-muted-foreground" /></TableCell></TableRow>
            ) : filtered.length === 0 ? (
              <TableRow><TableCell colSpan={10} className="text-center py-8 text-muted-foreground">No pending payments found.</TableCell></TableRow>
            ) : (
              filtered.map((p) => (
                <TableRow key={p.id} className={cn(selectedIds.has(p.id) && "bg-primary/5")}>
                  <TableCell>
                    <Checkbox checked={selectedIds.has(p.id)} onCheckedChange={() => toggleOne(p.id)} aria-label={`Select ${p.payeeName}`} />
                  </TableCell>
                  <TableCell className="font-mono text-xs">{p.memberStaffId ?? "-"}</TableCell>
                  <TableCell className="min-w-0">
                    <span className="block truncate font-medium" title={p.payeeName}>{p.payeeName}</span>
                  </TableCell>
                  <TableCell className="min-w-0">
                    <span className="block truncate" title={p.bankName}>{p.bankName}</span>
                  </TableCell>
                  <TableCell className="min-w-0">
                    <span className="block truncate font-mono text-xs" title={p.bankAccountNo}>{p.bankAccountNo}</span>
                  </TableCell>
                  <TableCell className="text-right font-semibold whitespace-nowrap">NGN {formatAmount(p.amount)}</TableCell>
                  <TableCell><SourceBadge source={p.sourceType} /></TableCell>
                  <TableCell className="min-w-0">
                    <span className="block truncate text-sm text-muted-foreground" title={p.purpose}>{p.purpose}</span>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-sm">{p.paymentDate || (p.approvedAt ? p.approvedAt.split("T")[0] : "-")}</TableCell>
                  <TableCell className="text-center">
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10" onClick={() => { setReversalTarget(p); setReversalReason(""); setReversalVerifier(""); }} title="Reverse payment">
                      <RotateCcw className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <div className="flex items-center justify-between bg-muted/50 rounded-md px-4 py-3 border">
        <div className="text-sm text-muted-foreground">
          <span className="font-semibold text-foreground">{selectedIds.size}</span> of{" "}
          {filtered.length} selected &middot; Total:{" "}
          <span className="font-semibold text-foreground">NGN {formatAmount(totalSelected)}</span>
        </div>
        <Button onClick={handlePayNow} disabled={selectedIds.size === 0 || busy} className="gap-2">
          <Banknote className="h-4 w-4" /> Pay Now
        </Button>
      </div>

      <Dialog open={showSchedule} onOpenChange={setShowSchedule}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Bank Schedule Instruction</DialogTitle>
            <DialogDescription>Review the bank instruction below, then download to process.</DialogDescription>
          </DialogHeader>

          <div ref={scheduleRef} className="bg-white text-black p-8 space-y-6" style={{ fontFamily: "serif" }}>
            <div className="text-center space-y-1">
              <div className="flex justify-center mb-2">
                <img src={logo} alt="Cooperative Limited" className="w-12 h-12 object-contain" />
              </div>
              <h2 className="text-xl font-bold tracking-wide" style={{ fontFamily: "serif" }}>
                COOPERATIVE LIMITED
              </h2>
              <p className="text-sm font-bold tracking-[0.25em]">MEMBER-OWNED · MEMBER-FOCUSED</p>
              <p className="text-xs text-gray-600 italic">Cooperative Limited · Abuja</p>
            </div>
            <hr className="border-gray-400" />
            <div className="text-sm space-y-0.5">
              <p>The Manager,</p>
              <p className="font-medium">{instructionBank},</p>
              <p>Abuja - Nigeria</p>
            </div>
            <p className="text-sm">Date: {scheduleDate}</p>
            <p className="text-sm">Schedule Ref: <span className="font-mono">{scheduleReference}</span></p>
            <p className="text-sm">PV No: <span className="font-mono">{voucherNo}</span></p>
            <p className="text-sm font-bold underline">BANK SCHEDULE INSTRUCTION</p>
            <p className="text-sm leading-relaxed">
              You are kindly instructed to debit our Current Account Number <strong>{instructionAccount}</strong> with the sum of <strong>NGN {formatAmount(totalSelected)}</strong> only and credit the respective beneficiaries' accounts below.
            </p>
            <table className="w-full text-sm border-collapse border border-gray-800">
              <thead>
                <tr className="border border-gray-800 bg-gray-50">
                  <th className="border border-gray-800 text-left py-1.5 px-2 font-bold">SN</th>
                  <th className="border border-gray-800 text-left py-1.5 px-2 font-bold">BENEFICIARY NAME</th>
                  <th className="border border-gray-800 text-left py-1.5 px-2 font-bold">BANK NAME</th>
                  <th className="border border-gray-800 text-left py-1.5 px-2 font-bold">ACCOUNT NUMBER</th>
                  <th className="border border-gray-800 text-right py-1.5 px-2 font-bold">AMOUNT (NGN)</th>
                </tr>
              </thead>
              <tbody>
                {selectedPayments.map((p, i) => (
                  <tr key={p.id} className="border border-gray-800">
                    <td className="border border-gray-800 py-1.5 px-2">{i + 1}</td>
                    <td className="border border-gray-800 py-1.5 px-2 uppercase">{p.payeeName}</td>
                    <td className="border border-gray-800 py-1.5 px-2 uppercase">{p.bankName}</td>
                    <td className="border border-gray-800 py-1.5 px-2 font-mono">{p.bankAccountNo}</td>
                    <td className="border border-gray-800 py-1.5 px-2 text-right">{formatAmount(p.amount)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border border-gray-800 font-bold">
                  <td colSpan={4} className="border border-gray-800 py-1.5 px-2 text-center">Total Amount</td>
                  <td className="border border-gray-800 py-1.5 px-2 text-right">NGN {formatAmount(totalSelected)}</td>
                </tr>
              </tfoot>
            </table>
            {schoolFeesIncluded && (
              <p className="text-xs leading-relaxed italic">
                Additionally, kindly oblige the bearer with Payment Advise(s) in connection with the respective Sums, being payment for School Fees made to respective Beneficiary(s) as indicated in the schedule above.
              </p>
            )}
            <div className="pt-12 grid grid-cols-2 gap-16">
              <div className="space-y-1"><div className="border-b border-black w-full" /><p className="text-xs font-bold">SIGNATURE & NAME</p></div>
              <div className="space-y-1 text-right"><div className="border-b border-black w-full" /><p className="text-xs font-bold">SIGNATURE & NAME</p></div>
            </div>
          </div>

            <div className="flex items-start gap-2 rounded border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
              <input
                id="school-fees-confirmed"
                type="checkbox"
                checked={schoolFeesIncluded}
                onChange={(e) => setSchoolFeesIncluded(e.target.checked)}
                className="mt-0.5"
              />
              <label htmlFor="school-fees-confirmed" className="cursor-pointer">
                School fees is included in the schedule.
              </label>
            </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setShowSchedule(false)}>Cancel</Button>
            <Button onClick={handlePrintAndDownload} disabled={busy} className="gap-2">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              Download PDF & Process
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!reversalTarget} onOpenChange={(open) => !open && setReversalTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reverse Pending Payment</DialogTitle>
            <DialogDescription>
              This will mark the payment as reversed and remove it from the pending list.
            </DialogDescription>
          </DialogHeader>
          {reversalTarget && (
            <div className="space-y-4">
              <div className="bg-destructive/5 border border-destructive/20 rounded-md p-3 space-y-1">
                <p className="text-sm font-medium">{reversalTarget.payeeName}</p>
                <p className="text-sm text-muted-foreground">{reversalTarget.description}</p>
                <p className="text-sm font-semibold">NGN {formatAmount(reversalTarget.amount)}</p>
              </div>
              <div className="space-y-2">
                <Label>Reason for Reversal <span className="text-destructive">*</span></Label>
                <Textarea placeholder="Explain why this payment should be reversed…" value={reversalReason} onChange={(e) => setReversalReason(e.target.value)} rows={3} />
              </div>
              <div className="space-y-2">
                <Label>Send to Administrator for Confirmation <span className="text-destructive">*</span></Label>
                <Select value={reversalVerifier} onValueChange={setReversalVerifier}>
                  <SelectTrigger><SelectValue placeholder="Select an administrator" /></SelectTrigger>
                  <SelectContent>
                    {administrators.filter((a) => String(a.userId) !== String(actorId)).map((a) => (
                      <SelectItem key={a.userId} value={a.userId}>
                        {`${a.firstName} ${a.lastName}`.trim()} — {a.staffId ?? String(a.userId).slice(0, 8)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setReversalTarget(null)}>Cancel</Button>
            <Button variant="destructive" disabled={!reversalReason.trim() || !reversalVerifier || busy} onClick={handleConfirmReversal} className="gap-2">
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              Confirm Reversal
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <PaymentVoucherDialog payments={voucherPayments} onOpenChange={(open) => !open && setVoucherPayments([])} />
    </div>
  );
}
