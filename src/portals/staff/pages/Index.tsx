import { useEffect, useState } from "react";
import { Users, Wallet, BadgeDollarSign, TrendingUp, ArrowUpRight, ShoppingCart, FileText, Landmark } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { Badge } from "@/shared/ui/badge";
import { Skeleton } from "@/shared/ui/skeleton";
import { formatAmount } from "@/shared/utils/formatAmount";
import { getDashboardMetrics, type DashboardMetrics, type MetricValue } from "@/shared/services/dashboardMetrics";

type CardDef = {
  label: string;
  icon: any;
  key: keyof DashboardMetrics;
  format: "money" | "count";
  subLabel: (m: MetricValue) => string;
};

const cardDefs: CardDef[] = [
  {
    label: "Active Members",
    icon: Users,
    key: "activeMembers",
    format: "count",
    subLabel: (m) => (m.hasData ? `${m.count} total` : "No data yet"),
  },
  {
    label: "Cash & Cash Equivalent",
    icon: Landmark,
    key: "cashAndEquivalents",
    format: "money",
    subLabel: (m) =>
      m.hasData
        ? `${m.count} account${m.count === 1 ? "" : "s"}`
        : "No cash accounts",
  },
  {
    label: "Monthly Recoveries",
    icon: Wallet,
    key: "monthlyRecoveries",
    format: "money",
    subLabel: (m) => (m.hasData ? "This month" : "No recoveries yet"),
  },
  {
    label: "Regular Loans",
    icon: BadgeDollarSign,
    key: "regularLoans",
    format: "money",
    subLabel: (m) => (m.hasData ? "Ledger balance" : "No loan accounts"),
  },
  {
    label: "Special Loans",
    icon: BadgeDollarSign,
    key: "specialLoans",
    format: "money",
    subLabel: (m) => (m.hasData ? "Ledger balance" : "No loan accounts"),
  },
  {
    label: "Ram Loans",
    icon: TrendingUp,
    key: "ramLoans",
    format: "money",
    subLabel: (m) => (m.hasData ? "Ledger balance" : "No loan accounts"),
  },
  {
    label: "Credit Sales",
    icon: ShoppingCart,
    key: "creditSales",
    format: "money",
    subLabel: (m) => (m.hasData ? "Outstanding" : "No credit accounts"),
  },
  {
    label: "Account Payables",
    icon: FileText,
    key: "accountPayables",
    format: "money",
    subLabel: (m) => (m.hasData ? "Outstanding" : "No payables accounts"),
  },
];

function formatValue(m: MetricValue, format: "money" | "count") {
  if (format === "money") return `₦${formatAmount(m.value)}`;
  return String(m.count ?? m.value ?? 0);
}

const Index = () => {
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const loanData = metrics
    ? [
        { name: "Regular", value: metrics.regularLoans.value },
        { name: "Special", value: metrics.specialLoans.value },
        { name: "Ram", value: metrics.ramLoans.value },
      ]
    : [];
  const totalLoanBook = loanData.reduce((sum, item) => sum + item.value, 0);
  const incomeExpenseData = metrics
    ? [
        { name: "Income", value: metrics.income.value },
        { name: "Expenses", value: metrics.expenses.value },
      ]
    : [];
  const netIncome = metrics ? metrics.income.value - metrics.expenses.value : 0;
  const compactMoney = (value: number) => {
    const sign = value < 0 ? "-" : "";
    const amount = Math.abs(value);
    return amount >= 1_000_000
      ? `${sign}₦${(amount / 1_000_000).toFixed(1)}m`
      : amount >= 1_000
        ? `${sign}₦${Math.round(amount / 1_000)}k`
        : `${sign}₦${Math.round(amount)}`;
  };

  useEffect(() => {
    let mounted = true;
    getDashboardMetrics()
      .then((m) => {
        if (mounted) setMetrics(m);
      })
      .catch(() => {
        if (mounted) setError(true);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const renderCard = (card: CardDef) => {
    const Icon = card.icon;
    const m = metrics?.[card.key];
    return (
      <div
        key={card.label}
        className="group bg-card border border-border rounded-lg p-5 hover:shadow-md transition-all duration-200 hover:border-primary/30"
      >
        <div className="flex items-center justify-between mb-3">
          <div className="p-2.5 rounded-lg bg-primary/10 text-primary">
            <Icon className="h-5 w-5" />
          </div>
          <ArrowUpRight className="h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
        </div>
        <div className="space-y-1">
          <p className="text-sm text-muted-foreground">{card.label}</p>
          {loading ? (
            <Skeleton className="h-8 w-24" />
          ) : error ? (
            <p className="text-2xl font-bold text-foreground tracking-tight">—</p>
          ) : (
            <p className="text-2xl font-bold text-foreground tracking-tight">
              {m ? formatValue(m, card.format) : "—"}
            </p>
          )}
          {loading ? (
            <Skeleton className="h-3 w-16" />
          ) : error ? (
            <p className="text-xs text-muted-foreground">Unable to load</p>
          ) : (
            <p className={`text-xs font-medium ${m?.hasData ? "text-primary" : "text-muted-foreground"}`}>
              {m ? card.subLabel(m) : "No data yet"}
            </p>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Dashboard</h1>
      </div>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Financial overview</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {cardDefs.map(renderCard)}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="border-border/70">
          <CardHeader className="pb-2">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <CardTitle className="text-base">Loan Portfolio</CardTitle>
                <p className="mt-1 text-xs text-muted-foreground">Outstanding balances by loan type</p>
              </div>
              <Badge variant="outline" className="font-mono">Total {compactMoney(totalLoanBook)}</Badge>
            </div>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-64 w-full" />
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={loanData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fontSize: 12 }} />
                    <YAxis tickLine={false} axisLine={false} width={54} tick={{ fontSize: 11 }} tickFormatter={(value) => compactMoney(Number(value))} />
                    <Tooltip cursor={{ fill: "hsl(var(--muted) / 0.45)" }} formatter={(value: number) => [compactMoney(Number(value)), "Outstanding"]} />
                    <Bar dataKey="value" radius={[6, 6, 0, 0]} maxBarSize={90}>
                      {loanData.map((entry, index) => (
                        <Cell key={entry.name} fill={["hsl(var(--primary))", "#2f9e6f", "#8fbf6f"][index]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-border/70">
          <CardHeader className="pb-2">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <CardTitle className="text-base">Income vs Expenses</CardTitle>
                <p className="mt-1 text-xs text-muted-foreground">Ledger position across revenue and expense accounts</p>
              </div>
              <Badge variant={netIncome >= 0 ? "outline" : "destructive"} className="font-mono">
                Net {compactMoney(netIncome)}
              </Badge>
            </div>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-64 w-full" />
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={incomeExpenseData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fontSize: 12 }} />
                    <YAxis tickLine={false} axisLine={false} width={54} tick={{ fontSize: 11 }} tickFormatter={(value) => compactMoney(Number(value))} />
                    <Tooltip cursor={{ fill: "hsl(var(--muted) / 0.45)" }} formatter={(value: number) => [compactMoney(Number(value)), "Amount"]} />
                    <Bar dataKey="value" radius={[6, 6, 0, 0]} maxBarSize={90}>
                      <Cell fill="hsl(var(--primary))" />
                      <Cell fill="#d97706" />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default Index;
