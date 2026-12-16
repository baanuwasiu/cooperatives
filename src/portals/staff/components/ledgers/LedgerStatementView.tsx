import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Loader2 } from "lucide-react";
import { Button } from "@/shared/ui/button";
import LedgerStatement from "@/portals/staff/components/LedgerStatement";
import LiquidateAccountDialog from "@/portals/staff/components/LiquidateAccountDialog";
import ConvertSavingsDialog from "@/portals/staff/components/ConvertSavingsDialog";
import ConvertToLoanDialog from "@/portals/staff/components/ConvertToLoanDialog";
import PayablePaymentSheet from "@/portals/staff/components/PayablePaymentSheet";
import { useLedgerConfig } from "@/portals/staff/context/LedgerConfigContext";
import { getAccountStatement, AccountStatement } from "@/shared/services/ledgers";
import { toast } from "@/shared/hooks/use-toast";
import { useAuth } from "@/shared/AuthContext";

type Props = {
  category: string;
  type: string;
  accountId: string;
  /** Panel mode hides the "back" link and shows an "Open full page" shortcut. */
  variant?: "page" | "panel";
};

/**
 * Renders an account statement. Used both as the full page route and inside
 * the slide-over panel opened from a ledger list.
 */
export default function LedgerStatementView({ category, type, accountId, variant = "page" }: Props) {
  const navigate = useNavigate();
  const { config } = useLedgerConfig();
  const { isAuditor } = useAuth();
  const [statement, setStatement] = useState<AccountStatement | null>(null);
  const [loading, setLoading] = useState(true);
  const [liquidateOpen, setLiquidateOpen] = useState(false);
  const [convertSameOpen, setConvertSameOpen] = useState(false);
  const [convertToRegularOpen, setConvertToRegularOpen] = useState(false);
  const [payPayableOpen, setPayPayableOpen] = useState(false);


  const canLiquidate = !isAuditor && ["loans", "credit-sales", "purchases"].includes(category);
  const canPayPayable = !isAuditor && category === "payables";
  const canConvertSame = !isAuditor && category === "savings";
  const canConvertLoan = !isAuditor && category === "loans";
  const canConvertPurchase = !isAuditor && ["credit-sales", "purchases"].includes(category);

  const reload = () => {
    if (!accountId) return;
    setLoading(true);
    getAccountStatement(accountId)
      .then(setStatement)
      .catch((e) =>
        toast({ title: "Failed to load statement", description: e.message, variant: "destructive" })
      )
      .finally(() => setLoading(false));
  };

  const cat = config.categories.find((c) => c.slug === category);
  const ledgerType = cat?.types.find((t) => t.slug === type);
  const ledgerName = ledgerType?.label || type || "";
  const backPath = `/staff/ledgers/${category}/${type}`;

  useEffect(() => {
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountId]);

  if (loading) {
    return (
      <div className="p-8 text-center text-muted-foreground">
        <Loader2 className="inline animate-spin mr-2" size={16} /> Loading statement…
      </div>
    );
  }

  if (!statement) {
    return (
      <div className="max-w-lg mx-auto mt-20 text-center animate-fade-in">
        <div className="text-4xl mb-4">😕</div>
        <div className="text-lg text-muted-foreground mb-3">
          Account not found in {ledgerName} Ledger.
        </div>
        <Button onClick={() => navigate(backPath)}>Back to {ledgerName} Ledger</Button>
      </div>
    );
  }

  const displayName = statement.member ? statement.member.fullName : statement.account.name;

  const sourceAccount = {
    id: statement.account.id,
    code: statement.account.code,
    name: statement.account.name,
    normalSide: statement.account.normalSide,
  };

  return (
    <div className={variant === "page" ? "p-4" : ""}>
      {variant === "page" ? (
        <button
          className="mb-4 flex items-center gap-2 text-sm text-muted-foreground hover:underline"
          onClick={() => navigate(backPath)}
        >
          <ArrowLeft size={16} /> Back to {ledgerName} Ledger
        </button>
      ) : null}

      <LedgerStatement
        transactions={statement.transactions}
        title={`${displayName} · ${statement.account.code}`}
        actions={
          <>
            {canLiquidate && (
              <Button
                size="sm"
                variant="destructive"
                onClick={() => setLiquidateOpen(true)}
                disabled={statement.totals.balance <= 0}
              >
                Liquidate Account
              </Button>
            )}
            {canConvertSame && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setConvertSameOpen(true)}
                disabled={statement.totals.balance <= 0}
              >
                Convert Savings
              </Button>
            )}
            {canConvertLoan && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setConvertSameOpen(true)}
                disabled={statement.totals.balance <= 0 || !statement.member}
              >
                Convert Loan
              </Button>
            )}
            {canConvertPurchase && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setConvertToRegularOpen(true)}
                disabled={statement.totals.balance <= 0 || !statement.member}
              >
                Convert to Regular Loan
              </Button>
            )}
            {canPayPayable && (
              <Button
                size="sm"
                onClick={() => setPayPayableOpen(true)}
                disabled={statement.totals.balance <= 0}
              >
                Pay Payable
              </Button>
            )}
          </>
        }
      />

      <LiquidateAccountDialog
        open={liquidateOpen}
        onOpenChange={setLiquidateOpen}
        accountBalance={statement.totals.balance}
        accountType={ledgerName}
        memberName={displayName}
        memberRowId={statement.member?.id ?? null}
        account={sourceAccount}
        onSubmitted={reload}
      />

      <ConvertSavingsDialog
        open={convertSameOpen}
        onOpenChange={setConvertSameOpen}
        accountBalance={statement.totals.balance}
        accountType={ledgerName}
        memberName={displayName}
        memberRowId={statement.member?.id ?? null}
        categorySlug={category}
        title={category === "loans" ? "Convert Loan" : undefined}
        account={sourceAccount}
        onSubmitted={reload}
      />

      <PayablePaymentSheet
        open={payPayableOpen}
        onOpenChange={setPayPayableOpen}
        account={sourceAccount}
        balance={statement.totals.balance}
        onSubmitted={reload}
      />

      <ConvertToLoanDialog
        open={convertToRegularOpen}
        onOpenChange={setConvertToRegularOpen}
        accountBalance={statement.totals.balance}
        accountType={ledgerName}
        memberName={displayName}
        memberRowId={statement.member?.id ?? null}
        account={sourceAccount}
        targetLedgerKey="loans/regular"
        onSubmitted={reload}
      />
    </div>
  );
}
