import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { ArrowLeft, Users, AlertTriangle, Wand2, Loader2, CheckCircle2 } from "lucide-react";
import { getMember, type MemberRow } from "@/shared/services/members";
import {
  checkMemberProvisioningReadiness,
  provisionMemberAccounts,
  type ProvisioningStatus,
} from "@/shared/services/memberAccounts";
import { Button } from "@/shared/ui/button";
import { toast } from "@/shared/hooks/use-toast";

export default function MemberProfile() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [member, setMember] = useState<MemberRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<ProvisioningStatus | null>(null);
  const [provisioning, setProvisioning] = useState(false);

  const load = async () => {
    if (!id) return;
    setLoading(true);
    try {
      const m = await getMember(id);
      setMember(m);
      if (m) setStatus(await checkMemberProvisioningReadiness(m.id));
    } catch (e: any) {
      toast({ title: "Failed to load member", description: e?.message, variant: "destructive" });
    } finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [id]);

  const handleProvision = async () => {
    if (!member) return;
    setProvisioning(true);
    try {
      const res = await provisionMemberAccounts(member.id);
      toast({
        title: "Accounts provisioned",
        description: `${res.created.length} new account(s) created.`,
      });
      setStatus(await checkMemberProvisioningReadiness(member.id));
    } catch (e: any) {
      toast({ title: "Provisioning failed", description: e?.message, variant: "destructive" });
    } finally { setProvisioning(false); }
  };

  if (loading) {
    return <div className="text-sm text-muted-foreground">Loading member…</div>;
  }

  if (!member) {
    return (
      <div className="max-w-lg mx-auto mt-20 text-center animate-fade-in">
        <div className="text-4xl mb-4">😕</div>
        <div className="text-lg text-muted-foreground mb-3">Member not found.</div>
        <button className="px-4 py-2 rounded bg-primary text-white" onClick={() => navigate("/staff/ledgers/members")}>
          Back to Member Ledgers
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto mt-6 space-y-4">
      <button
        className="flex items-center gap-2 text-sm text-muted-foreground hover:underline"
        onClick={() => navigate("/staff/ledgers/members")}
      >
        <ArrowLeft size={16} /> Back to Member Ledgers
      </button>

      {/* Provisioning banner */}
      {status && !status.ready && (
        <div className={`rounded-xl border p-4 ${
          status.controlsReady
            ? "bg-amber-50 border-amber-200 text-amber-900"
            : "bg-destructive/5 border-destructive/30 text-destructive"
        }`}>
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 mt-0.5 shrink-0" />
            <div className="flex-1 space-y-2">
              <p className="font-semibold text-sm">
                {status.controlsReady
                  ? "Some ledger accounts have not been provisioned for this member."
                  : "Cannot provision — chart-of-accounts controls are incomplete."}
              </p>

              {status.missingControls.length > 0 && (
                <div className="text-xs space-y-0.5">
                  <p className="font-medium">Missing categories / subcategories:</p>
                  <ul className="list-disc list-inside pl-1">
                    {status.missingControls.map((m) => (
                      <li key={m.ledger_type}>{m.label} — {m.reason}</li>
                    ))}
                  </ul>
                  <p className="mt-1 opacity-80">
                    Go to <span className="font-medium">Settings → Ledgers</span> to add the missing entries.
                  </p>
                </div>
              )}

              {status.missingAccounts.length > 0 && (
                <div className="text-xs">
                  <p className="font-medium">Not yet provisioned:</p>
                  <p className="opacity-80">{status.missingAccounts.map((m) => m.label).join(", ")}</p>
                </div>
              )}

              <Button
                size="sm"
                onClick={handleProvision}
                disabled={provisioning || !status.controlsReady}
                className="mt-2"
              >
                {provisioning
                  ? (<><Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> Provisioning…</>)
                  : (<><Wand2 className="h-3.5 w-3.5 mr-1.5" /> Provision Ledger Accounts</>)}
              </Button>
            </div>
          </div>
        </div>
      )}

      {status?.ready && (
        <div className="rounded-xl border bg-primary/5 border-primary/20 p-3 flex items-center gap-2 text-sm text-primary">
          <CheckCircle2 className="h-4 w-4" /> All ledger accounts provisioned.
        </div>
      )}

      <div className="bg-white rounded-xl p-8 shadow border animate-fade-in">
        <div className="flex items-center gap-5 mb-6">
          <div className="bg-accent rounded-full w-16 h-16 flex items-center justify-center">
            <Users size={36} className="text-primary" />
          </div>
          <div>
            <div className="text-xl font-bold">{member.full_name}</div>
            <div className="text-muted-foreground text-sm">Staff ID · {member.staff_id}</div>
            {member.email && <div className="text-muted-foreground text-sm">{member.email}</div>}
          </div>
          <div className="ml-auto">
            <span className={`px-3 py-1 rounded-full text-xs font-semibold ${
              member.status === "Active" ? "bg-green-100 text-green-800"
              : member.status === "Suspended" ? "bg-yellow-100 text-yellow-800"
              : "bg-red-100 text-red-700"
            }`}>{member.status}</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
          <Info label="Phone" value={member.phone || "—"} />
          <Info label="Gender" value={member.gender || "—"} />
          <Info label="Date Joined" value={new Date(member.date_joined).toLocaleDateString()} />
          <Info label="Monthly Savings" value={`₦${(member.monthly_savings ?? 0).toLocaleString()}`} />
          <Info label="Bank" value={member.bank_name || "—"} />
          <Info label="Account No." value={member.bank_account_no || "—"} />
        </div>

        {member.notes && (
          <div className="mt-6 border-t pt-4">
            <p className="text-xs font-semibold text-muted-foreground mb-1 uppercase tracking-wider">Notes</p>
            <p className="text-sm whitespace-pre-line text-foreground/80">{member.notes}</p>
          </div>
        )}
      </div>
    </div>
  );
}

const Info: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div>
    <div className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</div>
    <div className="font-medium">{value}</div>
  </div>
);
