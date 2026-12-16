import React from "react";
import LedgerTable from "@/portals/staff/components/LedgerTable";

// Define props interface for clarity and type safety
interface LedgersAccountPayablesProps {
  data: any[];
  title: string;
  description: string;
  baseRowLinkPath: string;
}

export default function LedgersAccountPayables({
  data,
  title,
  description,
  baseRowLinkPath,
}: LedgersAccountPayablesProps) {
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
        detailTitle="Payables"
      />
    </div>
  );
}

// export default function LedgersAccountPayables() {
//   return (
//     <div className="p-4 animate-fade-in">
//       <h1 className="text-2xl font-bold text-foreground mb-1">
//         Account Payables Ledger
//       </h1>
//       <p className="text-muted-foreground mb-4">
//         Browse, filter, and export cooperative obligations to vendors. Click a
//         row to view statement.
//       </p>
//       <LedgerTable
//         data={accountPayablesLedger}
//         idKey="vendorId"
//         nameKey="vendorName"
//         accountNumberKey="accountNumber"
//         rowLink={(row) => `/ledgers/payables/${row.id}`}
//         detailTitle="Account Payables"
//       />
//     </div>
//   );
// }
