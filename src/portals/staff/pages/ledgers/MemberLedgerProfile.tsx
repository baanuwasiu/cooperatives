import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { ArrowLeft, CalendarDays, Loader2, LogOut } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { formatAmount } from "@/shared/utils/formatAmount";
import {
  getMember, updateMemberStatus, getDeductionInstructions,
  MemberRow, DeductionInstruction,
} from "@/shared/services/members";
import { toast } from "@/shared/hooks/use-toast";
import { useAuth } from "@/shared/AuthContext";
import MembershipExitSheet from "@/portals/staff/components/MembershipExitSheet";

function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const parsed = new Date(value.includes("T") ? value : value.replace(" ", "T"));
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export default function MemberLedgerProfile() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isAuditor } = useAuth();
  const [member, setMember] = useState<MemberRow | null>(null);
  const [deductions, setDeductions] = useState<DeductionInstruction[]>([]);
  const [loading, setLoading] = useState(true);
  const [exitOpen, setExitOpen] = useState(false);

  useEffect(() => {
    if (!id) return;
    (async () => {
      try {
        const m = await getMember(id);
        setMember(m);
        if (m) setDeductions(await getDeductionInstructions(m.id));
      } catch (e: any) {
        toast({ title: "Failed", description: e.message, variant: "destructive" });
      } finally { setLoading(false); }
    })();
  }, [id]);

  async function toggleStatus() {
    if (!member) return;
    const next = member.status === "Active" ? "Suspended" : "Active";
    try {
      await updateMemberStatus(member.id, next);
      setMember({ ...member, status: next });
      toast({ title: `Member ${next.toLowerCase()}` });
    } catch (e: any) {
      toast({ title: "Failed", description: e.message, variant: "destructive" });
    }
  }

  if (loading) {
    return <div className="text-center text-muted-foreground"><Loader2 className="inline animate-spin mr-2" />Loading…</div>;
  }
  if (!member) {
    return (
      <div className="max-w-lg mx-auto mt-20 text-center animate-fade-in">
        <div className="text-lg text-muted-foreground mb-3">Member not found.</div>
        <Button onClick={() => navigate("/staff/ledgers/members")}>Back</Button>
      </div>
    );
  }

  const t1 = deductions.find(d => d.tranche === "Tranche1") ?? { enabled: false, amount: 0, tranche: "Tranche1" as const };
  const t2 = deductions.find(d => d.tranche === "Tranche2") ?? { enabled: false, amount: 0, tranche: "Tranche2" as const };

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <button
        className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
        onClick={() => navigate("/staff/ledgers/members")}
      >
        <ArrowLeft size={16} /> Back to Members Ledger
      </button>

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-5 border-b bg-nav p-5 text-nav-foreground sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="flex items-center gap-4">
            {member.photo_url ? (
              <img
                src={member.photo_url}
                alt=""
                className="h-20 w-20 shrink-0 rounded-full object-cover ring-2 ring-white/30"
              />
            ) : (
              <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-white/10 text-xl font-semibold ring-2 ring-white/30">
                {(member.full_name || "?").split(" ").map((s) => s[0]).slice(0, 2).join("").toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-nav-foreground/60">Member ledger profile</p>
              <h1 className="truncate text-2xl font-bold tracking-tight text-nav-foreground">{member.full_name}</h1>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-nav-foreground/70">
                <span className="font-mono">Staff ID {member.staff_id}</span>
                <span className="h-1 w-1 rounded-full bg-nav-foreground/40" />
                <span>Joined {formatDate(member.date_joined)}</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
              member.status === "Active"
                ? "bg-green-100 text-green-800"
                : member.status === "Migrated"
                  ? "bg-blue-100 text-blue-800"
                  : "bg-red-100 text-red-700"
            }`}>{member.status}</span>
            {!isAuditor && member.status !== "Migrated" && (
              <Button
                variant="outline"
                size="sm"
                className="border-white/30 bg-white/10 text-white hover:bg-white/20 hover:text-white"
                onClick={toggleStatus}
              >
                {member.status === "Active" ? "Suspend Member" : "Activate Member"}
              </Button>
            )}
            {!isAuditor && (member.status === "Active" || member.status === "Suspended") && (
              <Button
                variant="outline"
                size="sm"
                className="border-white/30 bg-white/10 text-white hover:bg-white/20 hover:text-white"
                onClick={() => setExitOpen(true)}
              >
                <LogOut className="mr-1.5 h-3.5 w-3.5" /> Clear Membership
              </Button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 p-5 sm:grid-cols-4">
          <Summary label="Date Joined" value={formatDate(member.date_joined)} icon={CalendarDays} />
          <Summary label="Telephone" value={member.phone ?? "—"} />
          <Summary label="Email" value={member.email ?? "—"} />
          <Summary label="Monthly Savings" value={`NGN ${formatAmount(member.monthly_savings)}`} />
        </div>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Section title="Personal Information">
          <Row label="Full Name" value={member.full_name} />
          <Row label="Gender" value={member.gender ?? "—"} />
          <Row label="Date Joined" value={formatDate(member.date_joined)} />
          <Row label="Location" value={member.location ?? "—"} />
        </Section>

        <Section title="Contact Details">
          <Row label="Telephone" value={member.phone ?? "—"} />
          <Row label="Correspondence Email" value={member.email ?? "—"} />
        </Section>

        <Section title="Bank Details">
          <Row label="Bank Name" value={member.bank_name ?? "—"} />
          <Row label="Account Number" value={member.bank_account_no ?? "—"} />
          <Row label="Account Name" value={member.bank_account_name ?? "—"} />
        </Section>

        <Section title="Next of Kin">
          <Row label="Name" value={member.next_of_kin_name ?? "—"} />
          <Row label="Relationship" value={member.next_of_kin_relationship ?? "—"} />
          <Row label="Phone" value={member.next_of_kin_phone ?? "—"} />
        </Section>
      </div>

      <Section title="Savings & Deduction Instructions">
        <div className="overflow-hidden rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/60">
              <tr>
                <th className="p-2.5 text-left text-xs font-semibold text-muted-foreground">Tranche</th>
                <th className="p-2.5 text-left text-xs font-semibold text-muted-foreground">Enabled</th>
                <th className="p-2.5 text-right text-xs font-semibold text-muted-foreground">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              <tr><td className="p-2.5">First Tranche</td><td className="p-2.5">{t1.enabled ? "Yes" : "No"}</td><td className="p-2.5 text-right font-mono">NGN {formatAmount(t1.amount)}</td></tr>
              <tr><td className="p-2.5">Second Tranche</td><td className="p-2.5">{t2.enabled ? "Yes" : "No"}</td><td className="p-2.5 text-right font-mono">NGN {formatAmount(t2.amount)}</td></tr>
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">Monthly savings of record: NGN {formatAmount(member.monthly_savings)}.</p>
      </Section>

      <MembershipExitSheet
        member={member}
        open={exitOpen}
        onOpenChange={setExitOpen}
        onSubmitted={() => setExitOpen(false)}
      />
    </div>
  );
}

function Summary({ label, value, icon: Icon }: { label: string; value: string; icon?: any }) {
  return (
    <div className="min-w-0">
      <p className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
        {Icon && <Icon className="h-3 w-3" />} {label}
      </p>
      <p className="mt-1 truncate text-sm font-semibold text-foreground">{value}</p>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="text-sm">{title}</CardTitle></CardHeader>
      <CardContent className="pt-0">{children}</CardContent>
    </Card>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b py-2.5 text-sm last:border-0">
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <span className="min-w-0 text-right font-medium text-foreground">{value}</span>
    </div>
  );
}
