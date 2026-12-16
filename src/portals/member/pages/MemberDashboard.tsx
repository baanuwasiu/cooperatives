import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Wallet,
  Target,
  Landmark,
  ShoppingCart,
  ArrowUpRight,
  ArrowRight,
  ArrowDownToLine,
  ArrowUpToLine,
  Eye,
  EyeOff,
  ShieldCheck,
  Gauge,
  User,
  ArrowRightLeft,
  Store,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/shared/ui/button";
import { useMemberAuth } from "@/portals/member/context/MemberAuthContext";
import { listGuarantorRequestsForMember, type LoanRequestRow } from "@/shared/services/requests";
import { getMemberAccountBalances } from "@/shared/services/memberAccounts";
import { fetchStatementLines } from "@/shared/services/postedTotals";
import { formatAmount } from "@/shared/utils/formatAmount";
import { cn } from "@/shared/lib/utils";
import { toast } from "sonner";

type Service = {
  label: string;
  desc: string;
  icon: LucideIcon;
  path: string;
  count?: number;
};

const MemberDashboard = () => {
  const { member } = useMemberAuth();
  const navigate = useNavigate();
  const [hidden, setHidden] = useState(false);
  const [guarantorRequests, setGuarantorRequests] = useState<LoanRequestRow[]>([]);
  const [recentTxns, setRecentTxns] = useState<{
    id: string;
    date: string;
    description: string;
    debit: number;
    credit: number;
    createdAt: string;
  }[]>([]);

  useEffect(() => {
    if (!member?.id) return;
    let active = true;
    listGuarantorRequestsForMember(member.id)
      .then((rows) => {
        if (!active) return;
        setGuarantorRequests(rows);
        const pending = rows.filter(
          (r) => r.payload?.guarantor?.acceptanceStatus === "pending",
        ).length;
        if (pending > 0) {
          toast.info(
            `You have ${pending} pending guarantor request${pending > 1 ? "s" : ""}`,
            {
              description: "Open Services → Guarantor to review.",
              duration: 5000,
            },
          );
        }
      })
      .catch(() => {
        // The dashboard remains useful even if this convenience fetch fails.
      });
    return () => {
      active = false;
    };
  }, [member?.id]);

  useEffect(() => {
    if (!member?.id) {
      setRecentTxns([]);
      return;
    }
    let active = true;
    getMemberAccountBalances(member.id)
      .then(async (balances) => {
        const accountById = new Map(balances.accounts.map((account) => [account.id, account]));
        const lines = await fetchStatementLines(balances.accounts.map((account) => account.id));
        if (!active) return;
        const rows = lines
          .map((line) => {
            const account = accountById.get(line.account_id);
            if (!account) return null;
            const debit = Number(line.debit) || 0;
            const credit = Number(line.credit) || 0;
            const signed = account.normalSide === "Credit" ? credit - debit : debit - credit;
            return {
              id: line.id,
              date: line.entry_date ?? "",
              description: line.particular || line.narration || line.entry_no,
              createdAt: line.created_at ?? line.entry_date ?? "",
              debit: signed < 0 ? Math.abs(signed) : 0,
              credit: signed > 0 ? signed : 0,
            };
          })
          .filter((row): row is NonNullable<typeof row> => row !== null)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .slice(0, 5);
        setRecentTxns(rows);
      })
      .catch(() => {
        if (active) setRecentTxns([]);
      });
    return () => {
      active = false;
    };
  }, [member?.id]);

  if (!member) return null;

  const totalSavings = member.balances.monthlySavings + member.balances.targetSavings;
  const mask = (v: number) => (hidden ? "••••••" : `₦${formatAmount(v)}`);

  const quickActions = [
    { label: "Withdrawal", icon: ArrowUpRight, path: "/members/withdrawals?request=true" },
    { label: "Deposit", icon: ArrowUpToLine, path: "/members/direct-deposit" },
    { label: "Loan", icon: Landmark, path: "/members/loans?apply=true" },
    { label: "Shop", icon: ShoppingCart, path: "/members/shopping" },
  ];

  const balanceTiles = [
    { label: "Monthly Savings", value: member.balances.monthlySavings, icon: Wallet, path: "/members/savings" },
    { label: "Target Savings", value: member.balances.targetSavings, icon: Target, path: "/members/savings" },
    { label: "Outstanding Loans", value: member.balances.outstandingLoans, icon: Landmark, path: "/members/loans" },
    { label: "Credit Purchases", value: member.balances.creditSales, icon: ShoppingCart, path: "/members/shopping" },
  ];

  const pendingGuarantor = guarantorRequests.filter(
    (r) => r.payload?.guarantor?.acceptanceStatus === "pending",
  ).length;

  const services: Service[] = [
    { label: "Eligibility", desc: "Loan threshold", icon: Gauge, path: "/members/loans/threshold" },
    {
      label: "Guarantor",
      desc: pendingGuarantor > 0 ? `${pendingGuarantor} pending` : "Requests to approve",
      icon: ShieldCheck,
      path: "/members/guarantor-requests",
      count: pendingGuarantor,
    },
    { label: "Balance Offset", desc: "Apply savings to loans", icon: ArrowRightLeft, path: "/members/balance-offset" },
    { label: "Profile", desc: "Your personal details", icon: User, path: "/members/profile" },
    { label: "Market Survey", desc: "Two questions on local buying", icon: Store, path: "/members/market-survey" },
  ];

  return (
    <div className="pb-6">
      {/* ===== Hero ===== */}
      <section className="relative overflow-hidden bg-nav text-nav-foreground rounded-b-[2rem] px-4 pt-5 pb-16 md:rounded-3xl md:mt-4 md:mx-4">
        <div className="pointer-events-none absolute -top-20 -right-16 h-56 w-56 rounded-full bg-indicator/20 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-10 h-56 w-56 rounded-full bg-primary/25 blur-2xl" />

        <div className="relative max-w-2xl mx-auto app-stagger">
          <p className="text-xs/5 opacity-70">Welcome back</p>
          <h1 className="text-lg font-semibold">{member.fullName.split(" ")[0]}</h1>

          <div className="app-shimmer mt-4 rounded-2xl bg-nav-hover/70 border border-nav-border/60 backdrop-blur px-5 py-4">
            <div className="flex items-center gap-2">
              <p className="text-xs uppercase tracking-wide opacity-70">Total Savings</p>
              <button
                onClick={() => setHidden((v) => !v)}
                aria-label={hidden ? "Show balance" : "Hide balance"}
                className="app-press opacity-70 hover:opacity-100"
              >
                {hidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
            <p className="text-[2rem] leading-tight font-bold mt-1 tabular-nums">{mask(totalSavings)}</p>
            <p className="text-[11px] opacity-70 mt-1">Member ID · {member.memberId}</p>
          </div>
        </div>
      </section>

      {/* ===== Quick actions (overlapping pill) ===== */}
      <div className="px-4 -mt-10 relative z-10 max-w-2xl mx-auto">
        <div className="grid grid-cols-4 gap-1 rounded-2xl bg-card border shadow-lg shadow-foreground/5 p-2 app-rise">
          {quickActions.map((a) => (
            <button
              key={a.label}
              onClick={() => navigate(a.path)}
              className="app-press flex flex-col items-center gap-1.5 rounded-xl py-2.5 active:bg-muted/60"
            >
              <span className="h-10 w-10 rounded-full flex items-center justify-center bg-primary/10 text-primary">
                <a.icon className="h-5 w-5" />
              </span>
              <span className="text-[11px] font-medium text-foreground">{a.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* ===== Balance tiles ===== */}
      <div className="px-4 mt-5 max-w-2xl mx-auto">
        <div className="grid grid-cols-2 gap-3 app-stagger">
          {balanceTiles.map((t) => (
            <button
              key={t.label}
              onClick={() => navigate(t.path)}
              className="app-card-press text-left rounded-2xl border bg-card p-4 shadow-sm"
            >
              <span className="h-9 w-9 rounded-xl bg-muted flex items-center justify-center mb-3">
                <t.icon className="h-4.5 w-4.5 text-foreground/70" />
              </span>
              <p className="text-[11px] text-muted-foreground">{t.label}</p>
              <p className="text-base font-bold text-foreground mt-0.5 tabular-nums">{mask(t.value)}</p>
            </button>
          ))}
        </div>
      </div>

      {/* ===== Services grid ===== */}
      <div className="px-4 mt-6 max-w-2xl mx-auto">
        <h2 className="text-sm font-semibold text-foreground mb-3">Other Services</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 app-stagger">
          {services.map((s) => (
            <button
              key={s.label}
              onClick={() => navigate(s.path)}
              className={cn(
                "app-card-press group relative overflow-hidden text-left rounded-2xl border bg-card p-4 shadow-sm",
                "hover:border-primary/40"
              )}
            >
              <span className="h-10 w-10 rounded-2xl bg-gradient-to-br from-primary to-primary/70 text-primary-foreground flex items-center justify-center mb-3 shadow-md shadow-primary/20">
                <s.icon className="h-5 w-5" />
              </span>
              <p className="text-sm font-semibold text-foreground">{s.label}</p>
              <p className="text-[11px] text-muted-foreground leading-tight mt-0.5">{s.desc}</p>
              {s.count ? (
                <span className="absolute top-4 right-4 flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1.5 text-[10px] font-bold text-destructive-foreground">
                  {s.count}
                </span>
              ) : (
                <ArrowRight className="absolute top-4 right-4 h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
              )}
            </button>
          ))}
        </div>
      </div>

      {/* ===== Recent transactions ===== */}
      <div className="px-4 mt-6 max-w-2xl mx-auto">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-sm font-semibold text-foreground">Recent Activity</h2>
          <Button variant="ghost" size="sm" className="text-xs text-primary" onClick={() => navigate("/members/savings")}>
            View all <ArrowRight className="h-3 w-3 ml-1" />
          </Button>
        </div>
        <div className="rounded-2xl border bg-card divide-y overflow-hidden app-stagger">
          {recentTxns.map((txn) => {
            const isCredit = txn.credit > 0;
            return (
              <div key={txn.id} className="app-press flex items-center gap-3 px-4 py-3 active:bg-muted/50">
                <span
                  className={cn(
                    "h-9 w-9 rounded-full flex items-center justify-center shrink-0",
                    isCredit ? "bg-primary/10 text-primary" : "bg-destructive/10 text-destructive"
                  )}
                >
                  {isCredit ? <ArrowDownToLine className="h-4 w-4" /> : <ArrowUpToLine className="h-4 w-4" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground truncate">{txn.description}</p>
                  <p className="text-[11px] text-muted-foreground">{txn.date}</p>
                </div>
                <p className={cn("text-sm font-semibold tabular-nums", isCredit ? "text-primary" : "text-destructive")}>
                  {isCredit ? "+" : "-"}₦{formatAmount(txn.credit || txn.debit)}
                </p>
              </div>
            );
          })}
          {recentTxns.length === 0 && (
            <p className="text-sm text-muted-foreground text-center py-8">No recent transactions</p>
          )}
        </div>
      </div>
    </div>
  );
};

export default MemberDashboard;
