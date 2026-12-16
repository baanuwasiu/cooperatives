import { useEffect, useState } from "react";
import {
  Banknote, FileText, Landmark, ReceiptText, RefreshCw, Wallet,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { Badge } from "@/shared/ui/badge";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/shared/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import { ScrollArea, ScrollBar } from "@/shared/ui/scroll-area";
import { formatAmount } from "@/shared/utils/formatAmount";
import type { SoftwareBillingSummary } from "@/shared/services/softwareBilling";

const SOURCE_LABELS: Record<string, string> = {
  Loan: "Loan",
  CreditSales: "Credit sale",
  DirectPurchase: "Direct purchase",
};

function displayDate(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString();
}

export default function SoftwareBillingSummaryPanel({
  summary,
  showAnnualCharges = true,
  showUsageCharges = true,
}: {
  summary: SoftwareBillingSummary;
  showAnnualCharges?: boolean;
  showUsageCharges?: boolean;
}) {
  const usageMode = summary.config.billing_mode === "usage";
  const defaultTab = showUsageCharges ? "usage" : showAnnualCharges ? "annual" : "payments";
  const [tab, setTab] = useState(defaultTab);

  useEffect(() => {
    setTab(defaultTab);
  }, [defaultTab]);

  const lastMetric = usageMode
    ? summary.totals.current_month_usage_charges
    : summary.totals.annual_charges;
  const lastMetricLabel = usageMode
    ? "Current month usage"
    : "Annual charges recorded";

  const cards = [
    {
      label: "Software expense",
      value: summary.balances.expense,
      hint: "Posted to Software Licensing Expense",
      icon: Wallet,
    },
    {
      label: "Outstanding liability",
      value: String(Number(summary.balances.payable) + Number(summary.balances.pending_software_payments)),
      hint: `Payable ${formatAmount(summary.balances.payable)} + pending ${formatAmount(summary.balances.pending_software_payments)}`,
      icon: Landmark,
    },
    {
      label: "Paid",
      value: summary.balances.paid_software_payments,
      hint: "Settled Software payments",
      icon: Banknote,
    },
    {
      label: lastMetricLabel,
      value: lastMetric,
      hint: usageMode
        ? `${summary.totals.usage_charges} total usage charges`
        : `${summary.totals.annual_charges} annual charges`,
      icon: ReceiptText,
    },
  ];

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(({ label, value, hint, icon: Icon }) => (
          <Card key={label}>
            <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
              <div>
                <CardDescription className="text-xs">{label}</CardDescription>
                <CardTitle className="mt-1 text-2xl font-semibold tabular-nums">
                  NGN {formatAmount(value)}
                </CardTitle>
              </div>
              <Icon className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <p className="text-[11px] text-muted-foreground">{hint}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Tabs value={tab} onValueChange={setTab} className="space-y-4">
        <ScrollArea className="w-full">
          <TabsList className="w-max">
            {showUsageCharges && (
              <TabsTrigger value="usage" className="whitespace-nowrap">Usage charges</TabsTrigger>
            )}
            {showAnnualCharges && (
              <TabsTrigger value="annual" className="whitespace-nowrap">Annual charges</TabsTrigger>
            )}
            <TabsTrigger value="payments" className="whitespace-nowrap">Payments</TabsTrigger>
            <TabsTrigger value="ledger" className="whitespace-nowrap">Ledger</TabsTrigger>
          </TabsList>
          <ScrollBar orientation="horizontal" />
        </ScrollArea>

        {showUsageCharges && (
          <TabsContent value="usage">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <RefreshCw className="h-4 w-4" /> Usage charges
                </CardTitle>
                <CardDescription>
                  Automatic charges created when loans, credit sales or direct purchases are approved.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Approval</TableHead>
                        <TableHead>Request</TableHead>
                        <TableHead>Base amount</TableHead>
                        <TableHead>Rate</TableHead>
                        <TableHead>Fee</TableHead>
                        <TableHead>Journal</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {summary.usage_charges.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={6} className="py-8 text-center text-sm text-muted-foreground">
                            {usageMode
                              ? "No usage charges have accrued yet."
                              : "Usage charges are not applied to this organisation."}
                          </TableCell>
                        </TableRow>
                      ) : summary.usage_charges.map((charge) => (
                        <TableRow key={charge.id}>
                          <TableCell>
                            <p className="font-medium">{SOURCE_LABELS[charge.source_type] ?? charge.source_type}</p>
                            <p className="text-[11px] text-muted-foreground">{displayDate(charge.source_date)}</p>
                          </TableCell>
                          <TableCell className="font-mono text-xs">
                            {charge.request_reference ?? charge.request_id.slice(0, 8)}
                          </TableCell>
                          <TableCell className="tabular-nums">NGN {formatAmount(charge.base_amount)}</TableCell>
                          <TableCell className="tabular-nums">{(Number(charge.rate) * 100).toFixed(2)}%</TableCell>
                          <TableCell className="font-semibold tabular-nums">NGN {formatAmount(charge.fee_amount)}</TableCell>
                          <TableCell className="font-mono text-xs">{charge.journal_entry_no ?? "—"}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {showAnnualCharges && (
          <TabsContent value="annual">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <FileText className="h-4 w-4" /> Annual licence charges
                </CardTitle>
                <CardDescription>
                  Invoices entered by administrators for the annual recurring licence.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Invoice</TableHead>
                        <TableHead>Licence period</TableHead>
                        <TableHead>Amount</TableHead>
                        <TableHead>Journal</TableHead>
                        <TableHead>Recorded by</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {summary.annual_charges.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={5} className="py-8 text-center text-sm text-muted-foreground">
                            No annual licence charges have been recorded.
                          </TableCell>
                        </TableRow>
                      ) : summary.annual_charges.map((charge) => (
                        <TableRow key={charge.id}>
                          <TableCell>
                            <p className="font-medium">{charge.invoice_no}</p>
                            <p className="text-[11px] text-muted-foreground">
                              {displayDate(charge.invoice_date)}
                            </p>
                          </TableCell>
                          <TableCell className="text-sm">
                            {displayDate(charge.period_start)} – {displayDate(charge.period_end)}
                          </TableCell>
                          <TableCell className="font-semibold tabular-nums">NGN {formatAmount(charge.amount)}</TableCell>
                          <TableCell className="font-mono text-xs">{charge.journal_entry_no ?? "—"}</TableCell>
                          <TableCell className="text-sm text-muted-foreground">{charge.recorded_by ?? "—"}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        )}

        <TabsContent value="payments">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Banknote className="h-4 w-4" /> Software payments
              </CardTitle>
              <CardDescription>
                Payments raised through the Payments module using the Software payment type.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Payment</TableHead>
                      <TableHead>Payee</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead>Amount</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {summary.payments.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="py-8 text-center text-sm text-muted-foreground">
                          No Software payments have been raised yet.
                        </TableCell>
                      </TableRow>
                    ) : summary.payments.map((payment) => (
                      <TableRow key={payment.id}>
                        <TableCell>
                          <p className="font-mono text-xs">{payment.payment_no}</p>
                          <p className="text-[11px] text-muted-foreground">{payment.purpose}</p>
                        </TableCell>
                        <TableCell>{payment.payee_name}</TableCell>
                        <TableCell className="text-sm">{displayDate(payment.payment_date || payment.paid_at)}</TableCell>
                        <TableCell className="font-semibold tabular-nums">NGN {formatAmount(payment.amount)}</TableCell>
                        <TableCell>
                          <Badge variant={payment.status === "Paid" ? "default" : "secondary"}>
                            {payment.status}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="ledger">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Landmark className="h-4 w-4" /> Licensing ledger
              </CardTitle>
              <CardDescription>
                Journal activity in Software Licensing Expense and Software Licensing Payable.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Entry</TableHead>
                      <TableHead>Account</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead className="text-right">Debit</TableHead>
                      <TableHead className="text-right">Credit</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {summary.ledger.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={6} className="py-8 text-center text-sm text-muted-foreground">
                          No journal activity yet.
                        </TableCell>
                      </TableRow>
                    ) : summary.ledger.map((line) => (
                      <TableRow key={line.id}>
                        <TableCell className="text-xs text-muted-foreground">{displayDate(line.date)}</TableCell>
                        <TableCell className="font-mono text-xs">{line.entry_no}</TableCell>
                        <TableCell className="text-sm">{line.account_name}</TableCell>
                        <TableCell className="max-w-[360px] text-sm">{line.description}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {Number(line.debit) ? `NGN ${formatAmount(line.debit)}` : "—"}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {Number(line.credit) ? `NGN ${formatAmount(line.credit)}` : "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
