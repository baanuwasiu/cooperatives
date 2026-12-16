import { useEffect, useState } from "react";
import { useAccounts, type AccountCategory, type AccountSubcategory, type Account, getNextSubcategoryPrefix, formatAccountCode } from "@/portals/staff/context/AccountsContext";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/shared/ui/tabs";
import { ScrollArea, ScrollBar } from "@/shared/ui/scroll-area";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/shared/ui/dropdown-menu";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/shared/ui/dialog";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Checkbox } from "@/shared/ui/checkbox";
import { Plus, MoreHorizontal, Pencil, Trash2, FolderPlus, Lock, ChevronRight, RotateCcw, AlertTriangle, Loader2, Power } from "lucide-react";
import { useToast } from "@/shared/hooks/use-toast";
import { formatAmount } from "@/shared/utils/formatAmount";
import { resetChartOfAccounts } from "@/shared/services/accounts";
import CategoryDialog from "@/portals/staff/components/accounts/CategoryDialog";
import SubcategoryDialog from "@/portals/staff/components/accounts/SubcategoryDialog";
import AccountDialog from "@/portals/staff/components/accounts/AccountDialog";
import AccountStatementSheet, { type StatementAccount } from "@/portals/staff/components/accounts/AccountStatementSheet";
import { useAuth } from "@/shared/AuthContext";

const stmtLabels: Record<string, string> = { income: "Income", position: "Position", "trial-balance": "Trial Balance" };

type DrillState =
  | { level: "categories" }
  | { level: "subcategory"; catSlug: string; subSlug: string; subLabel: string }
  | { level: "account"; catSlug: string; subSlug: string; subLabel: string; accountCode: string; accountName: string };

export default function ChartOfAccounts() {
  const { config, loading, refresh, addCategory, editCategory, removeCategory, addSubcategory, editSubcategory, removeSubcategory, addAccount, editAccount, removeAccount, getAccountTotals, getAccountTransactions } = useAccounts();
  const { roles } = useAuth();
  const canManageAccounts = roles.some((r) => ["super_admin", "admin", "accountant"].includes(r));
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState(config.categories[0]?.slug || "");
  const [drill, setDrill] = useState<DrillState>({ level: "categories" });
  const [statementAccount, setStatementAccount] = useState<StatementAccount | null>(null);

  // Always refetch when landing on the page so data is fresh after actions
  // elsewhere (registration approval, provisioning, seeding, etc.).
  useEffect(() => { refresh(); }, [refresh]);

  // Sync activeTab when config loads asynchronously or changes.
  useEffect(() => {
    if (config.categories.length === 0) return;
    if (!config.categories.some((c) => c.slug === activeTab)) {
      setActiveTab(config.categories[0].slug);
    }
  }, [config.categories, activeTab]);

  // Dialog states
  const [catDialog, setCatDialog] = useState<{ open: boolean; category: AccountCategory | null }>({ open: false, category: null });
  const [subDialog, setSubDialog] = useState<{ open: boolean; categorySlug: string; existingLabel?: string; existingSlug?: string; existingCodePrefix?: number; suggestedPrefix?: number }>({ open: false, categorySlug: "" });
  const [acctDialog, setAcctDialog] = useState<{ open: boolean; editData: any; catSlug: string; subSlug: string }>({ open: false, editData: null, catSlug: "", subSlug: "" });

  // Reset chart dialog
  const [resetOpen, setResetOpen] = useState(false);
  const [resetText, setResetText] = useState("");
  const [ackWipe, setAckWipe] = useState(false);
  const [ackNoRecovery, setAckNoRecovery] = useState(false);
  const [resetting, setResetting] = useState(false);

  const performReset = async () => {
    setResetting(true);
    try {
      const r = await resetChartOfAccounts();
      toast({
        title: "Chart of Accounts reset",
        description: `Wiped ${r.journalLines} journal lines, ${r.journalEntries} entries, ${r.accounts} accounts, ${r.subcategories} sub-categories, ${r.categories} categories.`,
      });
      setResetOpen(false);
      setResetText(""); setAckWipe(false); setAckNoRecovery(false);
      await refresh();
    } catch (e: any) {
      toast({ title: "Reset failed", description: e.message, variant: "destructive" });
    } finally {
      setResetting(false);
    }
  };

  const activeCat = config.categories.find((c) => c.slug === activeTab);

  const handleCatSave = (data: { label: string; codePrefix: number; normalBalance: "debit" | "credit"; statements: ("income" | "position" | "trial-balance")[] }) => {
    if (catDialog.category) {
      editCategory(catDialog.category.slug, data);
      toast({ title: "Category updated" });
    } else {
      addCategory(data);
      toast({ title: "Category added" });
    }
  };

  const handleRemoveCategory = (slug: string) => {
    const result = removeCategory(slug);
    if (!result.success) toast({ title: "Error", description: result.message, variant: "destructive" });
    else toast({ title: "Category removed" });
  };

  const handleSubSave = (label: string, codePrefix: number) => {
    if (subDialog.existingSlug) {
      editSubcategory(subDialog.categorySlug, subDialog.existingSlug, label, codePrefix);
      toast({ title: "Subcategory updated" });
    } else {
      addSubcategory(subDialog.categorySlug, label, codePrefix);
      toast({ title: "Subcategory added" });
    }
  };

  const handleRemoveSubcategory = (catSlug: string, subSlug: string) => {
    const result = removeSubcategory(catSlug, subSlug);
    if (!result.success) toast({ title: "Error", description: result.message, variant: "destructive" });
    else toast({ title: "Subcategory removed" });
  };

  const handleAcctSave = async (data: { code: string; name: string; description?: string; categorySlug: string; subcategorySlug: string }): Promise<boolean> => {
    if (acctDialog.editData) {
      const result = await editAccount(
        data.categorySlug,
        data.subcategorySlug,
        acctDialog.editData.code,
        {
          name: data.name,
          description: data.description,
          code: data.code,
        },
      );
      toast(
        result.success
          ? { title: "Account updated" }
          : { title: "Update failed", description: result.message, variant: "destructive" },
      );
      return result.success;
    }

    const result = addAccount(data.categorySlug, data.subcategorySlug, { code: data.code, name: data.name, description: data.description });
    if (!result.success) {
      toast({ title: "Error", description: result.message, variant: "destructive" });
      return false;
    }
    toast({ title: "Account added" });
    return true;
  };

  const handleRemoveAccount = async (catSlug: string, subSlug: string, code: string) => {
    if (!window.confirm(
      `Delete account ${code}? This cannot be undone. Accounts with transactions or an opening balance will be refused.`,
    )) return;
    const result = await removeAccount(catSlug, subSlug, code);
    if (!result.success) toast({ title: "Error", description: result.message, variant: "destructive" });
    else toast({ title: "Account removed" });
  };

  const handleToggleAccount = async (catSlug: string, subSlug: string, code: string, active: boolean) => {
    const result = await editAccount(catSlug, subSlug, code, { isActive: active });
    if (!result.success) toast({ title: "Error", description: result.message, variant: "destructive" });
    else toast({ title: active ? "Account activated" : "Account suspended" });
  };

  const handleTabChange = (slug: string) => {
    setActiveTab(slug);
    setDrill({ level: "categories" });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Chart of Accounts</h1>
          <p className="text-muted-foreground">Manage your account structure for double-entry bookkeeping.</p>
        </div>
        {canManageAccounts && (
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setCatDialog({ open: true, category: null })}>
              <FolderPlus className="h-4 w-4 mr-1" /> Add Category
            </Button>
            <Button onClick={() => setAcctDialog({ open: true, editData: null, catSlug: activeTab, subSlug: "" })}>
              <Plus className="h-4 w-4 mr-1" /> Add Account
            </Button>
            <Button variant="outline" className="text-destructive hover:text-destructive border-destructive/40" onClick={() => setResetOpen(true)}>
              <RotateCcw className="h-4 w-4 mr-1" /> Reset Chart
            </Button>
          </div>
        )}
      </div>

      {loading && config.categories.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground">
          <Loader2 className="inline animate-spin mr-2" size={16} /> Loading chart of accounts...
        </div>
      ) : config.categories.length === 0 ? (
        <p className="text-muted-foreground">No categories yet. Add one to get started.</p>
      ) : (
        <Tabs value={activeTab} onValueChange={handleTabChange}>
          <ScrollArea className="w-full">
            <TabsList className="w-max">
              {config.categories.map((cat) => (
                <TabsTrigger key={cat.slug} value={cat.slug} className="group whitespace-nowrap">
                  {cat.label} <span className="ml-1.5 text-xs font-bold text-current">{cat.codePrefix}</span>
                </TabsTrigger>
              ))}
            </TabsList>
            <ScrollBar orientation="horizontal" />
          </ScrollArea>

          {config.categories.map((cat) => (
            <TabsContent key={cat.slug} value={cat.slug}>
              <CategoryTabContent
                cat={cat}
                drill={drill}
                setDrill={setDrill}
                getAccountTotals={getAccountTotals}
                getAccountTransactions={getAccountTransactions}
                onOpenAccount={(acct) => setStatementAccount({
                  id: acct._id ?? "",
                  code: acct.code,
                  name: acct.name,
                  normalSide: cat.normalBalance === "credit" ? "Credit" : "Debit",
                })}
                onEditCategory={() => setCatDialog({ open: true, category: cat })}
                onRemoveCategory={() => handleRemoveCategory(cat.slug)}
                onAddSubcategory={() => setSubDialog({ open: true, categorySlug: cat.slug, suggestedPrefix: getNextSubcategoryPrefix(cat.subcategories) })}
                onEditSubcategory={(sub) => setSubDialog({ open: true, categorySlug: cat.slug, existingLabel: sub.label, existingSlug: sub.slug, existingCodePrefix: sub.codePrefix })}
                onRemoveSubcategory={(subSlug) => handleRemoveSubcategory(cat.slug, subSlug)}
                onEditAccount={(acct, subSlug) => setAcctDialog({ open: true, editData: { ...acct, categorySlug: cat.slug, subcategorySlug: subSlug }, catSlug: cat.slug, subSlug })}
                onRemoveAccount={(subSlug, code) => handleRemoveAccount(cat.slug, subSlug, code)}
                onToggleAccount={(subSlug, code, active) => handleToggleAccount(cat.slug, subSlug, code, active)}
                readOnly={!canManageAccounts}
              />
            </TabsContent>
          ))}
        </Tabs>
      )}

      <AccountStatementSheet account={statementAccount} onClose={() => setStatementAccount(null)} />

      <CategoryDialog
        open={catDialog.open}
        onOpenChange={(o) => setCatDialog((p) => ({ ...p, open: o }))}
        category={catDialog.category}
        onSave={handleCatSave}
      />
      <SubcategoryDialog
        open={subDialog.open}
        onOpenChange={(o) => setSubDialog((p) => ({ ...p, open: o }))}
        existingLabel={subDialog.existingLabel}
        existingCodePrefix={subDialog.existingCodePrefix}
        suggestedPrefix={subDialog.suggestedPrefix}
        onSave={handleSubSave}
      />
      <AccountDialog
        open={acctDialog.open}
        onOpenChange={(o) => setAcctDialog((p) => ({ ...p, open: o }))}
        editAccount={acctDialog.editData}
        defaultCategorySlug={acctDialog.catSlug}
        defaultSubcategorySlug={acctDialog.subSlug}
        onSave={handleAcctSave}
      />
      <Dialog open={resetOpen} onOpenChange={(o) => { if (!resetting) { setResetOpen(o); if (!o) { setResetText(""); setAckWipe(false); setAckNoRecovery(false); } } }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-5 w-5" /> Reset Chart of Accounts
            </DialogTitle>
            <DialogDescription>
              This will permanently delete <strong>every category, sub-category, account, journal entry and journal line</strong> in the database. Once the chart is empty, seeding becomes available again.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 space-y-2">
              <label className="flex items-start gap-2 cursor-pointer">
                <Checkbox checked={ackWipe} onCheckedChange={(v) => setAckWipe(!!v)} className="mt-0.5" />
                <span>I understand this wipes ALL accounting data - chart, balances and posted history.</span>
              </label>
              <label className="flex items-start gap-2 cursor-pointer">
                <Checkbox checked={ackNoRecovery} onCheckedChange={(v) => setAckNoRecovery(!!v)} className="mt-0.5" />
                <span>I have exported or backed up anything I need. This cannot be undone.</span>
              </label>
            </div>
            <div>
              <Label>Type <span className="font-mono font-bold">RESET</span> to confirm</Label>
              <Input value={resetText} onChange={(e) => setResetText(e.target.value)} placeholder="RESET" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setResetOpen(false)} disabled={resetting}>Cancel</Button>
            <Button
              variant="destructive"
              onClick={performReset}
              disabled={resetText !== "RESET" || !ackWipe || !ackNoRecovery || resetting}
            >
              {resetting ? <><Loader2 className="h-4 w-4 mr-1 animate-spin" /> Resetting...</> : <><Trash2 className="h-4 w-4 mr-1" /> Wipe Everything</>}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// â”€â”€â”€ Category Tab Content with Drill-down â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

function CategoryTabContent({
  cat,
  drill,
  setDrill,
  getAccountTotals,
  getAccountTransactions,
  onOpenAccount,
  onEditCategory,
  onRemoveCategory,
  onAddSubcategory,
  onEditSubcategory,
  onRemoveSubcategory,
  onEditAccount,
  onRemoveAccount,
  onToggleAccount,
  readOnly = false,
}: {
  cat: AccountCategory;
  drill: DrillState;
  setDrill: (d: DrillState) => void;
  getAccountTotals: (code: string) => { debit: number; credit: number; balance: number };
  getAccountTransactions: (code: string) => { id: string; date: string; description: string; debit: number; credit: number }[];
  onOpenAccount: (acct: Account) => void;
  onEditCategory: () => void;
  onRemoveCategory: () => void;
  onAddSubcategory: () => void;
  onEditSubcategory: (sub: AccountSubcategory) => void;
  onRemoveSubcategory: (subSlug: string) => void;
  onEditAccount: (acct: Account, subSlug: string) => void;
  onRemoveAccount: (subSlug: string, code: string) => void;
  onToggleAccount: (subSlug: string, code: string, active: boolean) => void;
  readOnly?: boolean;
}) {
  const infoBar = (
    <div className="flex items-center justify-between py-2">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Badge variant="outline" className="capitalize">{cat.normalBalance} balance</Badge>
        {cat.statements.map((s) => (
          <Badge key={s} variant="secondary" className="text-xs">{stmtLabels[s]}</Badge>
        ))}
      </div>
      {!readOnly && drill.level === "categories" && (
      <div className="flex gap-1">
        <Button variant="outline" size="sm" onClick={onAddSubcategory}>
          <FolderPlus className="h-3.5 w-3.5 mr-1" /> Add Subcategory
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-8 w-8">
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={onEditCategory}><Pencil className="h-3.5 w-3.5 mr-2" /> Edit Category</DropdownMenuItem>
            <DropdownMenuItem onClick={onRemoveCategory} className="text-destructive"><Trash2 className="h-3.5 w-3.5 mr-2" /> Remove Category</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      )}
    </div>
  );

  // Level 1: Subcategories list
  if (drill.level === "categories") {
    return (
      <div>
        {infoBar}
        {cat.subcategories.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4 text-center">No subcategories yet. Add one to get started.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-24">Code</TableHead>
                <TableHead>Subcategory</TableHead>
                <TableHead className="text-right">Debit</TableHead>
                <TableHead className="text-right">Credit</TableHead>
                <TableHead className="text-right">Balance</TableHead>
                <TableHead className="w-12"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {cat.subcategories.map((sub) => {
                const totals = getSubcategoryTotals(sub, getAccountTotals, cat.normalBalance);
                return (
                  <TableRow
                    key={sub.slug}
                    className="cursor-pointer hover:bg-muted/50"
                    onClick={() => setDrill({ level: "subcategory", catSlug: cat.slug, subSlug: sub.slug, subLabel: sub.label })}
                  >
                    <TableCell className="font-mono text-xs">{formatAccountCode(cat.codePrefix, sub.codePrefix)}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        {sub.label}
                        <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
                        <span className="text-xs text-muted-foreground">({sub.accounts.length} accounts)</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-right font-mono text-sm">{formatAmount(totals.debit)}</TableCell>
                    <TableCell className="text-right font-mono text-sm">{formatAmount(totals.credit)}</TableCell>
                    <TableCell className="text-right font-mono text-sm font-medium">{formatAmount(totals.balance)}</TableCell>
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      {!readOnly && (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-7 w-7">
                              <MoreHorizontal className="h-3.5 w-3.5" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => onEditSubcategory(sub)}><Pencil className="h-3.5 w-3.5 mr-2" /> Edit</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => onRemoveSubcategory(sub.slug)} className="text-destructive"><Trash2 className="h-3.5 w-3.5 mr-2" /> Remove</DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </div>
    );
  }

  // Level 2: Accounts within a subcategory
  if (drill.level === "subcategory") {
    const sub = cat.subcategories.find((s) => s.slug === drill.subSlug);
    if (!sub) return null;

    return (
      <div>
        {infoBar}
        <Breadcrumb
          items={[
            { label: cat.label, onClick: () => setDrill({ level: "categories" }) },
            { label: sub.label },
          ]}
        />
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm text-muted-foreground font-mono">{formatAccountCode(cat.codePrefix, sub.codePrefix)}****</span>
        </div>
        {sub.accounts.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4 text-center">No accounts in this subcategory.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-24">Code</TableHead>
                <TableHead>Account</TableHead>
                <TableHead className="text-right">Debit</TableHead>
                <TableHead className="text-right">Credit</TableHead>
                <TableHead className="text-right">Balance</TableHead>
                <TableHead className="w-12"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sub.accounts.map((acct) => {
                const totals = getAccountTotals(acct.code);
                return (
                  <TableRow
                    key={acct.code}
                    className="cursor-pointer hover:bg-muted/50"
                    onClick={() => onOpenAccount(acct)}
                  >
                    <TableCell className="font-mono text-xs">{acct.code}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        {acct.name}
                        {acct.isSystem && <Badge variant="outline" className="text-xs gap-1"><Lock className="h-3 w-3" /> System</Badge>}
                        {!acct.isActive && <Badge variant="destructive" className="text-xs">Suspended</Badge>}
                        <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
                      </div>
                    </TableCell>
                    <TableCell className="text-right font-mono text-sm">{formatAmount(totals.debit)}</TableCell>
                    <TableCell className="text-right font-mono text-sm">{formatAmount(totals.credit)}</TableCell>
                    <TableCell className="text-right font-mono text-sm font-medium">{formatAmount(totals.balance)}</TableCell>
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      {!readOnly && (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-7 w-7">
                              <MoreHorizontal className="h-3.5 w-3.5" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => onEditAccount(acct, sub.slug)}><Pencil className="h-3.5 w-3.5 mr-2" /> Edit</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => onToggleAccount(sub.slug, acct.code, !acct.isActive)}>
                              <Power className="h-3.5 w-3.5 mr-2" /> {acct.isActive ? "Suspend" : "Activate"}
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => onRemoveAccount(sub.slug, acct.code)} className="text-destructive"><Trash2 className="h-3.5 w-3.5 mr-2" /> Remove</DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </div>
    );
  }

  // Level 3: Account transactions
  if (drill.level === "account") {
    const sub = cat.subcategories.find((s) => s.slug === drill.subSlug);
    const acct = sub?.accounts.find((a) => a.code === drill.accountCode);
    if (!sub || !acct) return null;

    const transactions = getAccountTransactions(acct.code);
    let runningBalance = 0;

    return (
      <div>
        {infoBar}
        <Breadcrumb
          items={[
            { label: cat.label, onClick: () => setDrill({ level: "categories" }) },
            { label: sub.label, onClick: () => setDrill({ level: "subcategory", catSlug: cat.slug, subSlug: sub.slug, subLabel: sub.label }) },
            { label: `${acct.code} - ${acct.name}` },
          ]}
        />
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50 hover:bg-muted/50">
              <TableHead className="w-[120px] text-muted-foreground">Date</TableHead>
              <TableHead className="text-muted-foreground">Description</TableHead>
              <TableHead className="text-right text-muted-foreground">Debit</TableHead>
              <TableHead className="text-right text-muted-foreground">Credit</TableHead>
              <TableHead className="text-right text-muted-foreground">Balance</TableHead>
              <TableHead className="text-center text-muted-foreground w-[120px]">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {transactions.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                  No transactions recorded yet.
                </TableCell>
              </TableRow>
            ) : (
              transactions.map((txn) => {
                // Same rule as everywhere else: a credit-normal account grows on the
                // credit side, so its running balance must not be negated.
                runningBalance +=
                  cat.normalBalance === "credit"
                    ? txn.credit - txn.debit
                    : txn.debit - txn.credit;
                const isReversed = (txn as any).status === "Reversed" || (txn as any).isReversed;
                const isReversal = (txn as any).isReversal || String((txn as any).description ?? "").startsWith("REVERSAL");
                return (
                  <TableRow
                    key={txn.id}
                    className={`transition ${isReversal ? "bg-amber-50/50" : "hover:bg-accent/40"}`}
                  >
                    <TableCell className="font-medium text-sm">{txn.date}</TableCell>
                    <TableCell className="text-sm">{txn.description}</TableCell>
                    <TableCell className="text-right text-sm">{txn.debit > 0 ? formatAmount(txn.debit) : "-"}</TableCell>
                    <TableCell className="text-right text-sm">{txn.credit > 0 ? formatAmount(txn.credit) : "-"}</TableCell>
                    <TableCell className="text-right font-semibold text-sm">{formatAmount(runningBalance)}</TableCell>
                    <TableCell className="text-center">
                      {isReversal || isReversed ? (
                        <span className="text-xs text-muted-foreground italic">
                          {isReversed ? "Reversed" : "Reversal"}
                        </span>
                      ) : (
                        <div className="flex items-center justify-center gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 w-7 p-0"
                            title="Edit transaction"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <Pencil size={14} />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 w-7 p-0 text-destructive hover:text-destructive"
                            title="Reverse transaction"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <RotateCcw size={14} />
                          </Button>
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
    );
  }

  return null;
}

// â”€â”€â”€ Breadcrumb â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

function Breadcrumb({ items }: { items: { label: string; onClick?: () => void }[] }) {
  return (
    <div className="flex items-center gap-1 text-sm mb-3 py-1">
      {items.map((item, i) => (
        <span key={i} className="flex items-center gap-1">
          {i > 0 && <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />}
          {item.onClick ? (
            <button onClick={item.onClick} className="text-primary hover:underline">{item.label}</button>
          ) : (
            <span className="font-medium">{item.label}</span>
          )}
        </span>
      ))}
    </div>
  );
}

// â”€â”€â”€ Helpers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

/**
 * Totals for the row that aggregates a subcategory.
 *
 * `balance` follows the CATEGORY's normal side, not a universal `debit - credit`. Revenue,
 * liability and fund categories are increased by credits, so the unsigned formula showed
 * the aggregated row as a negative figure while its own accounts - which use the signed
 * per-account balance - read positive. Debit and credit themselves stay as raw totals,
 * because the columns are labelled that way.
 */
function getSubcategoryTotals(
  sub: AccountSubcategory,
  getAccountTotals: (code: string) => { debit: number; credit: number; balance: number },
  normalBalance: "debit" | "credit",
) {
  let debit = 0, credit = 0;
  for (const acct of sub.accounts) {
    const t = getAccountTotals(acct.code);
    debit += t.debit;
    credit += t.credit;
  }
  const balance = normalBalance === "credit" ? credit - debit : debit - credit;
  return { debit, credit, balance };
}
