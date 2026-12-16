import LedgerTable from "@/portals/staff/components/LedgerTable";

// Define props interface for clarity and type safety
interface LedgersSavingsProps {
  data: any[];
  title: string;
  description: string;
  baseRowLinkPath: string; // The base path for the detail page, e.g., "/staff/ledgers/savings/monthly"
}

export default function LedgersSavings({
  data,
  title,
  description,
  baseRowLinkPath,
}: LedgersSavingsProps) {
  return (
    <div className="animate-fade-in">
      <h1 className="text-2xl font-bold text-foreground mb-1">{title}</h1>
      <p className="text-muted-foreground mb-4">{description}</p>
      <LedgerTable
        data={data}
        idKey="memberId"
        nameKey="fullName"
        accountNumberKey="accountNumber"
        rowLink={(row) => `${baseRowLinkPath}/${row.id}`}
        detailTitle="Savings"
      />
    </div>
  );
}
