import { useEffect, useState } from "react";
import { Switch } from "@/shared/ui/switch";
import {
  Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle,
} from "@/shared/ui/sheet";
import { Loader2, Eye, EyeOff, Users } from "lucide-react";
import { toast } from "sonner";
import SettingCard from "@/portals/staff/components/settings/SettingCard";
import { fetchLedgerVisibility, setLedgerVisibility, type LoanVisibilityRow } from "@/shared/services/loanVisibility";

/**
 * Lets admins control which loan / credit products members can request
 * from their portal. Admins always see every category regardless of this
 * setting when using Assist Member or direct admin flows.
 */
export default function LoanAccessPanel() {
  const [rows, setRows] = useState<LoanVisibilityRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    fetchLedgerVisibility()
      .then((r) => setRows(
        r.filter((row) => /loan|credit/i.test(row.ledger_type) || /loan|credit/i.test(row.label ?? ""))
         .sort((a, b) => (a.label ?? "").localeCompare(b.label ?? ""))
      ))
      .catch((e) => toast.error("Failed to load", { description: (e as Error).message }))
      .finally(() => setLoading(false));
  }, []);

  const handleToggle = async (row: LoanVisibilityRow, next: boolean) => {
    setBusy(row.ledger_type);
    try {
      await setLedgerVisibility(row.ledger_type, next);
      setRows((prev) => prev.map((r) => r.ledger_type === row.ledger_type ? { ...r, member_visible: next } : r));
      toast.success(next ? "Now visible to members" : "Hidden from members", {
        description: row.label,
      });
    } catch (e) {
      toast.error("Update failed", { description: (e as Error).message });
    } finally { setBusy(null); }
  };

  const visible = rows.filter((r) => r.member_visible).length;

  return (
    <>
      <SettingCard
        icon={Users}
        title="Member Access"
        subtitle="Products members may request in their portal"
        onClick={() => setOpen(true)}
      >
        {loading ? (
          <p className="text-xs text-muted-foreground">Loading…</p>
        ) : rows.length === 0 ? (
          <p className="text-xs text-muted-foreground">No loan/credit types configured yet.</p>
        ) : (
          <div className="space-y-1.5 pt-1">
            {rows.slice(0, 4).map((r) => (
              <div key={r.ledger_type} className="flex items-center justify-between gap-2 text-xs">
                <span className="truncate">{r.label}</span>
                <span className={`shrink-0 inline-flex items-center gap-1 ${r.member_visible ? "text-primary" : "text-muted-foreground"}`}>
                  {r.member_visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                  {r.member_visible ? "Visible" : "Hidden"}
                </span>
              </div>
            ))}
            <p className="text-xs text-muted-foreground pt-1">
              {visible} of {rows.length} visible to members
            </p>
          </div>
        )}
      </SettingCard>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent className="w-full sm:max-w-md overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Member Access — Loans &amp; Credit</SheetTitle>
            <SheetDescription>
              Control which loan and credit products appear in the member portal. Administrators
              always see every option in Assist Member.
            </SheetDescription>
          </SheetHeader>

          <div className="py-6">
            {loading ? (
              <div className="py-8 text-center text-sm text-muted-foreground">
                <Loader2 className="inline animate-spin mr-2 h-4 w-4" />Loading…
              </div>
            ) : rows.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-6">
                No loan/credit ledger types configured yet.
              </p>
            ) : (
              <div className="space-y-2">
                {rows.map((row) => (
                  <div key={row.ledger_type}
                       className="flex items-center justify-between p-3 rounded-md border bg-card">
                    <div className="flex items-center gap-3 min-w-0">
                      {row.member_visible
                        ? <Eye className="h-4 w-4 text-primary shrink-0" />
                        : <EyeOff className="h-4 w-4 text-muted-foreground shrink-0" />}
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{row.label}</p>
                        <p className="text-xs text-muted-foreground font-mono">{row.ledger_type}</p>
                      </div>
                    </div>
                    <Switch
                      checked={row.member_visible}
                      disabled={busy === row.ledger_type}
                      onCheckedChange={(v) => handleToggle(row, v)}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
