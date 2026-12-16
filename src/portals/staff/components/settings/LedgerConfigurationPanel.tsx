import { useEffect, useMemo, useState } from "react";
import {
  BookText, Plus, Pencil, Trash2, Loader2, RefreshCw, Lock, Users, ShieldAlert,
} from "lucide-react";
import { useLedgerConfig } from "@/portals/staff/context/LedgerConfigContext";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Badge } from "@/shared/ui/badge";
import {
  Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle,
} from "@/shared/ui/sheet";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/shared/ui/select";
import { toast } from "sonner";
import { formatAmount } from "@/shared/utils/formatAmount";
import SettingCard from "./SettingCard";
import ConfirmActionDialog from "@/portals/staff/components/ConfirmActionDialog";
import {
  createLedgerType, renameLedgerGroup, renameLedgerType, deleteLedgerType,
  provisionAllMembersForLedgers, listCoaCategories,
  type LedgerGroupDef, type LedgerTypeDef, type CoaCategoryOption,
} from "@/shared/services/ledgerDefinitions";

export default function LedgerConfigurationPanel({ embedded = false }: { embedded?: boolean } = {}) {
  const { groups, loading, refresh } = useLedgerConfig();

  const [coaCategories, setCoaCategories] = useState<CoaCategoryOption[]>([]);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [newLedgerOpen, setNewLedgerOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  // group sheet state
  const [groupName, setGroupName] = useState("");
  const [newTypeName, setNewTypeName] = useState("");
  const [renaming, setRenaming] = useState<{ ledgerType: string; label: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<LedgerTypeDef | null>(null);

  // new ledger sheet state
  const [ledgerName, setLedgerName] = useState("");
  const [ledgerCoaCode, setLedgerCoaCode] = useState("");
  const [firstTypeName, setFirstTypeName] = useState("");

  useEffect(() => {
    listCoaCategories().then(setCoaCategories).catch(() => setCoaCategories([]));
  }, []);

  const memberGroups = useMemo(() => groups.filter((g) => g.scope !== "vendor"), [groups]);
  const otherGroups = useMemo(() => groups.filter((g) => g.scope === "vendor"), [groups]);
  const active = memberGroups.find((g) => g.slug === openGroup) ?? null;

  const totalMembersAffected = (g: LedgerGroupDef) =>
    g.types.reduce((n, t) => Math.max(n, t.accountCount), 0);

  async function reloadAndProvision(message: string) {
    await refresh();
    toast.success(message, { description: "Creating member accounts for the new ledger…" });
    try {
      const res = await provisionAllMembersForLedgers();
      await refresh();
      toast.success(`Provisioned ${res.totalCreated} member account(s)`, {
        description: res.errors.length ? `${res.errors.length} member(s) failed.` : undefined,
      });
    } catch (e) {
      toast.error("Auto-provisioning failed", { description: (e as Error).message });
    }
  }

  async function handleCreateLedger() {
    if (!ledgerName.trim() || !ledgerCoaCode || !firstTypeName.trim()) {
      toast.error("Ledger name, chart category and first type are required.");
      return;
    }
    setBusy(true);
    try {
      await createLedgerType({
        label: firstTypeName.trim(),
        categorySlug: ledgerName.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""),
        categoryLabel: ledgerName.trim(),
        categoryCode: ledgerCoaCode,
      });
      setNewLedgerOpen(false);
      setLedgerName(""); setLedgerCoaCode(""); setFirstTypeName("");
      await reloadAndProvision("Ledger created");
    } catch (e) {
      toast.error("Could not create ledger", { description: (e as Error).message });
    } finally { setBusy(false); }
  }

  async function handleAddType() {
    if (!active || !newTypeName.trim()) return;
    setBusy(true);
    try {
      await createLedgerType({
        label: newTypeName.trim(),
        categorySlug: active.slug,
        categoryLabel: active.label,
        categoryCode: active.categoryCode,
      });
      setNewTypeName("");
      await reloadAndProvision("Ledger type added");
    } catch (e) {
      toast.error("Could not add type", { description: (e as Error).message });
    } finally { setBusy(false); }
  }

  async function handleRenameGroup() {
    if (!active || !groupName.trim() || groupName.trim() === active.label) return;
    setBusy(true);
    try {
      await renameLedgerGroup(active.slug, groupName.trim());
      await refresh();
      toast.success("Ledger renamed");
    } catch (e) {
      toast.error("Rename failed", { description: (e as Error).message });
    } finally { setBusy(false); }
  }

  async function handleRenameType() {
    if (!renaming || !renaming.label.trim()) return;
    setBusy(true);
    try {
      await renameLedgerType(renaming.ledgerType, renaming.label.trim());
      setRenaming(null);
      await refresh();
      toast.success("Ledger type renamed");
    } catch (e) {
      toast.error("Rename failed", { description: (e as Error).message });
    } finally { setBusy(false); }
  }

  async function handleDeleteType() {
    if (!confirmDelete) return;
    setBusy(true);
    try {
      await deleteLedgerType(confirmDelete.ledgerType);
      setConfirmDelete(null);
      await refresh();
      toast.success("Ledger type removed");
    } catch (e) {
      toast.error("Cannot remove", { description: (e as Error).message });
    } finally { setBusy(false); }
  }

  const shellClass = embedded ? "space-y-4" : undefined;
  const Shell: any = embedded ? "div" : Card;
  const Head: any = embedded ? "div" : CardHeader;
  const Body: any = embedded ? "div" : CardContent;

  return (
    <Shell className={shellClass}>
      <Head className={embedded ? "hidden" : "flex flex-row items-start justify-between gap-2"}>
        <div>
          <CardTitle className="text-base">Member Ledgers</CardTitle>
          <CardDescription>
            Define the ledgers members hold — Savings, Loans, Credit Purchases and any others.
            Every member automatically receives an account for each ledger type.
          </CardDescription>
        </div>
        <Button variant="ghost" size="sm" onClick={() => refresh()} disabled={loading}>
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" /> : <RefreshCw className="h-3.5 w-3.5 mr-1" />}
          Refresh
        </Button>
      </Head>

      <Body className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {memberGroups.map((g) => (
            <SettingCard
              key={g.slug}
              icon={BookText}
              title={g.label}
              subtitle={`${g.types.length} type(s) · ${totalMembersAffected(g)} member account(s)`}
              onClick={() => { setOpenGroup(g.slug); setGroupName(g.label); setNewTypeName(""); }}
            >
              <div className="space-y-1.5 pt-2">
                {g.types.map((t) => (
                  <div key={t.ledgerType} className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate">{t.label}</span>
                    <span className="text-muted-foreground shrink-0 tabular-nums">
                      {formatAmount(t.balance)}
                    </span>
                  </div>
                ))}
                {g.types.length === 0 && (
                  <p className="text-xs text-muted-foreground">No types yet.</p>
                )}
              </div>
            </SettingCard>
          ))}

          <button
            type="button"
            onClick={() => setNewLedgerOpen(true)}
            className="rounded-lg border border-dashed p-4 text-left transition-colors hover:border-primary/50 hover:bg-accent/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex items-center gap-2 text-sm font-semibold text-primary">
              <Plus className="h-4 w-4" /> New Ledger
            </span>
            <p className="text-xs text-muted-foreground mt-1">
              Create a member ledger (e.g. Welfare Contributions) and its first type.
            </p>
          </button>
        </div>

        {otherGroups.length > 0 && (
          <div className="rounded-lg border bg-muted/30 p-3">
            <p className="text-xs font-medium flex items-center gap-1.5">
              <ShieldAlert className="h-3.5 w-3.5 text-muted-foreground" />
              Non-member ledgers (vendors &amp; suppliers)
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {otherGroups.flatMap((g) => g.types).map((t) => (
                <Badge key={t.ledgerType} variant="secondary" className="font-normal">
                  {t.label}
                </Badge>
              ))}
            </div>
            <p className="text-xs text-muted-foreground mt-2">
              These are not provisioned for members and are managed from the Chart of Accounts.
            </p>
          </div>
        )}
      </Body>

      {/* ── Ledger detail sheet ── */}
      <Sheet open={!!active} onOpenChange={(o) => { if (!o) { setOpenGroup(null); setRenaming(null); } }}>
        <SheetContent className="w-full sm:max-w-md overflow-y-auto">
          <SheetHeader>
            <SheetTitle>{active?.label}</SheetTitle>
            <SheetDescription>
              Rename the ledger, manage its types, and add new ones. Types with member accounts
              can only be renamed — codes and journal history stay intact.
            </SheetDescription>
          </SheetHeader>

          <div className="space-y-6 py-6">
            <div className="space-y-2">
              <Label>Ledger name</Label>
              <div className="flex gap-2">
                <Input value={groupName} onChange={(e) => setGroupName(e.target.value)} />
                <Button onClick={handleRenameGroup} disabled={busy || !groupName.trim() || groupName.trim() === active?.label}>
                  Save
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Ledger types</Label>
              <div className="space-y-2">
                {active?.types.map((t) => {
                  const locked = t.accountCount > 0;
                  return (
                    <div key={t.ledgerType} className="rounded-md border p-3 space-y-2">
                      {renaming?.ledgerType === t.ledgerType ? (
                        <div className="flex gap-2">
                          <Input
                            value={renaming.label}
                            onChange={(e) => setRenaming({ ...renaming, label: e.target.value })}
                          />
                          <Button size="sm" onClick={handleRenameType} disabled={busy}>Save</Button>
                          <Button size="sm" variant="ghost" onClick={() => setRenaming(null)}>Cancel</Button>
                        </div>
                      ) : (
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-medium truncate">{t.label}</p>
                            <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                              <Users className="h-3 w-3" /> {t.accountCount} account(s)
                              <span>·</span> {formatAmount(t.balance)}
                            </p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <Button
                              variant="ghost" size="icon" className="h-8 w-8"
                              onClick={() => setRenaming({ ledgerType: t.ledgerType, label: t.label })}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost" size="icon"
                              className={locked ? "h-8 w-8 text-muted-foreground" : "h-8 w-8 text-destructive hover:text-destructive"}
                              disabled={locked}
                              title={locked ? "Accounts are linked — rename only" : "Remove type"}
                              onClick={() => setConfirmDelete(t)}
                            >
                              {locked ? <Lock className="h-3.5 w-3.5" /> : <Trash2 className="h-3.5 w-3.5" />}
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2 border-t pt-4">
              <Label>Add a new type</Label>
              <div className="flex gap-2">
                <Input
                  placeholder="e.g. Emergency Loans"
                  value={newTypeName}
                  onChange={(e) => setNewTypeName(e.target.value)}
                />
                <Button onClick={handleAddType} disabled={busy || !newTypeName.trim()}>
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                A chart subcategory is created automatically and every member receives an account for it.
              </p>
            </div>
          </div>

          <SheetFooter>
            <Button variant="outline" onClick={() => setOpenGroup(null)}>Close</Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {/* ── New ledger sheet ── */}
      <Sheet open={newLedgerOpen} onOpenChange={setNewLedgerOpen}>
        <SheetContent className="w-full sm:max-w-md">
          <SheetHeader>
            <SheetTitle>New Member Ledger</SheetTitle>
            <SheetDescription>
              Choose where the ledger sits in the chart of accounts. Savings-type ledgers belong
              under Liabilities; loans and receivables under Assets.
            </SheetDescription>
          </SheetHeader>

          <div className="space-y-4 py-6">
            <div className="space-y-2">
              <Label>Ledger name</Label>
              <Input placeholder="e.g. Welfare Contributions" value={ledgerName} onChange={(e) => setLedgerName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Chart of accounts category</Label>
              <Select value={ledgerCoaCode} onValueChange={setLedgerCoaCode}>
                <SelectTrigger><SelectValue placeholder="Select category" /></SelectTrigger>
                <SelectContent>
                  {coaCategories.map((c) => (
                    <SelectItem key={c.id} value={String(c.code).slice(0, 1)}>
                      {c.code} — {c.name} ({c.kind})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>First ledger type</Label>
              <Input placeholder="e.g. Monthly Welfare" value={firstTypeName} onChange={(e) => setFirstTypeName(e.target.value)} />
            </div>
          </div>

          <SheetFooter>
            <Button variant="outline" onClick={() => setNewLedgerOpen(false)}>Cancel</Button>
            <Button onClick={handleCreateLedger} disabled={busy}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Create Ledger
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <ConfirmActionDialog
        open={!!confirmDelete}
        onOpenChange={(o) => { if (!o) setConfirmDelete(null); }}
        title="Remove Ledger Type"
        description={`Remove "${confirmDelete?.label}"? Its chart subcategory will be deleted too. This is only possible because no accounts are linked to it.`}
        confirmLabel="Remove"
        variant="destructive"
        onConfirm={handleDeleteType}
      />
    </Shell>
  );
}
