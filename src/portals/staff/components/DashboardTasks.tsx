import { Link } from "react-router-dom";
import { Badge } from "@/shared/ui/badge";
import {
  Users,
  FileText,
  DollarSign,
  Banknote,
  CreditCard,
  Pen,
  User,
  Landmark,
  BadgeDollarSign,
  ChevronRight,
} from "lucide-react";

const tasks = [
  {
    key: "registrations",
    title: "Registration Approvals",
    count: 3,
    icon: Users,
    to: "/staff/requests/all",
    description: "Approve new member registrations",
  },
  {
    key: "regular_loans",
    title: "Regular Loan Requests",
    count: 2,
    icon: DollarSign,
    to: "/staff/loans/regular",
    description: "Approve or reject regular loan requests",
  },
  {
    key: "special_loans",
    title: "Special Loan Requests",
    count: 1,
    icon: BadgeDollarSign,
    to: "/staff/loans/special",
    description: "Approve or reject special loan requests",
  },
  {
    key: "ram_loans",
    title: "Ram Loan Requests",
    count: 1,
    icon: Landmark,
    to: "/staff/loans/ram",
    description: "Approve or reject Ram loan requests",
  },
  {
    key: "admin_loans",
    title: "Administrator Loan Requests",
    count: 0,
    icon: Pen,
    to: "/staff/loans/admin",
    description: "Approve or reject administrator loan requests",
  },
  {
    key: "withdrawals",
    title: "Withdrawal Requests",
    count: 2,
    icon: Banknote,
    to: "/staff/requests/all",
    description: "Approve or reject withdrawal requests",
  },
  {
    key: "purchases",
    title: "Purchases",
    count: 0,
    icon: CreditCard,
    to: "/staff/stockroom/sales",
    description: "Approve member/non-member purchase requests",
  },
  {
    key: "deposits",
    title: "Deposits",
    count: 1,
    icon: Banknote,
    to: "/staff/ledgers/savings/monthly",
    description: "Review deposit submissions",
  },
  {
    key: "journals",
    title: "Journal Entries",
    count: 1,
    icon: FileText,
    to: "/staff/journal/entries",
    description: "Approve or review journal entries",
  },
  {
    key: "payments",
    title: "Payments",
    count: 4,
    icon: Pen,
    to: "/staff/payments/pending",
    description: "Authorize pending payments",
  },
  {
    key: "profile_updates",
    title: "Profile Update Approvals",
    count: 0,
    icon: User,
    to: "/staff/requests/all",
    description: "Review and approve profile updates",
  },
];

export default function DashboardTasks() {
  const pending = tasks.filter((t) => t.count > 0);
  const totalPending = pending.reduce((sum, t) => sum + t.count, 0);

  return (
    <section>
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <h2 className="text-lg font-semibold text-foreground">Tasks</h2>
          {totalPending > 0 && (
            <Badge className="bg-destructive text-destructive-foreground text-xs px-2 py-0.5">
              {totalPending} pending
            </Badge>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
        {tasks.map((task) => {
          const Icon = task.icon;
          const hasPending = task.count > 0;

          return (
            <Link
              to={task.to}
              key={task.key}
              className={`
                group flex items-center gap-4 p-4 rounded-lg border transition-all duration-200
                bg-card hover:shadow-sm
                ${hasPending 
                  ? "border-primary/20 hover:border-primary/40" 
                  : "border-border hover:border-border"
                }
              `}
            >
              <div className={`shrink-0 p-2.5 rounded-lg ${hasPending ? "bg-primary/10" : "bg-muted"}`}>
                <Icon className={`h-5 w-5 ${hasPending ? "text-primary" : "text-muted-foreground"}`} />
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className={`text-sm font-medium truncate ${hasPending ? "text-foreground" : "text-muted-foreground"}`}>
                    {task.title}
                  </span>
                  {hasPending && (
                    <Badge variant="secondary" className="bg-destructive/10 text-destructive text-xs shrink-0">
                      {task.count}
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-muted-foreground truncate mt-0.5">
                  {task.description}
                </p>
              </div>

              <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" />
            </Link>
          );
        })}
      </div>
    </section>
  );
}
