import LedgerTable from "@/portals/staff/components/LedgerTable";

// Define props interface for clarity and type safety
interface LedgersCreditSalesProps {
  data: any[];
  title: string;
  description: string;
  baseRowLinkPath: string;
}

export default function LedgersCreditSales({
  data,
  title,
  description,
  baseRowLinkPath,
}: LedgersCreditSalesProps) {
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
        detailTitle="Credit Sales"
      />
    </div>
  );
}

// export default function LedgersCreditSales() {
//   return (
//     <div className="p-4 animate-fade-in">
//       <h1 className="text-2xl font-bold text-foreground mb-1">
//         Credit Sales Ledger
//       </h1>
//       <p className="text-muted-foreground mb-4">
//         Browse, filter, and export members' credit purchases/recoveries. Click a
//         row to view transactions.
//       </p>
//       <LedgerTable
//         data={creditSalesLedger}
//         idKey="memberId"
//         nameKey="fullName"
//         accountNumberKey="accountNumber"
//         rowLink={(row) => `/ledgers/credit-sales/${row.id}`}
//         detailTitle="Credit Sales"
//       />
//     </div>
//   );
// }
