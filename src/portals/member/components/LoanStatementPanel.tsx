import { useEffect, useState } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";

import AccountStatementList from "@/portals/member/components/AccountStatementList";
import { fetchLoanStatement, type LoanStatement } from "@/shared/services/loanStatement";

/**
 * One loan's statement, shown in a modal from its loan row.
 *
 * This follows the Savings presentation: the balance stays in the card above,
 * and the statement opens on demand without overcrowding the page.
 */
export default function LoanStatementPanel({ loanId }: { loanId: string }) {
  const [statement, setStatement] = useState<LoanStatement | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetchLoanStatement(loanId)
      .then((next) => {
        if (active) setStatement(next);
      })
      .catch((e) => {
        if (active) setError((e as Error).message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loanId]);

  if (loading) {
    return (
      <div className="py-6 text-center text-muted-foreground">
        <Loader2 className="mx-auto h-5 w-5 animate-spin" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
        {error}
      </div>
    );
  }

  if (!statement) return null;

  const pendingOnly =
    statement.linkedCount > 0 && statement.postedCount === 0;

  return (
    <div className="w-full min-w-0 space-y-2 overflow-hidden rounded-xl border bg-muted/10 p-2">
      {pendingOnly && (
        <div className="flex gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            This loan's journal is awaiting approval. Transactions will appear once
            it is posted.
          </p>
        </div>
      )}

      <AccountStatementList
        rows={statement.rows}
        emptyLabel={
          pendingOnly
            ? "No posted transactions yet — the loan journal is awaiting approval."
            : "No transactions on this loan yet."
        }
        flat
      />
    </div>
  );
}
