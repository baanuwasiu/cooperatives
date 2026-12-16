import { useEffect, useState } from "react";
import { FileText, Loader2, Target, Wallet } from "lucide-react";

import { Card, CardContent } from "@/shared/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import { Button } from "@/shared/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import { useMemberAuth } from "@/portals/member/context/MemberAuthContext";
import AccountStatementList from "@/portals/member/components/AccountStatementList";
import {
  loadLedgerStatements,
  type LedgerStatement,
} from "@/shared/services/memberStatement";
import {
  fetchSavingsTypes,
  type SavingsTypeOption,
} from "@/shared/services/savingsTypes";
import { formatAmount } from "@/shared/utils/formatAmount";

/**
 * Savings ledgers as tabs, driven by the ledger configuration.
 *
 * The old page hardcoded Monthly and Target, and rendered both even when the
 * member had no account for one. Now:
 *   - the configured savings types decide the labels and order;
 *   - `loadLedgerStatements` drops any type the member has no account for;
 *   - the statement sits behind a View/Hide toggle.
 */
const MemberSavings = () => {
  const { member } = useMemberAuth();
  const [types, setTypes] = useState<SavingsTypeOption[]>([]);
  const [typesLoading, setTypesLoading] = useState(true);
  const [typesError, setTypesError] = useState<string | null>(null);
  const [statements, setStatements] = useState<LedgerStatement[]>([]);
  const [statementsLoading, setStatementsLoading] = useState(false);
  const [tab, setTab] = useState("");
  const [openStatement, setOpenStatement] = useState<string | null>(null);

  const memberId = member?.id;

  useEffect(() => {
    let active = true;
    setTypesLoading(true);
    setTypesError(null);
    fetchSavingsTypes()
      .then((rows) => {
        if (active) setTypes(rows);
      })
      .catch((e) => {
        if (active) setTypesError((e as Error).message);
      })
      .finally(() => {
        if (active) setTypesLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!memberId || types.length === 0) {
      setStatements([]);
      setStatementsLoading(false);
      return;
    }
    let active = true;
    setStatementsLoading(true);
    loadLedgerStatements(
      memberId,
      types.map((t) => ({ ledgerType: t.ledger_type, label: t.label })),
    )
      .then((rows) => {
        if (!active) return;
        setStatements(rows);
        setTab((prev) =>
          rows.some((r) => r.ledgerType === prev)
            ? prev
            : (rows[0]?.ledgerType ?? ""),
        );
      })
      .catch(() => {
        if (active) setStatements([]);
      })
      .finally(() => {
        if (active) setStatementsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [memberId, types]);

  if (!member) return null;

  const loading = typesLoading || statementsLoading;

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-2xl app-stagger">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-foreground">Savings</h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Your savings accounts and statements
          </p>
        </div>
      </div>

      {typesError && (
        <Card className="border-destructive/30 bg-destructive/5">
          <CardContent className="p-4 text-sm text-destructive">
            Could not load savings products: {typesError}
          </CardContent>
        </Card>
      )}

      {loading && (
        <div className="py-10 text-center text-muted-foreground">
          <Loader2 className="mx-auto h-5 w-5 animate-spin" />
        </div>
      )}

      {!loading && !typesError && types.length === 0 && (
        <Card>
          <CardContent className="py-10 text-center">
            <Wallet className="mx-auto mb-3 h-10 w-10 text-muted-foreground/30" />
            <p className="text-sm text-muted-foreground">
              No savings products are currently available. Contact the office.
            </p>
          </CardContent>
        </Card>
      )}

      {!loading && !typesError && types.length > 0 && statements.length === 0 && (
        <Card>
          <CardContent className="py-10 text-center">
            <Wallet className="mx-auto mb-3 h-10 w-10 text-muted-foreground/30" />
            <p className="text-sm text-muted-foreground">
              No savings accounts are provisioned for you yet. Contact the office.
            </p>
          </CardContent>
        </Card>
      )}

      {!loading && statements.length > 0 && (
        <Tabs
          value={tab}
          onValueChange={(value) => {
            setTab(value);
            setOpenStatement(null);
          }}
        >
          <TabsList className="w-full">
            {statements.map((statement) => {
              const Icon = statement.ledgerType === "target_savings" ? Target : Wallet;
              return (
                <TabsTrigger
                  key={statement.ledgerType}
                  value={statement.ledgerType}
                  className="flex-1 gap-1.5 app-press"
                >
                  <Icon className="h-3.5 w-3.5" />
                  {statement.label}
                </TabsTrigger>
              );
            })}
          </TabsList>

          {statements.map((statement) => {
            const isTarget = statement.ledgerType === "target_savings";
            const Icon = isTarget ? Target : Wallet;
            return (
              <TabsContent
                key={statement.ledgerType}
                value={statement.ledgerType}
                className="space-y-4 mt-4 app-page"
              >
                <Card
                  className={
                    isTarget
                      ? "app-rise bg-gradient-to-br from-blue-50 to-blue-50/50 border-blue-200"
                      : "app-rise bg-gradient-to-br from-primary/10 to-primary/5 border-primary/20"
                  }
                >
                  <CardContent className="p-4 flex items-center justify-between">
                    <div>
                      <p className="text-xs text-muted-foreground">
                        {statement.label} Balance
                      </p>
                      <p className="text-2xl font-bold text-foreground">
                        ₦{formatAmount(statement.balance)}
                      </p>
                      {statement.accountCode && (
                        <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                          {statement.accountCode}
                        </p>
                      )}
                    </div>
                    <Icon
                      className={`h-8 w-8 ${isTarget ? "text-blue-400" : "text-primary/40"}`}
                    />
                  </CardContent>
                </Card>

                <Button
                  variant="outline"
                  size="sm"
                  className="w-full"
                  onClick={() => setOpenStatement(statement.ledgerType)}
                >
                  <FileText className="mr-1 h-4 w-4" />
                  View statement
                </Button>
              </TabsContent>
            );
          })}
        </Tabs>
      )}

      <Dialog open={!!openStatement} onOpenChange={(open) => { if (!open) setOpenStatement(null); }}>
        <DialogContent className="w-[calc(100vw-2rem)] max-w-lg max-h-[90vh] overflow-x-hidden overflow-y-auto p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle>{statements.find((s) => s.ledgerType === openStatement)?.label ?? "Savings"} Statement</DialogTitle>
          </DialogHeader>
          {(() => {
            const statement = statements.find((s) => s.ledgerType === openStatement);
            if (!statement) return null;
            return (
              <div className="w-full min-w-0 overflow-hidden">
                <AccountStatementList
                  rows={statement.rows}
                  emptyLabel={`No transactions on this ${statement.label} account yet.`}
                />
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default MemberSavings;
