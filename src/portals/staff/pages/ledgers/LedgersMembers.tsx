import React, { useState } from "react";
import MembersLedgerTable from "@/portals/staff/components/MembersLedgerTable";
import { Button } from "@/shared/ui/button";
import { Upload, Wallet } from "lucide-react";
import BulkReturningMembersDialog from "@/portals/staff/components/BulkReturningMembersDialog";
import ProvisionAccountsDialog from "@/portals/staff/components/ProvisionAccountsDialog";
import { useAuth } from "@/shared/AuthContext";

export default function LedgersMembers() {
  const { isAuditor } = useAuth();
  const [bulkOpen, setBulkOpen] = useState(false);
  const [provisionOpen, setProvisionOpen] = useState(false);

  const [refreshKey, setRefreshKey] = useState(0);

  return (
    <div className="animate-fade-in">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground mb-1">Members Ledger</h1>
          <p className="text-muted-foreground">
            Browse, filter, sort, and export membership financial records.
          </p>
        </div>
        {!isAuditor && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setBulkOpen(true)} className="gap-1.5">
              <Upload className="h-4 w-4" /> Bulk Upload
            </Button>
            <Button variant="outline" size="sm" onClick={() => setProvisionOpen(true)} className="gap-1.5">
              <Wallet className="h-4 w-4" /> Provision Ledger Accounts
            </Button>
          </div>
        )}
      </div>
      <MembersLedgerTable key={refreshKey} />
      <BulkReturningMembersDialog open={bulkOpen} onOpenChange={setBulkOpen} onSeeded={() => setRefreshKey((k) => k + 1)} />
      <ProvisionAccountsDialog open={provisionOpen} onOpenChange={setProvisionOpen} onProvisioned={() => setRefreshKey((k) => k + 1)} />
    </div>
  );
}


