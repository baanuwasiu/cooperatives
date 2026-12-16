import React from "react";
import { useParams, useNavigate } from "react-router-dom";
import { creditSalesLedger } from "@/portals/staff/data/ledgers/creditSalesLedger";
import LedgerStatement from "@/portals/staff/components/LedgerStatement";
import { ArrowLeft } from "lucide-react";

export default function LedgersCreditSalesStatement() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const entry = creditSalesLedger.find((e) => e.id === Number(id));

  if (!entry) {
    return (
      <div className="max-w-lg mx-auto mt-20 text-center animate-fade-in">
        <div className="text-4xl mb-4">😕</div>
        <div className="text-lg text-muted-foreground mb-3">
          Member not found.
        </div>
        <button
          className="px-4 py-2 rounded bg-primary text-white"
          onClick={() => navigate("/ledgers/credit-sales")}
        >
          Back to Credit Sales Ledger
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <button
        className="mb-4 flex items-center gap-2 text-sm text-muted-foreground hover:underline"
        onClick={() => navigate("/ledgers/credit-sales")}
      >
        <ArrowLeft size={16} /> Back to Credit Sales Ledger
      </button>
      <h2 className="text-lg font-bold mb-2">
        {entry.fullName} ({entry.memberId})
      </h2>
      <LedgerStatement
        transactions={entry.transactions}
        title={`Credit Sales Statement for ${entry.fullName}`}
      />
    </div>
  );
}
