import { useParams } from "react-router-dom";
import LedgerStatementView from "@/portals/staff/components/ledgers/LedgerStatementView";

export default function DynamicLedgerStatement() {
  const { category, type, id } = useParams<{ category: string; type: string; id: string }>();
  if (!category || !type || !id) return <div>Invalid ledger path.</div>;
  return <LedgerStatementView category={category} type={type} accountId={id} variant="page" />;
}
