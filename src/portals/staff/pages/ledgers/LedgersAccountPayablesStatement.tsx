
import React from "react";
import { useParams, useNavigate } from "react-router-dom";
import { accountPayablesLedger } from "@/portals/staff/data/ledgers/accountPayablesLedger";
import LedgerStatement from "@/portals/staff/components/LedgerStatement";
import { ArrowLeft } from "lucide-react";

export default function LedgersAccountPayablesStatement() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const entry = accountPayablesLedger.find((e) => e.id === Number(id));

  if (!entry) {
    return (
      <div className="max-w-lg mx-auto mt-20 text-center animate-fade-in">
        <div className="text-4xl mb-4">😕</div>
        <div className="text-lg text-muted-foreground mb-3">
          Vendor not found.
        </div>
        <button
          className="px-4 py-2 rounded bg-primary text-white"
          onClick={() => navigate("/ledgers/payables")}
        >
          Back to Account Payables Ledger
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <button
        className="mb-4 flex items-center gap-2 text-sm text-muted-foreground hover:underline"
        onClick={() => navigate("/ledgers/payables")}
      >
        <ArrowLeft size={16} /> Back to Account Payables Ledger
      </button>
      <h2 className="text-lg font-bold mb-2">
        {entry.fullName} ({entry.memberId})
      </h2>
      <LedgerStatement
        transactions={entry.transactions}
        title={`Account Payables Statement for ${entry.fullName}`}
      />
    </div>
  );
}
