import { useState, useMemo, useRef, useEffect, useCallback } from "react";
import { listPastPayments, reversePayment, type PaymentRow, type PaymentSourceType } from "@/shared/services/payments";
import { getAppSettings, type AppSettings } from "@/shared/services/appSettings";
import { listAdminUsers, type StaffUser } from "@/shared/services/staffUsers";
import { useAuth } from "@/shared/AuthContext";
import { formatAmount } from "@/shared/utils/formatAmount";
import { useToast } from "@/shared/hooks/use-toast";
import {
  Table, TableHeader, TableBody, TableRow, TableHead, TableCell,
} from "@/shared/ui/table";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/shared/ui/dialog";
import {
  Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle,
} from "@/shared/ui/sheet";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/shared/ui/select";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import DatePicker from "@/shared/ui/date-picker";
import { Badge } from "@/shared/ui/badge";
import {
  Search, ChevronLeft, ChevronRight, Landmark, Banknote, CreditCard, Download, Printer,
  Loader2, FileText, RotateCcw, Eye, List, FileSpreadsheet, LogOut,
} from "lucide-react";
import { cn } from "@/shared/lib/utils";
import logo from "@/shared/assets/images/cmsmcs_logo.png";
import PaymentVoucherDialog, { paymentVoucherNumber } from "@/portals/staff/components/payments/PaymentVoucherDialog";

type SourceFilter = "all" | PaymentSourceType;

type PaymentBatch = {
  batchRef: string;
  payments: PaymentRow[];
  total: number;
  paidAt: string | null;
  status: string;
  sourceTypes: PaymentSourceType[];
};

function SourceBadge({ source }: { source: PaymentSourceType }) {
  switch (source) {
    case "loan":
      return <Badge variant="outline" className="border-blue-500 text-blue-600 bg-blue-50"><Landmark className="h-3 w-3 mr-1" />Loan</Badge>;
    case "withdrawal":
      return <Badge variant="outline" className="border-green-600 text-green-700 bg-green-50"><Banknote className="h-3 w-3 mr-1" />Withdrawal</Badge>;
    case "bill-payment":
      return <Badge variant="outline" className="border-orange-500 text-orange-600 bg-orange-50"><CreditCard className="h-3 w-3 mr-1" />Bill Payment</Badge>;
    case "membership-exit":
      return <Badge variant="outline" className="border-slate-500 text-slate-700 bg-slate-50"><LogOut className="h-3 w-3 mr-1" />Membership Exit</Badge>;
    case "software":
      return <Badge variant="outline" className="border-emerald-600 text-emerald-700 bg-emerald-50"><CreditCard className="h-3 w-3 mr-1" />Software</Badge>;
    default:
      return null;
  }
}

function StatusBadge({ status }: { status: string }) {
  if (status === "Reversed") return <Badge variant="destructive">Reversed</Badge>;
  if (status === "Partially reversed") return <Badge variant="outline" className="border-amber-500 text-amber-700 bg-amber-50">Partially reversed</Badge>;
  return <Badge className="bg-green-600 text-white">Paid</Badge>;
}

function buildBatches(payments: PaymentRow[]): PaymentBatch[] {
  const map = new Map<string, PaymentRow[]>();
  for (const payment of payments) {
    const key = payment.batchRef || payment.paymentNo;
    const list = map.get(key) ?? [];
    list.push(payment);
    map.set(key, list);
  }
  return Array.from(map.entries()).map(([batchRef, rows]) => {
    const reversed = rows.filter((row) => row.status === "Reversed").length;
    const status = reversed === 0 ? "Paid" : reversed === rows.length ? "Reversed" : "Partially reversed";
    const paidAt = rows
      .map((row) => row.paidAt)
      .filter((value): value is string => Boolean(value))
      .sort()
      .at(-1) ?? null;
    return {
      batchRef,
      payments: rows,
      total: rows.reduce((sum, row) => sum + row.amount, 0),
      paidAt,
      status,
      sourceTypes: Array.from(new Set(rows.map((row) => row.sourceType))),
    };
  });
}

const PAGE_SIZE = 7;

export default function PastPayments() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("all");
  const [page, setPage] = useState(1);
  const [allPaymentsOpen, setAllPaymentsOpen] = useState(false);
  const [allPaymentsSearch, setAllPaymentsSearch] = useState("");
  const [allPaymentsStartDate, setAllPaymentsStartDate] = useState("");
  const [allPaymentsEndDate, setAllPaymentsEndDate] = useState("");
  const [paymentPage, setPaymentPage] = useState(1);
  const [batchDetail, setBatchDetail] = useState<PaymentBatch | null>(null);
  const [showSchedule, setShowSchedule] = useState(false);
  const [schedulePayments, setSchedulePayments] = useState<PaymentRow[]>([]);
  const [schoolFeesIncluded, setSchoolFeesIncluded] = useState(false);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [voucherPayments, setVoucherPayments] = useState<PaymentRow[]>([]);
  const [reversalTarget, setReversalTarget] = useState<PaymentRow | null>(null);
  const [reversalReason, setReversalReason] = useState("");
  const [approvers, setApprovers] = useState<StaffUser[]>([]);
  const [reversalApproverId, setReversalApproverId] = useState("");
  const [busy, setBusy] = useState(false);
  const scheduleRef = useRef<HTMLDivElement>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setPayments(await listPastPayments());
    } catch (e) {
      toast({ title: "Failed to load", description: (e as Error).message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => { getAppSettings().then(setSettings).catch(() => setSettings(null)); }, []);
  useEffect(() => { listAdminUsers().then((users) => setApprovers(users.filter((a) => String(a.userId) !== String(user?.id ?? "")))).catch(() => setApprovers([])); }, [user?.id]);

  const batches = useMemo(() => buildBatches(payments), [payments]);
  const filtered = useMemo(() => {
    let list = batches;
    if (sourceFilter !== "all") list = list.filter((batch) => batch.sourceTypes.includes(sourceFilter));
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter((batch) => {
        if (batch.batchRef.toLowerCase().includes(q)) return true;
        return batch.payments.some((p) =>
          p.payeeName.toLowerCase().includes(q)
          || p.bankAccountNo.includes(q)
          || p.description.toLowerCase().includes(q)
          || p.paymentNo.toLowerCase().includes(q)
          || (p.memberStaffId ?? "").toLowerCase().includes(q)
          || String(p.amount).includes(q)
          || (p.paidAt ?? "").includes(q)
        );
      });
    }
    return list;
  }, [batches, sourceFilter, search]);

  const paymentRecordDate = (payment: PaymentRow): string =>
    (payment.paymentDate || payment.paidAt || "").slice(0, 10);

  const filteredPayments = useMemo(() => {
    // This panel is a confirmation record, not an action queue. Only transactions
    // that were actually paid belong here; reversed/pending rows are excluded.
    let list = payments.filter((p) => p.status === "Paid");
    if (sourceFilter !== "all") list = list.filter((p) => p.sourceType === sourceFilter);
    if (allPaymentsStartDate) list = list.filter((p) => paymentRecordDate(p) >= allPaymentsStartDate);
    if (allPaymentsEndDate) list = list.filter((p) => paymentRecordDate(p) <= allPaymentsEndDate);
    if (allPaymentsSearch.trim()) {
      const q = allPaymentsSearch.toLowerCase();
      list = list.filter((p) =>
        p.payeeName.toLowerCase().includes(q)
        || p.purpose.toLowerCase().includes(q)
        || p.bankAccountNo.includes(q)
        || (p.memberStaffId ?? "").toLowerCase().includes(q)
        || String(p.amount).includes(q)
        || paymentRecordDate(p).includes(q)
      );
    }
    return list.sort((a, b) => paymentRecordDate(b).localeCompare(paymentRecordDate(a)));
  }, [payments, sourceFilter, allPaymentsSearch, allPaymentsStartDate, allPaymentsEndDate]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const PAYMENT_PAGE_SIZE = 20;
  const paymentTotalPages = Math.max(1, Math.ceil(filteredPayments.length / PAYMENT_PAGE_SIZE));
  const safePaymentPage = Math.min(paymentPage, paymentTotalPages);
  const paginatedPayments = filteredPayments.slice(
    (safePaymentPage - 1) * PAYMENT_PAGE_SIZE,
    safePaymentPage * PAYMENT_PAGE_SIZE,
  );

  const today = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const scheduleDate = schedulePayments[0]?.paymentDate
    ? new Date(`${schedulePayments[0].paymentDate}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })
    : today;
  const totalSelected = schedulePayments.reduce((sum, payment) => sum + payment.amount, 0);
  const instructionBank = settings?.receiving_bank || schedulePayments[0]?.bankName || "____";
  const instructionAccount = settings?.receiving_account_number || "____";
  const scheduleReference = schedulePayments.length
    ? `BS-${schedulePayments[0].paymentNo}-${schedulePayments.length}`
    : "-";
  const voucherNo = schedulePayments.length ? paymentVoucherNumber(schedulePayments) : "-";

  const paidPayments = (batch: PaymentBatch) => batch.payments.filter((payment) => payment.status === "Paid");

  const openSchedule = (batch: PaymentBatch) => {
    const paid = paidPayments(batch);
    if (!paid.length) {
      toast({ title: "Nothing to schedule", description: "This batch has no paid payments.", variant: "destructive" });
      return;
    }
    setSchedulePayments(paid);
    setSchoolFeesIncluded(paid.some((payment) => payment.schoolFeesIncluded));
    setShowSchedule(true);
  };

  const openVoucher = (batch: PaymentBatch) => {
    const paid = paidPayments(batch);
    if (!paid.length) {
      toast({ title: "No paid payments", description: "A PV can only cover payments actually paid.", variant: "destructive" });
      return;
    }
    setVoucherPayments(paid);
  };

  const handleReprint = async () => {
    if (!scheduleRef.current) return;
    try {
      const html2pdf = (await import("html2pdf.js")).default;
      await html2pdf()
        .set({
          margin: [10, 10, 10, 10],
          filename: `Bank_Schedule_Reprint_${Date.now()}.pdf`,
          html2canvas: { scale: 2 },
          jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
        })
        .from(scheduleRef.current)
        .save();
      toast({ title: "PDF Downloaded", description: `Payment schedule for ${schedulePayments.length} item(s) downloaded.` });
    } catch {
      window.print();
    }
    setShowSchedule(false);
  };

  const handleReverse = async () => {
    if (!reversalTarget || !reversalReason.trim() || !reversalApproverId) return;
    setBusy(true);
    try {
      await reversePayment(reversalTarget.id, "", reversalReason.trim(), reversalApproverId);
      toast({
        title: "Reversal requested",
        description: `${reversalTarget.paymentNo} remains in place until the reversal journal is approved.`,
      });
      setReversalTarget(null);
      setReversalReason("");
      setReversalApproverId("");
      setBatchDetail(null);
      await refresh();
    } catch (e) {
      toast({ title: "Reversal failed", description: (e as Error).message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const downloadCsv = () => {
    const escape = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`;
    const rows = [
      ["Date", "User ID", "Payee", "Purpose", "Amount (NGN)"],
      ...filteredPayments.map((p) => [
        paymentRecordDate(p),
        p.memberStaffId ?? "",
        p.payeeName,
        p.purpose,
        formatAmount(p.amount),
      ]),
    ];
    const csv = rows.map((row) => row.map(escape).join(",")).join("\r\n");
    const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `All_Payments_${allPaymentsStartDate || "start"}_${allPaymentsEndDate || "end"}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Search payment ID, user, payee or amount..." className="pl-9" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); setPaymentPage(1); }} />
        </div>
        <Select value={sourceFilter} onValueChange={(v) => { setSourceFilter(v as SourceFilter); setPage(1); setPaymentPage(1); }}>
          <SelectTrigger className="w-[180px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Sources</SelectItem>
            <SelectItem value="loan">Loans</SelectItem>
            <SelectItem value="withdrawal">Withdrawals</SelectItem>
            <SelectItem value="bill-payment">Bill Payments</SelectItem>
            <SelectItem value="membership-exit">Membership Exits</SelectItem>
            <SelectItem value="software">Software</SelectItem>
          </SelectContent>
        </Select>
        <Button variant="outline" onClick={() => setAllPaymentsOpen(true)} className="gap-2 shrink-0">
          <List className="h-4 w-4" /> Show all Payments
        </Button>
      </div>

      <div className="rounded-md border bg-card overflow-x-auto">
        <Table className="table-fixed min-w-[900px]">
          <TableHeader>
            <TableRow className="bg-muted/50">
              <TableHead className="w-[190px]">Payment ID</TableHead>
              <TableHead className="w-[320px]">Summary</TableHead>
              <TableHead className="w-[130px] text-right">Total (NGN)</TableHead>
              <TableHead className="w-[110px]">Paid Date</TableHead>
              <TableHead className="w-[150px]">Status</TableHead>
              <TableHead className="w-[130px] text-center">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={6} className="text-center py-8"><Loader2 className="h-5 w-5 animate-spin mx-auto text-muted-foreground" /></TableCell></TableRow>
            ) : paginated.length === 0 ? (
              <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">No payment batches found.</TableCell></TableRow>
            ) : (
              paginated.map((batch) => {
                const payeeCount = new Set(batch.payments.map((p) => p.payeeName)).size;
                const userIds = Array.from(new Set(batch.payments.map((p) => p.memberStaffId).filter(Boolean)));
                return (
                  <TableRow key={batch.batchRef} className="cursor-pointer" onClick={() => setBatchDetail(batch)}>
                    <TableCell className="min-w-0">
                      <span className="block truncate font-mono text-xs font-medium" title={batch.batchRef}>{batch.batchRef}</span>
                    </TableCell>
                    <TableCell className="min-w-0">
                      <span className="block truncate font-medium" title={batch.payments.map((p) => p.payeeName).join(", ")}>
                        {batch.payments.length} payment{batch.payments.length !== 1 ? "s" : ""} • {payeeCount} beneficiar{payeeCount !== 1 ? "ies" : "y"}
                      </span>
                      <span className="block truncate text-[11px] text-muted-foreground" title={userIds.join(", ")}>
                        {userIds.length ? `User IDs: ${userIds.join(", ")}` : batch.payments.map((p) => p.purpose).join(" • ")}
                      </span>
                    </TableCell>
                    <TableCell className="text-right font-semibold whitespace-nowrap">NGN {formatAmount(batch.total)}</TableCell>
                    <TableCell className="whitespace-nowrap text-sm">{batch.paidAt ? batch.paidAt.split("T")[0] : "-"}</TableCell>
                    <TableCell><StatusBadge status={batch.status} /></TableCell>
                    <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-center gap-1">
                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setBatchDetail(batch)} title="View batch"><Eye className="h-4 w-4" /></Button>
                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openSchedule(batch)} title="Reprint schedule" disabled={!paidPayments(batch).length}><Printer className="h-4 w-4" /></Button>
                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openVoucher(batch)} title="Generate PV" disabled={!paidPayments(batch).length}><FileText className="h-4 w-4" /></Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <span className="text-sm text-muted-foreground">Page {safePage} of {totalPages}</span>
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon" disabled={safePage <= 1} onClick={() => setPage(safePage - 1)}><ChevronLeft className="h-4 w-4" /></Button>
            <Button variant="outline" size="icon" disabled={safePage >= totalPages} onClick={() => setPage(safePage + 1)}><ChevronRight className="h-4 w-4" /></Button>
          </div>
        </div>
      )}

      <Sheet open={allPaymentsOpen} onOpenChange={setAllPaymentsOpen}>
        <SheetContent className="w-full sm:max-w-6xl overflow-y-auto">
          <SheetHeader>
            <SheetTitle>All Payments</SheetTitle>
            <SheetDescription>Read-only record view. Use grouped history to print a schedule or PV.</SheetDescription>
          </SheetHeader>

          <div className="mt-4 space-y-3">
            <div className="flex flex-nowrap items-end gap-2">
              <div className="relative min-w-0 flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Filter by user, payee, purpose or amount..."
                  className="pl-9"
                  value={allPaymentsSearch}
                  onChange={(e) => { setAllPaymentsSearch(e.target.value); setPaymentPage(1); }}
                />
              </div>
              <div className="w-[132px] shrink-0 space-y-1">
                <label className="text-[11px] font-medium text-muted-foreground" htmlFor="all-payments-start">Start date</label>
                <DatePicker id="all-payments-start" value={allPaymentsStartDate} onChange={(value) => { setAllPaymentsStartDate(value); setPaymentPage(1); }} />
              </div>
              <div className="w-[132px] shrink-0 space-y-1">
                <label className="text-[11px] font-medium text-muted-foreground" htmlFor="all-payments-end">End date</label>
                <DatePicker id="all-payments-end" value={allPaymentsEndDate} onChange={(value) => { setAllPaymentsEndDate(value); setPaymentPage(1); }} />
              </div>
              <Button variant="outline" onClick={downloadCsv} disabled={!filteredPayments.length} className="shrink-0 gap-1.5">
                <FileSpreadsheet className="h-4 w-4" /> CSV
              </Button>
            </div>

            <div className="overflow-hidden rounded-md border">
              <Table className="table-fixed w-full">
                <TableHeader>
                  <TableRow className="bg-muted/40">
                    <TableHead className="w-[100px]">Date</TableHead>
                    <TableHead className="w-[80px]">User ID</TableHead>
                    <TableHead className="w-[180px]">Payee</TableHead>
                    <TableHead className="w-[30%]">Purpose</TableHead>
                    <TableHead className="w-[125px] text-right">Amount (NGN)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedPayments.length === 0 ? (
                    <TableRow><TableCell colSpan={5} className="py-10 text-center text-muted-foreground">No paid payments match these filters.</TableCell></TableRow>
                  ) : paginatedPayments.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="whitespace-nowrap text-sm">{paymentRecordDate(p) || "-"}</TableCell>
                      <TableCell className="font-mono text-xs">{p.memberStaffId ?? "-"}</TableCell>
                      <TableCell className="max-w-0 overflow-hidden"><span className="block truncate" title={p.payeeName}>{p.payeeName}</span></TableCell>
                      <TableCell className="max-w-0 overflow-hidden"><span className="block truncate text-muted-foreground" title={p.purpose}>{p.purpose}</span></TableCell>
                      <TableCell className="text-right font-mono whitespace-nowrap">NGN {formatAmount(p.amount)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">
                {filteredPayments.length} paid payment{filteredPayments.length !== 1 ? "s" : ""}
              </span>
              {paymentTotalPages > 1 && (
                <div className="flex items-center gap-1">
                  <Button variant="outline" size="icon" disabled={safePaymentPage <= 1} onClick={() => setPaymentPage(safePaymentPage - 1)}><ChevronLeft className="h-4 w-4" /></Button>
                  <span className="px-2 text-sm">Page {safePaymentPage} of {paymentTotalPages}</span>
                  <Button variant="outline" size="icon" disabled={safePaymentPage >= paymentTotalPages} onClick={() => setPaymentPage(safePaymentPage + 1)}><ChevronRight className="h-4 w-4" /></Button>
                </div>
              )}
            </div>
          </div>

        </SheetContent>
      </Sheet>

      <Dialog open={!!batchDetail} onOpenChange={(open) => !open && setBatchDetail(null)}>
        <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Payment Batch</DialogTitle>
            <DialogDescription className="font-mono">{batchDetail?.batchRef}</DialogDescription>
          </DialogHeader>
          {batchDetail && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                <div><p className="text-muted-foreground">Payments</p><p className="font-medium">{batchDetail.payments.length}</p></div>
                <div><p className="text-muted-foreground">Beneficiaries</p><p className="font-medium">{new Set(batchDetail.payments.map((p) => p.payeeName)).size}</p></div>
                <div><p className="text-muted-foreground">Total</p><p className="font-mono font-medium">NGN {formatAmount(batchDetail.total)}</p></div>
                <div><p className="text-muted-foreground">Status</p><StatusBadge status={batchDetail.status} /></div>
              </div>

              <div className="rounded-md border overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>User ID</TableHead>
                      <TableHead>Payee</TableHead>
                      <TableHead className="w-[30%]">Purpose</TableHead>
                      <TableHead className="text-right">Amount (NGN)</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {batchDetail.payments.map((p) => (
                      <TableRow key={p.id}>
                        <TableCell className="font-mono text-xs">{p.memberStaffId ?? "-"}</TableCell>
                        <TableCell>{p.payeeName}</TableCell>
                        <TableCell className="max-w-[220px] truncate text-muted-foreground" title={p.purpose}>{p.purpose}</TableCell>
                        <TableCell className="text-right font-mono">NGN {formatAmount(p.amount)}</TableCell>
                        <TableCell><StatusBadge status={p.status} /></TableCell>
                        <TableCell className="text-right">
                          {p.status === "Paid" && (
                            <Button variant="ghost" size="sm" onClick={() => { setReversalTarget(p); setReversalReason(""); }}>
                              <RotateCcw className="h-3.5 w-3.5 mr-1" /> Reverse
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="outline" onClick={() => openSchedule(batchDetail)} disabled={!paidPayments(batchDetail).length}>
                  <Printer className="h-4 w-4 mr-1" /> Reprint Schedule
                </Button>
                <Button onClick={() => openVoucher(batchDetail)} disabled={!paidPayments(batchDetail).length}>
                  <FileText className="h-4 w-4 mr-1" /> Print PV
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={showSchedule} onOpenChange={setShowSchedule}>
        <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Bank Schedule Instruction</DialogTitle>
            <DialogDescription>Reprint of the schedule for the selected paid payments.</DialogDescription>
          </DialogHeader>

          <div ref={scheduleRef} className="bg-white text-black p-8 space-y-6" style={{ fontFamily: "serif" }}>
            <div className="text-center space-y-1">
              <div className="flex justify-center mb-2"><img src={logo} alt="Cooperative Limited" className="w-12 h-12 object-contain" /></div>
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
                {schedulePayments.map((p, i) => (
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

          <p className="rounded border bg-muted/30 p-3 text-xs text-muted-foreground">
            School-fees clause: {schoolFeesIncluded ? "included (recorded with the original schedule)." : "not included in the original schedule."}
          </p>

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setShowSchedule(false)}>Cancel</Button>
            <Button onClick={handleReprint} className="gap-2"><Download className="h-4 w-4" /> Download PDF</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!reversalTarget} onOpenChange={(open) => !open && setReversalTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reverse Payment</DialogTitle>
            <DialogDescription>
              This will mark {reversalTarget?.paymentNo} reversed and mirror the approval and clearing journals.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <label className="text-sm font-medium" htmlFor="past-reversal-reason">Reason *</label>
            <Input
              id="past-reversal-reason"
              value={reversalReason}
              onChange={(e) => setReversalReason(e.target.value)}
              placeholder="Reason for reversal"
            />
          </div>
          <div className="space-y-2 py-2">
            <label className="text-sm font-medium" htmlFor="past-reversal-approver">Reversal Approver *</label>
            <Select value={reversalApproverId} onValueChange={setReversalApproverId}>
              <SelectTrigger id="past-reversal-approver"><SelectValue placeholder="Select approver" /></SelectTrigger>
              <SelectContent>
                {approvers.map((a) => (
                  <SelectItem key={a.userId} value={a.userId}>
                    {`${a.firstName} ${a.lastName}`.trim()} — {a.staffId ?? String(a.userId).slice(0, 8)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReversalTarget(null)}>Cancel</Button>
            <Button variant="destructive" onClick={handleReverse} disabled={busy || !reversalReason.trim() || !reversalApproverId}>
              Reverse Payment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <PaymentVoucherDialog payments={voucherPayments} onOpenChange={(open) => !open && setVoucherPayments([])} />
    </div>
  );
}
