import { ArrowDownLeft, ArrowUpRight, Loader2 } from "lucide-react";
import { Card, CardContent } from "@/shared/ui/card";
import { formatAmount } from "@/shared/utils/formatAmount";
import type { StatementRow } from "@/shared/services/memberStatement";

/** "12 Mar 2026" — compact and unambiguous on a phone. */
function formatDate(value: string): string {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

/**
 * A member's transaction history, shaped for a phone.
 *
 * WHY NOT A TABLE
 *   The original was five columns — date, description, debit, credit, balance — which
 *   cannot be read on a handset without horizontal scrolling, and whose headings ("debit",
 *   "credit") are bookkeeping language rather than what a member wants to know: did money
 *   come in or go out.
 *
 *   One row carries description and date on the left and a signed amount on the right,
 *   with an arrow that reinforces the direction. Shared by savings and loans so the two
 *   cannot drift apart again.
 */
export default function AccountStatementList({
  rows,
  loading = false,
  emptyLabel = "No transactions yet.",
  flat = false,
}: {
  rows: StatementRow[];
  loading?: boolean;
  emptyLabel?: string;
  /** Transparent variant when the list sits inside another bordered panel. */
  flat?: boolean;
}) {
  if (loading) {
    return (
      <div className="flex items-center justify-center py-10 text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <p className="text-center text-sm text-muted-foreground py-10">{emptyLabel}</p>
    );
  }

  return (
    <Card
      className={
        flat
          ? "w-full min-w-0 overflow-hidden rounded-none border-0 bg-transparent shadow-none"
          : "w-full min-w-0 overflow-hidden rounded-2xl border-0 shadow-sm"
      }
    >
      <CardContent className="p-0 divide-y">
        {rows.map((row) => {
          const incoming = row.amount >= 0;
          return (
            <div key={row.id} className="flex min-w-0 items-center gap-2 px-4 py-3 sm:gap-3">
              <div
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                  incoming ? "bg-primary/10 text-primary" : "bg-destructive/10 text-destructive"
                }`}
              >
                {incoming ? (
                  <ArrowDownLeft className="h-4 w-4" />
                ) : (
                  <ArrowUpRight className="h-4 w-4" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-foreground">
                  {row.description}
                </p>
                <p className="truncate text-[11px] text-muted-foreground">
                  {formatDate(row.date)}
                  {row.reference && ` · ${row.reference}`}
                </p>
              </div>

              <p
                className={`shrink-0 text-right text-xs font-semibold tabular-nums sm:text-sm ${
                  incoming ? "text-primary" : "text-destructive"
                }`}
              >
                {/* The sign is the point: + raised the balance, − reduced it. */}
                {incoming ? "+" : "−"}₦{formatAmount(Math.abs(row.amount))}
              </p>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
