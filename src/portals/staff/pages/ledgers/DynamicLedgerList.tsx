import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
import LedgerTable from "@/portals/staff/components/LedgerTable";
import { useLedgerConfig } from "@/portals/staff/context/LedgerConfigContext";
import { listLedgerAccounts, LedgerAccountRow } from "@/shared/services/ledgers";
import { toast } from "@/shared/hooks/use-toast";
import LedgerStatementPanel from "@/portals/staff/components/ledgers/LedgerStatementPanel";

export default function DynamicLedgerList() {
  const { category, type } = useParams<{ category: string; type: string }>();
  const { config } = useLedgerConfig();
  const [rows, setRows] = useState<LedgerAccountRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [panelAccountId, setPanelAccountId] = useState<string | null>(null);

  const cat = config.categories.find((c) => c.slug === category);
  const ledgerType = cat?.types.find((t) => t.slug === type);
  const title = ledgerType ? `${ledgerType.label} Ledger` : `${type ?? ""} Ledger`;
  const basePath = `/staff/ledgers/${category}/${type}`;

  useEffect(() => {
    if (!category || !type) return;
    setLoading(true);
    listLedgerAccounts(category, type)
      .then(setRows)
      .catch((e) =>
        toast({ title: "Failed to load ledger", description: e.message, variant: "destructive" })
      )
      .finally(() => setLoading(false));
  }, [category, type]);

  if (!category || !type) return <div>Invalid ledger path.</div>;

  return (
    <div className="animate-fade-in">
      <h1 className="text-2xl font-bold text-foreground mb-1">{title}</h1>
      <p className="text-muted-foreground mb-4">
        Browse, filter, and export {ledgerType?.label?.toLowerCase() || type} records. Click a row to view statement.
      </p>
      {loading ? (
        <div className="text-center py-12 text-muted-foreground">
          <Loader2 className="inline animate-spin mr-2" size={16} /> Loading ledger…
        </div>
      ) : rows.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground border rounded-xl bg-card">
          No accounts linked to this ledger yet. Create accounts in the Chart of Accounts with the
          “{category}/{type}” ledger link to see them here.
        </div>
      ) : (
        <LedgerTable
          data={rows}
          idKey="memberId"
          nameKey="fullName"
          accountNumberKey="accountNumber"
          rowLink={(row) => `${basePath}/${row.accountId}`}
          onRowSelect={(row) => setPanelAccountId(row.accountId)}
          detailTitle={ledgerType?.label || type}
        />
      )}

      <LedgerStatementPanel
        open={!!panelAccountId}
        onOpenChange={(v) => !v && setPanelAccountId(null)}
        category={category}
        type={type}
        accountId={panelAccountId}
        title={`${ledgerType?.label || type} Statement`}
      />
    </div>
  );
}
