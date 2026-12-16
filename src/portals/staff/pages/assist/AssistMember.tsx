import { useEffect, useMemo, useRef, useState } from "react";
import {
  HandHelping, Search, User, Wallet, Banknote,
  ArrowDownUp, FileText, Loader2, Camera, Upload, AlertTriangle, KeyRound,
  Landmark, ShoppingCart,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { Input } from "@/shared/ui/input";
import DatePicker from "@/shared/ui/date-picker";
import { Label } from "@/shared/ui/label";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import { Textarea } from "@/shared/ui/textarea";
import { Checkbox } from "@/shared/ui/checkbox";
import {
  Tooltip, TooltipContent, TooltipProvider, TooltipTrigger,
} from "@/shared/ui/tooltip";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/shared/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/shared/ui/dialog";
import {
  Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle,
} from "@/shared/ui/sheet";
import {
  Pagination, PaginationContent, PaginationItem, PaginationNext, PaginationPrevious,
} from "@/shared/ui/pagination";
import { Switch } from "@/shared/ui/switch";
import PhotoCropDialog from "@/shared/components/PhotoCropDialog";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/shared/ui/table";
import { toast } from "sonner";
import {
  listMembers, getDeductionInstructions, getMember, updateMember,
  type MemberRow, type DeductionInstruction, type NewMemberInput,
} from "@/shared/services/members";
import { listBanks, type Bank } from "@/shared/services/banks";
import { getAppSettings, DEFAULT_SALARY_TRANCHES, salaryTranchesFromSettings, type AppSettings } from "@/shared/services/appSettings";
import { useAuth } from "@/shared/AuthContext";
import { useActivity } from "@/portals/staff/context/ActivityContext";
import {
  submitDirectDepositRequest,
  submitWithdrawalRequest,
  submitSavingsRecoveryRequest,
  ensurePasswordResetRequest,
  resetPasswordForRequest,
} from "@/shared/services/requests";
import {
  getMemberAccountBalances, type MemberBalances,
} from "@/shared/services/memberAccounts";
import { uploadMemberPhoto } from "@/shared/services/memberProfile";
import { accountNameMatchesProfile } from "@/shared/utils/validateAccountName";
import { formatAmount } from "@/shared/utils/formatAmount";
import { supabase } from "@/shared/integrations/supabase/client";
import AssistLoanDialog from "@/portals/staff/components/AssistLoanDialog";
import AssistCreditPurchaseDialog from "@/portals/staff/components/AssistCreditPurchaseDialog";

const PAGE_SIZE = 10;

type ActionKey = "balances" | "profile" | "deposit" | "withdrawal" | "mandate" | "password" | "loan" | "credit" | null;

export default function AssistMember() {
  const { user } = useAuth();
  const { triggerRefresh } = useActivity();
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [banks, setBanks] = useState<Bank[]>([]);
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [openAction, setOpenAction] = useState<ActionKey>(null);
  const [deductions, setDeductions] = useState<DeductionInstruction[]>([]);
  const [page, setPage] = useState(1);

  useEffect(() => {
    (async () => {
      try {
        const [m, b] = await Promise.all([listMembers(), listBanks(true)]);
        setMembers(m);
        setBanks(b);
      } catch (e) {
        toast.error("Failed to load", { description: (e as Error).message });
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        m.staff_id.toLowerCase().includes(q) ||
        m.full_name.toLowerCase().includes(q) ||
        (m.phone || "").toLowerCase().includes(q) ||
        (m.location || "").toLowerCase().includes(q),
    );
  }, [members, query]);

  useEffect(() => { setPage(1); }, [query]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const selected = useMemo(
    () => members.find((m) => m.id === selectedId) ?? null,
    [members, selectedId],
  );

  useEffect(() => {
    if (!selected) { setDeductions([]); return; }
    getDeductionInstructions(selected.id).then(setDeductions).catch(() => setDeductions([]));
  }, [selected?.id]);

  async function refreshSelectedMember() {
    if (!selectedId) return;
    try {
      const fresh = await getMember(selectedId);
      if (fresh) setMembers((prev) => prev.map((m) => (m.id === fresh.id ? fresh : m)));
    } catch { /* noop */ }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Assist Member</h1>
          <p className="text-sm text-muted-foreground">
            Act on behalf of members who don't have access to the portal — check balances,
            submit requests, and update records.
          </p>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Find Member</CardTitle>
          <CardDescription>Search by staff ID, name or phone, then choose an action.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Type to search…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="pl-9"
            />
          </div>

          <div className="border rounded-lg overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Member</TableHead>
                  <TableHead>Staff ID</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>Location</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-sm text-muted-foreground py-8">
                      <Loader2 className="inline animate-spin mr-2 h-4 w-4" />Loading…
                    </TableCell>
                  </TableRow>
                ) : filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-sm text-muted-foreground py-8">
                      No members found.
                    </TableCell>
                  </TableRow>
                ) : (
                  paged.map((m) => (
                    <TableRow key={m.id}>
                      <TableCell>
                        <div className="flex items-center gap-2 min-w-0">
                          <MemberAvatar member={m} />
                          <span className="text-sm font-medium truncate">{m.full_name}</span>
                        </div>
                      </TableCell>
                      <TableCell className="font-mono text-xs">{m.staff_id}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{m.phone || "—"}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{m.location || "—"}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-[10px]">{m.status}</Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <TooltipProvider delayDuration={150}>
                          <div className="inline-flex items-center gap-1">
                            <RowAction icon={FileText} label="View Ledger & Balances"
                              onClick={() => { setSelectedId(m.id); setOpenAction("balances"); }} />
                            <RowAction icon={User} label="Edit Profile & Records"
                              onClick={() => { setSelectedId(m.id); setOpenAction("profile"); }} />
                            <RowAction icon={Wallet} label="Log Direct Deposit"
                              onClick={() => { setSelectedId(m.id); setOpenAction("deposit"); }} />
                            <RowAction icon={Banknote} label="Request Withdrawal"
                              onClick={() => { setSelectedId(m.id); setOpenAction("withdrawal"); }} />
                            <RowAction icon={ArrowDownUp} label="Change Savings Mandate"
                              onClick={() => { setSelectedId(m.id); setOpenAction("mandate"); }} />
                            <RowAction icon={KeyRound} label="Reset Password"
                              onClick={() => { setSelectedId(m.id); setOpenAction("password"); }} />
                            <RowAction icon={Landmark} label="Apply for Loan"
                              onClick={() => { setSelectedId(m.id); setOpenAction("loan"); }} />
                            <RowAction icon={ShoppingCart} label="Credit Purchase"
                              onClick={() => { setSelectedId(m.id); setOpenAction("credit"); }} />
                          </div>
                        </TooltipProvider>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          <div className="flex flex-col items-center justify-between gap-2 sm:flex-row">
            <p className="text-xs text-muted-foreground">
              Showing {filtered.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filtered.length)} of {filtered.length} members
            </p>
            <Pagination className="mx-0 w-auto">
              <PaginationContent>
                <PaginationItem>
                  <PaginationPrevious
                    onClick={() => setPage((v) => Math.max(1, v - 1))}
                    className={safePage === 1 ? "pointer-events-none opacity-50" : "cursor-pointer"}
                  />
                </PaginationItem>
                <PaginationItem><span className="px-3 text-xs text-muted-foreground">{safePage} / {totalPages}</span></PaginationItem>
                <PaginationItem>
                  <PaginationNext
                    onClick={() => setPage((v) => Math.min(totalPages, v + 1))}
                    className={safePage === totalPages ? "pointer-events-none opacity-50" : "cursor-pointer"}
                  />
                </PaginationItem>
              </PaginationContent>
            </Pagination>
          </div>
          <p className="text-xs text-muted-foreground">
            Actions here are recorded against the selected member and go through the normal approval workflow.
          </p>
        </CardContent>
      </Card>

      {selected && openAction === "balances" && (
        <BalancesDialog member={selected} onClose={() => setOpenAction(null)} />
      )}
      {selected && openAction === "profile" && (
        <EditProfileDialog
          member={selected}
          banks={banks}
          userId={user?.id ?? null}
          onSaved={() => { refreshSelectedMember(); triggerRefresh(); }}
          onClose={() => setOpenAction(null)}
        />
      )}
      {selected && openAction === "deposit" && (
        <DepositDialog
          member={selected}
          banks={banks}
          submittedBy={user?.id ?? null}
          onSubmitted={() => triggerRefresh()}
          onClose={() => setOpenAction(null)}
        />
      )}
      {selected && openAction === "withdrawal" && (
        <WithdrawalDialog
          member={selected}
          submittedBy={user?.id ?? null}
          onSubmitted={() => triggerRefresh()}
          onClose={() => setOpenAction(null)}
        />
      )}
      {selected && openAction === "mandate" && (
        <MandateDialog
          member={selected}
          currentDeductions={deductions}
          submittedBy={user?.id ?? null}
          onSubmitted={() => triggerRefresh()}
          onClose={() => setOpenAction(null)}
        />
      )}
      {selected && openAction === "password" && (
        <ResetPasswordDialog member={selected} onClose={() => setOpenAction(null)} />
      )}
      {selected && openAction === "loan" && (
        <AssistLoanDialog
          member={selected}
          submittedBy={user?.id ?? null}
          onSubmitted={() => triggerRefresh()}
          onClose={() => setOpenAction(null)}
        />
      )}
      {selected && openAction === "credit" && (
        <AssistCreditPurchaseDialog
          member={selected}
          submittedBy={user?.id ?? null}
          onSubmitted={() => triggerRefresh()}
          onClose={() => setOpenAction(null)}
        />
      )}
    </div>
  );
}

function nameInitials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

function MemberAvatar({ member, className = "h-8 w-8" }: { member: MemberRow; className?: string }) {
  const initials = nameInitials(member.full_name);
  return (
    <div className={`${className} rounded-full overflow-hidden bg-primary/10 text-primary flex items-center justify-center shrink-0 text-xs font-semibold`}>
      {member.photo_url ? (
        <img src={member.photo_url} alt="" className="w-full h-full object-cover" />
      ) : (
        <span>{initials || "?"}</span>
      )}
    </div>
  );
}

function ResetPasswordDialog({ member, onClose }: { member: MemberRow; onClose: () => void }) {
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pw.length < 8) return toast.error("Password must be at least 8 characters");
    if (pw !== pw2) return toast.error("Passwords do not match");
    setBusy(true);
    try {
      const request = await ensurePasswordResetRequest(member.id, {
        staffId: member.staff_id,
        fullName: member.full_name,
        phone: member.phone ?? "",
        requestedAt: new Date().toISOString(),
        source: "admin-assist",
      });
      await resetPasswordForRequest(request, pw);
      toast.success("Password reset", { description: `Share the new password with ${member.full_name}.` });
      onClose();
    } catch (e) {
      toast.error("Reset failed", { description: (e as Error).message });
    } finally { setBusy(false); }
  }

  return (
    <Sheet open onOpenChange={(v) => !v && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md" onInteractOutside={(event) => event.preventDefault()} onEscapeKeyDown={(event) => event.preventDefault()}>
        <SheetHeader>
          <SheetTitle>Reset Password</SheetTitle>
          <SheetDescription>
            {member.full_name} · <span className="font-mono">{member.staff_id}</span>
            <br />Set a new password (min. 8 characters). Communicate it to the member securely.
          </SheetDescription>
        </SheetHeader>
        <form onSubmit={submit} className="space-y-3">
          <div className="space-y-1.5">
            <Label>New Password</Label>
            <Input type="text" value={pw} onChange={(e) => setPw(e.target.value)} maxLength={128} />
          </div>
          <div className="space-y-1.5">
            <Label>Confirm Password</Label>
            <Input type="text" value={pw2} onChange={(e) => setPw2(e.target.value)} maxLength={128} />
          </div>
          <SheetFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? "Resetting…" : "Reset Password"}</Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}

/* ─────────── Row action button ─────────── */

function RowAction({
  icon: Icon, label, onClick,
}: { icon: any; label: string; onClick: () => void }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          aria-label={label}
          onClick={onClick}
        >
          <Icon className="h-4 w-4" />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={6}>
        <p className="text-xs">{label}</p>
      </TooltipContent>
    </Tooltip>
  );
}

/* ─────────── Ledger & Balances ─────────── */

function BalancesDialog({ member, onClose }: { member: MemberRow; onClose: () => void }) {
  const [data, setData] = useState<MemberBalances | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        setData(await getMemberAccountBalances(member.id));
      } catch (e) {
        toast.error("Failed to load balances", { description: (e as Error).message });
      } finally { setLoading(false); }
    })();
  }, [member.id]);

  const grouped = useMemo(() => {
    const map = new Map<string, typeof data extends null ? never : MemberBalances["accounts"]>();
    (data?.accounts ?? []).forEach((a) => {
      const key = a.categoryName || "Uncategorised";
      const arr = map.get(key) ?? [];
      arr.push(a);
      map.set(key, arr);
    });
    return Array.from(map.entries());
  }, [data]);

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Ledger & Balances</DialogTitle>
          <DialogDescription>
            {member.full_name} · <span className="font-mono">{member.staff_id}</span>
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="py-10 text-center text-sm text-muted-foreground">
            <Loader2 className="inline animate-spin mr-2 h-4 w-4" />Loading balances…
          </div>
        ) : !data || data.accounts.length === 0 ? (
          <div className="py-10 text-center text-sm text-muted-foreground">
            No ledger accounts provisioned for this member yet.
          </div>
        ) : (
          <div className="space-y-4 max-h-[60vh] overflow-y-auto">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <SummaryTile label="Monthly Savings" value={data.totals.monthlySavings} />
              <SummaryTile label="Target Savings" value={data.totals.targetSavings} />
              <SummaryTile label="Outstanding Loans" value={data.totals.outstandingLoans} tone="warn" />
              <SummaryTile label="Credit Sales" value={data.totals.creditSales} tone="warn" />
            </div>

            {grouped.map(([cat, rows]) => (
              <div key={cat} className="border rounded-lg overflow-hidden">
                <div className="px-3 py-2 bg-muted/50 text-xs font-semibold uppercase tracking-wide">
                  {cat}
                </div>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-24">Code</TableHead>
                      <TableHead>Account</TableHead>
                      <TableHead className="text-right">Debit</TableHead>
                      <TableHead className="text-right">Credit</TableHead>
                      <TableHead className="text-right">Balance</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell className="font-mono text-xs">{r.code}</TableCell>
                        <TableCell className="text-sm">{r.name}</TableCell>
                        <TableCell className="text-right font-mono text-xs">{formatAmount(r.debit)}</TableCell>
                        <TableCell className="text-right font-mono text-xs">{formatAmount(r.credit)}</TableCell>
                        <TableCell className="text-right font-mono text-sm font-semibold">
                          {formatAmount(r.balance)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ))}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SummaryTile({ label, value, tone }: { label: string; value: number; tone?: "warn" }) {
  return (
    <div className={`rounded-md border p-2 ${tone === "warn" && value > 0 ? "bg-amber-50 border-amber-200" : "bg-muted/40"}`}>
      <div className="text-[10px] uppercase text-muted-foreground">{label}</div>
      <div className="text-sm font-semibold font-mono">₦{formatAmount(value)}</div>
    </div>
  );
}

/* ─────────── Edit Profile ─────────── */

function EditProfileDialog({
  member, banks, userId, onSaved, onClose,
}: { member: MemberRow; banks: Bank[]; userId: string | null; onSaved: () => void; onClose: () => void }) {
  const profileFullName = `${member.surname ?? ""} ${member.other_names ?? ""}`.trim();
  const [form, setForm] = useState({
    surname: member.surname ?? "",
    other_names: member.other_names ?? "",
    gender: (member.gender ?? "") as string,
    phone: member.phone ?? "",
    email: member.email ?? "",
    location: member.location ?? "",
    bank_name: member.bank_name ?? "",
    bank_account_no: member.bank_account_no ?? "",
    bank_account_name: member.bank_account_name ?? profileFullName,
    next_of_kin_name: member.next_of_kin_name ?? "",
    next_of_kin_relationship: member.next_of_kin_relationship ?? "",
    next_of_kin_phone: member.next_of_kin_phone ?? "",
  });
  const [photoUrl, setPhotoUrl] = useState(member.photo_url ?? "");
  const [uploading, setUploading] = useState(false);
  const [cropOpen, setCropOpen] = useState(false);
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [cropFileName, setCropFileName] = useState("profile-photo.jpg");
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);

  function set<K extends keyof typeof form>(k: K, v: string) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  function handleFile(f: File | null | undefined) {
    if (!f) return;
    setCropFileName(f.name || "profile-photo.jpg");
    const reader = new FileReader();
    reader.onloadend = () => {
      setCropSrc(reader.result as string);
      setCropOpen(true);
    };
    reader.readAsDataURL(f);
  }

  async function handleCroppedPhoto(file: File, previewUrl: string) {
    setCropOpen(false);
    setPhotoUrl(previewUrl);
    if (!userId) return toast.error("Not signed in");
    setUploading(true);
    try {
      const url = await uploadMemberPhoto(member.id, userId, file);
      await updateMember(member.id, { photo_url: url });
      setPhotoUrl(url);
      onSaved();
      toast.success("Profile photo updated");
    } catch (e) {
      setPhotoUrl(member.photo_url ?? "");
      toast.error("Photo update failed", { description: (e as Error).message });
    } finally { setUploading(false); }
  }

  async function submit() {
    if (!form.surname.trim() || !form.other_names.trim()) {
      return toast.error("Surname and other names are required");
    }
    if (form.bank_name || form.bank_account_no || form.bank_account_name) {
      const fullName = `${form.surname} ${form.other_names}`.trim();
      const check = accountNameMatchesProfile(form.bank_account_name, fullName);
      if (!check.ok) {
        return toast.error("Account name must match the member's profile", {
          description: check.missing.length
            ? `Missing from account name: ${check.missing.join(", ")}`
            : "Enter the member's registered name.",
        });
      }
    }
    setSaving(true);
    try {
      const patch: Partial<NewMemberInput> = {
        surname: form.surname.trim(),
        other_names: form.other_names.trim(),
        gender: (form.gender || null) as any,
        phone: form.phone || null,
        email: form.email || null,
        location: form.location || null,
        bank_name: form.bank_name || null,
        bank_account_no: form.bank_account_no || null,
        bank_account_name: form.bank_account_name || null,
        next_of_kin_name: form.next_of_kin_name || null,
        next_of_kin_relationship: form.next_of_kin_relationship || null,
        next_of_kin_phone: form.next_of_kin_phone || null,
        photo_url: photoUrl || null,
      };
      await updateMember(member.id, patch);
      toast.success("Profile updated");
      onSaved();
      onClose();
    } catch (e) {
      toast.error("Update failed", { description: (e as Error).message });
    } finally { setSaving(false); }
  }

  return (
    <Sheet open onOpenChange={(v) => !v && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-2xl" onInteractOutside={(event) => event.preventDefault()} onEscapeKeyDown={(event) => event.preventDefault()}>
        <SheetHeader>
          <SheetTitle>Edit Profile & Records</SheetTitle>
          <SheetDescription>Update {member.full_name}'s records on their behalf.</SheetDescription>
        </SheetHeader>

        <div className="space-y-4">
          {/* Photo */}
          <div className="flex items-center gap-4">
            <div className="w-20 h-20 rounded-full overflow-hidden bg-muted flex items-center justify-center shrink-0 ring-2 ring-border">
              {photoUrl ? (
                <img src={photoUrl} alt="" className="w-full h-full object-cover" />
              ) : (
                <span className="text-lg font-semibold text-primary">{nameInitials(profileFullName)}</span>
              )}
            </div>
            <div className="flex flex-col gap-2">
              <div className="flex gap-2">
                <Button type="button" size="sm" variant="outline" onClick={() => fileRef.current?.click()} disabled={uploading}>
                  <Upload className="h-3.5 w-3.5 mr-1.5" />Upload
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={() => cameraRef.current?.click()} disabled={uploading}>
                  <Camera className="h-3.5 w-3.5 mr-1.5" />Camera
                </Button>
              </div>
              <p className="text-[11px] text-muted-foreground">
                {uploading ? "Uploading…" : "Passport photograph. JPG/PNG up to a few MB."}
              </p>
              <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => handleFile(e.target.files?.[0])} />
              <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => handleFile(e.target.files?.[0])} />
            </div>
          </div>

          <SectionHeader>Personal</SectionHeader>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Surname"><Input value={form.surname} onChange={(e) => set("surname", e.target.value)} /></Field>
            <Field label="Other names"><Input value={form.other_names} onChange={(e) => set("other_names", e.target.value)} /></Field>
            <Field label="Gender">
              <Select value={form.gender} onValueChange={(v) => set("gender", v)}>
                <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Male">Male</SelectItem>
                  <SelectItem value="Female">Female</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Location"><Input value={form.location} onChange={(e) => set("location", e.target.value)} /></Field>
          </div>

          <SectionHeader>Contact</SectionHeader>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Phone"><Input value={form.phone} onChange={(e) => set("phone", e.target.value.replace(/\D/g, "").slice(0, 11))} /></Field>
            <Field label="Correspondence email"><Input type="email" value={form.email} onChange={(e) => set("email", e.target.value)} /></Field>
          </div>

          <SectionHeader>Bank details</SectionHeader>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="Bank">
              <Select value={form.bank_name} onValueChange={(v) => set("bank_name", v)}>
                <SelectTrigger><SelectValue placeholder="Select bank" /></SelectTrigger>
                <SelectContent>
                  {banks.map((b) => <SelectItem key={b.id} value={b.name}>{b.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Account number"><Input value={form.bank_account_no} onChange={(e) => set("bank_account_no", e.target.value.replace(/\D/g, ""))} /></Field>
            <Field label="Account name"><Input value={form.bank_account_name} onChange={(e) => set("bank_account_name", e.target.value)} /></Field>
          </div>

          <SectionHeader>Next of kin</SectionHeader>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="Name"><Input value={form.next_of_kin_name} onChange={(e) => set("next_of_kin_name", e.target.value)} /></Field>
            <Field label="Relationship">
              <Select value={form.next_of_kin_relationship} onValueChange={(v) => set("next_of_kin_relationship", v)}>
                <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent>
                  {["Spouse","Parent","Sibling","Child","Uncle","Aunt","Cousin","Friend","Other"].map((r) =>
                    <SelectItem key={r} value={r}>{r}</SelectItem>
                  )}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Phone"><Input value={form.next_of_kin_phone} onChange={(e) => set("next_of_kin_phone", e.target.value.replace(/\D/g, "").slice(0, 11))} /></Field>
          </div>
        </div>

        <SheetFooter className="mt-6 gap-2 pt-4">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={submit} disabled={saving || uploading}>
            {saving ? "Saving…" : "Save changes"}
          </Button>
        </SheetFooter>
        <PhotoCropDialog
          open={cropOpen}
          onOpenChange={setCropOpen}
          imageSrc={cropSrc}
          fileName={cropFileName}
          onCropped={(file, previewUrl) => void handleCroppedPhoto(file, previewUrl)}
        />
      </SheetContent>
    </Sheet>
  );
}

function SectionHeader({ children }: { children: React.ReactNode }) {
  return <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground pt-3">{children}</div>;
}
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <Label className="text-xs">{label}</Label>
      {children}
    </div>
  );
}

/* ─────────── Direct Deposit ─────────── */

function DepositDialog({
  member, banks, submittedBy, onSubmitted, onClose,
}: { member: MemberRow; banks: Bank[]; submittedBy: string | null; onSubmitted: () => void; onClose: () => void }) {
  const [amount, setAmount] = useState("");
  const [depositDate, setDepositDate] = useState(new Date().toISOString().slice(0, 10));
  const [bankName, setBankName] = useState("");
  const [reference, setReference] = useState("");
  const [purpose, setPurpose] = useState("Monthly Savings");
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => { getAppSettings().then(setSettings).catch(() => {}); }, []);

  const PURPOSES = ["Monthly Savings", "Target Savings", "Loan Repayment", "Registration Fee", "Other"];
  const todayStr = new Date().toISOString().slice(0, 10);
  const hasPhoto = !!member.photo_url;

  async function submit() {
    const amt = Number(amount) || 0;
    if (!hasPhoto) return toast.error("Member has no profile photo", { description: "Upload one from Edit Profile & Records first." });
    if (amt <= 0) return toast.error("Enter a valid amount");
    if (!depositDate || depositDate > todayStr) return toast.error("Select a valid deposit date");
    if (!bankName) return toast.error("Select the paying bank");
    if (!reference.trim()) return toast.error("Enter the bank reference / teller no.");
    setSaving(true);
    try {
      await submitDirectDepositRequest(member.id, submittedBy, {
        staffId: member.staff_id, fullName: member.full_name, phone: member.phone ?? "", location: member.location ?? "",
        depositDate, amount: amt, purpose, depositTo: "monthly-savings", bankReference: reference.trim(), bankName,
      });
      toast.success("Direct deposit submitted", { description: "The request is now in Direct Deposit approvals." });
      onSubmitted(); onClose();
    } catch (e) { toast.error("Submission failed", { description: (e as Error).message }); }
    finally { setSaving(false); }
  }

  return (
    <Sheet open onOpenChange={(v) => !v && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md" onInteractOutside={(event) => event.preventDefault()} onEscapeKeyDown={(event) => event.preventDefault()}>
        <SheetHeader>
          <SheetTitle>Log Direct Deposit</SheetTitle>
          <SheetDescription>Recording a bank payment on behalf of {member.full_name}.</SheetDescription>
        </SheetHeader>
        <div className="space-y-4">
          {!hasPhoto && <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">This member has no profile photo. Upload one from Edit Profile & Records before submitting a deposit notification.</div>}
          {settings?.receiving_bank && (
            <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-xs">
              <p className="font-semibold text-foreground">Pay into the cooperative account</p>
              <p className="mt-1 text-muted-foreground">{settings.receiving_bank} — {settings.receiving_account_number}</p>
              <p className="text-muted-foreground">{settings.receiving_account_name}</p>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1"><Label className="text-xs">Amount (₦) *</Label><Input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))} /></div>
            <div className="space-y-1"><Label className="text-xs">Deposit Date *</Label><DatePicker value={depositDate} max={todayStr} onChange={setDepositDate} placeholder="Select deposit date" /></div>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Payer's Bank *</Label>
            <Select value={bankName} onValueChange={setBankName}>
              <SelectTrigger><SelectValue placeholder="Select bank" /></SelectTrigger>
              <SelectContent>{banks.map((b) => <SelectItem key={b.id} value={b.name}>{b.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Bank Reference / Teller No. *</Label>
            <Input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="e.g. TRF-12345" />
            <p className="text-[11px] text-muted-foreground">Any reference the bank issued (transfer ref, teller number, transaction ID).</p>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Purpose *</Label>
            <Select value={purpose} onValueChange={setPurpose}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{PURPOSES.map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}</SelectContent>
            </Select>
            <p className="text-[11px] text-muted-foreground">Confirmed deposits are posted to monthly savings first; the purpose is recorded for verification.</p>
          </div>
        </div>
        <SheetFooter className="mt-5 gap-2 pt-4">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={submit} disabled={saving || !hasPhoto}>{saving ? "Submitting…" : "Submit Deposit"}</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

/* ─────────── Withdrawal ─────────── */

function WithdrawalDialog({
  member, submittedBy, onSubmitted, onClose,
}: { member: MemberRow; submittedBy: string | null; onSubmitted: () => void; onClose: () => void }) {
  const [amount, setAmount] = useState("");
  const [consent, setConsent] = useState(false);
  const [saving, setSaving] = useState(false);
  const [balances, setBalances] = useState<MemberBalances | null>(null);
  const [loadingBal, setLoadingBal] = useState(true);

  useEffect(() => {
    (async () => {
      try { setBalances(await getMemberAccountBalances(member.id)); }
      catch (e) { toast.error("Failed to check balances", { description: (e as Error).message }); }
      finally { setLoadingBal(false); }
    })();
  }, [member.id]);

  const amt = Number(amount) || 0;
  const available = balances?.totals.monthlySavings ?? 0;
  const adminCharge = amt > 0 ? Math.round((100 + amt * 0.001) * 100) / 100 : 0;
  const totalDebit = amt + adminCharge;
  const overLimit = totalDebit > available;
  const bankComplete = !!member.bank_name && !!member.bank_account_no && !!member.bank_account_name;
  const canSubmit = !loadingBal && amt > 0 && !overLimit && consent && bankComplete && !!member.photo_url;

  async function submit() {
    if (!member.photo_url) return toast.error("Member has no profile photo", { description: "Upload one from Edit Profile & Records first." });
    if (amt <= 0) return toast.error("Enter a valid amount");
    if (!bankComplete) return toast.error("Member has no complete bank details", { description: "Add them in Edit Profile & Records first." });
    if (overLimit) return toast.error("Amount plus charge exceeds monthly savings", { description: `Available: ₦${formatAmount(available)}` });
    if (!consent) return toast.error("Confirm the charge to continue");
    setSaving(true);
    try {
      await submitWithdrawalRequest(member.id, submittedBy, {
        staffId: member.staff_id, fullName: member.full_name, phone: member.phone ?? "", location: member.location ?? "",
        requestedAmount: amt, adminCharge,
        personalAccount: { bankName: member.bank_name, accountName: member.bank_account_name ?? member.full_name, accountNumber: member.bank_account_no },
      });
      toast.success("Withdrawal request submitted"); onSubmitted(); onClose();
    } catch (e) { toast.error("Submission failed", { description: (e as Error).message }); }
    finally { setSaving(false); }
  }

  return (
    <Sheet open onOpenChange={(v) => !v && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md" onInteractOutside={(event) => event.preventDefault()} onEscapeKeyDown={(event) => event.preventDefault()}>
        <SheetHeader>
          <SheetTitle>Request Withdrawal</SheetTitle>
          <SheetDescription>On behalf of {member.full_name}. Payable to their bank on file.</SheetDescription>
        </SheetHeader>
        <div className="space-y-4">
          {!member.photo_url && <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">This member has no profile photo. Upload one from Edit Profile & Records before submitting a withdrawal.</div>}
          <div className="rounded-md border bg-muted/40 p-3">
            <p className="text-xs text-muted-foreground">Available monthly savings</p>
            <p className="font-mono text-lg font-bold">₦{formatAmount(available)}</p>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Amount (₦)</Label>
            <Input inputMode="numeric" value={amount} onChange={(e) => { setAmount(e.target.value.replace(/[^0-9.]/g, "")); setConsent(false); }} />
            <p className={`text-[11px] ${overLimit ? "text-destructive font-medium" : "text-muted-foreground"}`}>
              {loadingBal ? "Checking available balance…" : `Admin charge: ₦${formatAmount(adminCharge)} · Total debit: ₦${formatAmount(totalDebit)}`}{overLimit && " — exceeds available savings"}
            </p>
          </div>
          <div className="text-[11px] text-muted-foreground p-2 rounded-md bg-muted/40">
            Payable to <strong>{member.bank_name ?? "—"}</strong>{member.bank_account_no ? ` · ${member.bank_account_no} — ${member.bank_account_name ?? ""}` : ""}
          </div>
          {amt > 0 && <div className="rounded-md border bg-muted/30 p-3 text-xs space-y-1">
            <div className="flex justify-between"><span className="text-muted-foreground">Withdrawal</span><span>₦{formatAmount(amt)}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Admin charge</span><span>₦{formatAmount(adminCharge)}</span></div>
            <div className="flex justify-between border-t pt-1 font-semibold"><span>Total to be debited</span><span>₦{formatAmount(totalDebit)}</span></div>
          </div>}
          <label className="flex items-start gap-2 rounded-md bg-muted/40 p-3 text-xs">
            <Checkbox checked={consent} onCheckedChange={(v) => setConsent(v === true)} className="mt-0.5" />
            <span>I agree that <strong>₦{formatAmount(totalDebit)}</strong> will be charged to this member's savings (₦{formatAmount(amt)} withdrawal + ₦{formatAmount(adminCharge)} admin charge).</span>
          </label>
        </div>
        <SheetFooter className="mt-5 gap-2 pt-4">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={submit} disabled={saving || !canSubmit}>{saving ? "Submitting…" : "Submit Withdrawal"}</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

/* ─────────── Mandate change ─────────── */

function MandateDialog({
  member, currentDeductions, submittedBy, onSubmitted, onClose,
}: {
  member: MemberRow; currentDeductions: DeductionInstruction[];
  submittedBy: string | null; onSubmitted: () => void; onClose: () => void;
}) {
  const cur1 = currentDeductions.find((d) => d.tranche === "Tranche1");
  const cur2 = currentDeductions.find((d) => d.tranche === "Tranche2");
  const [t1Enabled, setT1Enabled] = useState(!!cur1?.enabled);
  const [t2Enabled, setT2Enabled] = useState(!!cur2?.enabled);
  const [t1, setT1] = useState(cur1?.amount ? String(cur1.amount) : "");
  const [t2, setT2] = useState(cur2?.amount ? String(cur2.amount) : "");
  const [ts1, setTs1] = useState(member.target_savings_tranche1 ? String(member.target_savings_tranche1) : "");
  const [ts2, setTs2] = useState(member.target_savings_tranche2 ? String(member.target_savings_tranche2) : "");
  const [tsDate, setTsDate] = useState(member.target_savings_date ?? "");
  const [tranches, setTranches] = useState(DEFAULT_SALARY_TRANCHES);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getAppSettings().then((s: AppSettings) => { const list = salaryTranchesFromSettings(s); if (list.length) setTranches(list); }).catch(() => {});
  }, []);

  const newT1 = t1Enabled ? Number(t1) || 0 : 0;
  const newT2 = t2Enabled ? Number(t2) || 0 : 0;
  const targetTotal = (Number(ts1) || 0) + (Number(ts2) || 0);
  const totalDeduction = newT1 + newT2 + targetTotal;
  const mandateChanged = (cur1?.enabled ? Number(cur1.amount) || 0 : 0) !== newT1 || (cur2?.enabled ? Number(cur2.amount) || 0 : 0) !== newT2 || targetTotal > 0;
  const minDate = new Date(); minDate.setMonth(minDate.getMonth() + 3);
  const minDateStr = minDate.toISOString().split("T")[0];

  async function submit() {
    if (!mandateChanged) return toast.error("Change at least one mandate amount");
    if (targetTotal > 0 && !tsDate) return toast.error("Select a target savings withdrawal date");
    setSaving(true);
    try {
      await submitSavingsRecoveryRequest(member.id, submittedBy, {
        staffId: member.staff_id, fullName: member.full_name, phone: member.phone ?? "", targetTranche: "first",
        currentSettings: {
          monthlySavings: { tranche1: cur1?.enabled ? cur1.amount : 0, tranche2: cur2?.enabled ? cur2.amount : 0 },
          targetSavings: { enabled: false }, loanObligations: [], creditObligations: [],
        },
        proposedSettings: {
          monthlySavings: { tranche1: newT1, tranche2: newT2 },
          monthlyTranches: tranches.map((tranche, index) => ({ label: tranche.label, day: tranche.day, amount: [newT1, newT2][index] ?? 0 })),
          targetSavings: {
            enabled: targetTotal > 0,
            amount: targetTotal,
            tranche1: Number(ts1) || 0,
            tranche2: Number(ts2) || 0,
            targetDate: tsDate || undefined,
          },
          loanObligations: [], creditObligations: [],
        },
      });
      toast.success("Mandate change submitted for approval"); onSubmitted(); onClose();
    } catch (e) { toast.error("Submission failed", { description: (e as Error).message }); }
    finally { setSaving(false); }
  }

  return (
    <Sheet open onOpenChange={(v) => !v && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg" onInteractOutside={(event) => event.preventDefault()} onEscapeKeyDown={(event) => event.preventDefault()}>
        <SheetHeader>
          <SheetTitle>Change Savings Mandate</SheetTitle>
          <SheetDescription>On behalf of {member.full_name}. Submitted as a Savings Recovery request for approval.</SheetDescription>
        </SheetHeader>
        <div className="mt-4 space-y-4">
          <p className="rounded-lg border bg-primary/5 p-3 text-xs text-muted-foreground">Changes are submitted as a <strong className="text-foreground">Savings Recovery request</strong> for admin approval. They take effect only after approval.</p>
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide">Monthly Savings</p>
            {[{ label: tranches[0]?.label ?? "First tranche", hint: `Deduction on ${tranches[0]?.day ?? 5}`, enabled: t1Enabled, setE: setT1Enabled, amt: t1, setA: setT1 }, { label: tranches[1]?.label ?? "Second tranche", hint: `Deduction on ${tranches[1]?.day ?? 23}`, enabled: t2Enabled, setE: setT2Enabled, amt: t2, setA: setT2 }].map((t) => (
              <div key={t.label} className="rounded-lg border p-3">
                <div className="flex items-center justify-between">
                  <div><p className="text-sm font-medium">{t.label}</p><p className="text-[11px] text-muted-foreground">{t.hint}</p></div>
                  <Switch checked={t.enabled} onCheckedChange={t.setE} />
                </div>
                <div className="relative mt-2">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm">NGN</span>
                  <Input inputMode="numeric" placeholder="0" disabled={!t.enabled} value={t.amt} onChange={(e) => t.setA(e.target.value.replace(/[^0-9]/g, ""))} className="pl-12 text-right font-semibold" />
                </div>
              </div>
            ))}
          </div>
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide">Target Savings</p>
            <div className="grid grid-cols-2 gap-3">
              {[{ label: tranches[0]?.label ?? "First tranche", amt: ts1, setA: setTs1 }, { label: tranches[1]?.label ?? "Second tranche", amt: ts2, setA: setTs2 }].map((t) => (
                <div key={t.label} className="space-y-1">
                  <Label className="text-[11px] text-muted-foreground">{t.label}</Label>
                  <div className="relative"><span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">NGN</span><Input inputMode="numeric" placeholder="0" value={t.amt} onChange={(e) => t.setA(e.target.value.replace(/[^0-9]/g, ""))} className="pl-12 text-right font-semibold" /></div>
                </div>
              ))}
            </div>
            <div className="space-y-1"><Label className="text-[11px] text-muted-foreground">Target withdrawal date</Label><DatePicker value={tsDate} min={minDateStr} onChange={setTsDate} placeholder="Select withdrawal date" /></div>
          </div>
          <div className="flex items-center justify-between rounded-lg border bg-primary/5 p-3"><span className="text-xs text-muted-foreground">Total monthly deduction</span><span className="font-bold">NGN {formatAmount(totalDeduction)}</span></div>
        </div>
        <SheetFooter className="mt-5 gap-2 pt-4">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={submit} disabled={saving || !mandateChanged}>{saving ? "Submitting…" : "Submit for Approval"}</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
