import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Clock, Loader2, ShieldCheck, XCircle } from "lucide-react";
import { Link } from "react-router-dom";

import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Card, CardContent } from "@/shared/ui/card";
import { useAuth } from "@/shared/AuthContext";
import {
  listGuarantorRequestsForMember,
  respondToGuarantorRequest,
  type LoanRequestRow,
} from "@/shared/services/requests";
import { fetchAvailableLoanTypes, type LoanTypeOption } from "@/shared/services/loanTypes";
import { formatAmount } from "@/shared/utils/formatAmount";
import { toast } from "sonner";

/**
 * Guarantor approvals for this member.
 *
 * This used to be the fourth tab on the Loans page. It is a separate workflow:
 * another member has named this member as guarantor, and the application cannot
 * proceed until they respond. Keeping it here leaves the Loans page free for the
 * product tabs.
 */
export default function MemberGuarantorRequests() {
  const { member } = useAuth();
  const [requests, setRequests] = useState<LoanRequestRow[]>([]);
  const [types, setTypes] = useState<LoanTypeOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!member?.id) {
      setRequests([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const rows = await listGuarantorRequestsForMember(member.id);
      setRequests(rows.filter((row) => row.status === "Pending"));
    } catch (e) {
      toast.error("Could not load guarantor requests", {
        description: (e as Error).message,
      });
    } finally {
      setLoading(false);
    }
  }, [member?.id]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    fetchAvailableLoanTypes()
      .then(setTypes)
      .catch(() => setTypes([]));
  }, []);

  const labelFor = (code?: string | null) =>
    types.find((t) => t.code === code)?.label ?? (code ? code : "Loan");

  const respond = async (req: LoanRequestRow, response: "accepted" | "declined") => {
    setBusyId(req.id);
    try {
      await respondToGuarantorRequest(req, response);
      toast.success(response === "accepted" ? "Request accepted" : "Request declined");
      await load();
    } catch (e) {
      toast.error("Could not save your response", { description: (e as Error).message });
    } finally {
      setBusyId(null);
    }
  };

  if (!member) return null;

  const pending = requests.filter(
    (r) => r.payload?.guarantor?.acceptanceStatus === "pending",
  );

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-2xl app-stagger">
      <Link to="/members/dashboard" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
        ← Back to Home
      </Link>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-foreground">Guarantor Requests</h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Members who named you as guarantor. A loan application cannot be
            considered until you accept or decline.
          </p>
        </div>
        {pending.length > 0 && (
          <Badge className="shrink-0">{pending.length} pending</Badge>
        )}
      </div>

      {loading && (
        <div className="py-10 text-center text-muted-foreground">
          <Loader2 className="mx-auto h-5 w-5 animate-spin" />
        </div>
      )}

      {!loading && requests.length === 0 && (
        <Card>
          <CardContent className="py-10 text-center">
            <ShieldCheck className="mx-auto mb-3 h-10 w-10 text-muted-foreground/30" />
            <p className="text-sm text-muted-foreground">
              No one has named you as a guarantor.
            </p>
            <Button asChild variant="outline" size="sm" className="mt-4">
              <Link to="/members/loans">Back to Loans</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {!loading &&
        requests.map((req) => {
          const p = req.payload;
          const acceptance = p?.guarantor?.acceptanceStatus ?? "pending";
          const isPending = acceptance === "pending";
          const busy = busyId === req.id;
          return (
            <Card key={req.id} className={isPending ? "border-primary/30" : undefined}>
              <CardContent className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold">{p.fullName}</p>
                    <p className="text-xs text-muted-foreground">
                      {labelFor(p.category)} · ₦{formatAmount(p.amount)} ·{" "}
                      {p.durationMonths} months
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      Requested {req.createdAt.split("T")[0]}
                    </p>
                  </div>
                  <Badge
                    variant={
                      acceptance === "accepted" || acceptance === "auto-approved"
                        ? "default"
                        : acceptance === "declined"
                          ? "destructive"
                          : "secondary"
                    }
                    className="shrink-0 capitalize"
                  >
                    {acceptance === "auto-approved" ? "Auto-approved by admin" : acceptance}
                  </Badge>
                </div>

                {p.description && (
                  <p className="text-xs text-muted-foreground">{p.description}</p>
                )}

                {isPending ? (
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      className="flex-1 border-destructive/30 text-destructive hover:bg-destructive/10"
                      disabled={busy}
                      onClick={() => respond(req, "declined")}
                    >
                      <XCircle className="mr-1.5 h-4 w-4" /> Decline
                    </Button>
                    <Button
                      className="flex-1"
                      disabled={busy}
                      onClick={() => respond(req, "accepted")}
                    >
                      <CheckCircle2 className="mr-1.5 h-4 w-4" /> Accept
                    </Button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Clock className="h-3.5 w-3.5" />
                    {acceptance === "auto-approved"
                      ? "Auto-approved by an administrator after verbal confirmation. No action is required from you."
                      : `You ${acceptance} this request.`}
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
    </div>
  );
}
