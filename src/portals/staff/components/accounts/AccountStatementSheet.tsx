import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import {
  Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle,
} from "@/shared/ui/sheet";
import LedgerStatement from "@/portals/staff/components/LedgerStatement";
import { EditTransactionDialog } from "@/portals/staff/components/EditTransactionDialog";
import { getAccountStatement, type AccountStatement } from "@/shared/services/ledgers";
import { updateTransactionMeta } from "@/shared/services/journal";
import { useToast } from "@/shared/hooks/use-toast";
import { useReportingPeriod } from "@/portals/staff/context/ReportingPeriodContext";

export type StatementAccount = {
  id: string;
  code: string;
  name: string;
  normalSide: "Debit" | "Credit";
};

export default function AccountStatementSheet({
  account,
  onClose,
}: {
  account: StatementAccount | null;
  onClose: () => void;
}) {
  const { toast } = useToast();
  const { label: periodLabel } = useReportingPeriod();
  const [statement, setStatement] = useState<AccountStatement | null>(null);
  const [loading, setLoading] = useState(false);
  const [editTx, setEditTx] = useState<any | null>(null);

  const load = useCallback(async () => {
    if (!account) return;
    setLoading(true);
    try {
      setStatement(await getAccountStatement(account.id));
    } catch (error: any) {
      toast({ title: "Could not load statement", description: error.message, variant: "destructive" });
      setStatement(null);
    } finally {
      setLoading(false);
    }
  }, [account, toast]);

  useEffect(() => {
    if (!account) {
      setStatement(null);
      return;
    }
    void load();
  }, [account, load]);

  async function saveEdit(changes: { date: string; narration: string }) {
    if (!editTx) return;
    try {
      await updateTransactionMeta({
        entryId: editTx.entryId,
        lineId: editTx.lineId,
        date: changes.date,
        narration: changes.narration,
      });
      toast({ title: "Transaction updated", description: "The journal date and narration were updated for every account on this entry." });
      setEditTx(null);
      await load();
    } catch (error: any) {
      toast({
        title: "Could not update transaction",
        description: error.message,
        variant: "destructive",
      });
      throw error;
    }
  }

  return (
    <>
      <Sheet open={!!account} onOpenChange={(open) => { if (!open) onClose(); }}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-5xl">
          <SheetHeader>
            <SheetTitle>Account Statement</SheetTitle>
            <SheetDescription>
              {statement
                ? `${statement.account.code} · ${statement.account.name} · Period: ${periodLabel}`
                : "Posted transactions for this account."}
            </SheetDescription>
          </SheetHeader>

          <div className="mt-5">
            {loading ? (
              <div className="flex items-center justify-center py-16 text-muted-foreground">
                <Loader2 className="h-5 w-5 animate-spin" />
              </div>
            ) : statement ? (
              <LedgerStatement
                transactions={statement.transactions}
                title={`${statement.account.code} · ${statement.account.name}`}
                onEditTransaction={setEditTx}
                hideHeader
                showTotals
              />
            ) : (
              <p className="py-10 text-center text-sm text-muted-foreground">No statement available.</p>
            )}
          </div>
        </SheetContent>
      </Sheet>

      {editTx && (
        <EditTransactionDialog
          key={`${editTx.entryId}-${editTx.lineId}`}
          open={!!editTx}
          onOpenChange={(open) => { if (!open) setEditTx(null); }}
          date={editTx.date}
          narration={editTx.particular ?? ""}
          onSave={saveEdit}
        />
      )}
    </>
  );
}
