import { useState, useMemo } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Switch } from "@/shared/ui/switch";
import { Textarea } from "@/shared/ui/textarea";
import { Badge } from "@/shared/ui/badge";
import { Separator } from "@/shared/ui/separator";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/shared/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/shared/ui/select";
import {
  Table, TableHeader, TableBody, TableRow, TableHead, TableCell,
} from "@/shared/ui/table";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { toast } from "@/shared/hooks/use-toast";
import { useAccounts } from "@/portals/staff/context/AccountsContext";
import { getPaymentTypes, savePaymentTypes, PaymentTypeConfig } from "@/portals/staff/data/paymentTypes";

function slugify(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

export default function PaymentTypesPanel() {
  const { getAllAccounts } = useAccounts();
  const [types, setTypes] = useState<PaymentTypeConfig[]>(() => getPaymentTypes());
  const [showDialog, setShowDialog] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Form state
  const [formLabel, setFormLabel] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formCreditAccount, setFormCreditAccount] = useState("");
  const [formReqVendor, setFormReqVendor] = useState(false);
  const [formReqMember, setFormReqMember] = useState(false);
  const [formReqExpense, setFormReqExpense] = useState(false);
  const [formIsActive, setFormIsActive] = useState(true);

  const allAccounts = useMemo(() => getAllAccounts(), [getAllAccounts]);
  const editingType = types.find((t) => t.id === editingId) ?? null;

  const persist = (updated: PaymentTypeConfig[]) => {
    setTypes(updated);
    savePaymentTypes(updated);
  };

  const resetForm = () => {
    setFormLabel("");
    setFormDescription("");
    setFormCreditAccount("");
    setFormReqVendor(false);
    setFormReqMember(false);
    setFormReqExpense(false);
    setFormIsActive(true);
    setEditingId(null);
  };

  const openCreate = () => {
    resetForm();
    setShowDialog(true);
  };

  const openEdit = (pt: PaymentTypeConfig) => {
    setEditingId(pt.id);
    setFormLabel(pt.label);
    setFormDescription(pt.description);
    setFormCreditAccount(pt.defaultCreditAccountCode || "");
    setFormReqVendor(pt.requires.vendor);
    setFormReqMember(pt.requires.member);
    setFormReqExpense(pt.requires.expenseAccount);
    setFormIsActive(pt.isActive);
    setShowDialog(true);
  };

  const handleSave = () => {
    if (!formLabel.trim()) return;
    const creditCode = formCreditAccount === "__none__" ? "" : formCreditAccount;
    const requires = { vendor: formReqVendor, member: formReqMember, expenseAccount: formReqExpense };

    if (editingId) {
      persist(
        types.map((t) =>
          t.id === editingId
            ? {
                ...t,
                label: formLabel.trim(),
                description: formDescription.trim(),
                defaultCreditAccountCode: creditCode,
                requires,
                isActive: formIsActive,
              }
            : t
        )
      );
      toast({ title: "Updated", description: `Payment type "${formLabel}" updated.` });
    } else {
      const newType: PaymentTypeConfig = {
        id: slugify(formLabel) || `pt-${Date.now()}`,
        label: formLabel.trim(),
        description: formDescription.trim(),
        requires,
        defaultCreditAccountCode: creditCode,
        defaultDebitAccountCode: "",
        isActive: formIsActive,
      };
      persist([...types, newType]);
      toast({ title: "Created", description: `Payment type "${formLabel}" added.` });
    }

    setShowDialog(false);
    resetForm();
  };

  const handleDelete = (pt: PaymentTypeConfig) => {
    if (pt.isBuiltIn) {
      toast({
        title: "Cannot delete",
        description: "This is a standard payment type. You can deactivate it instead.",
        variant: "destructive",
      });
      return;
    }
    persist(types.filter((t) => t.id !== pt.id));
    toast({ title: "Deleted", description: "Payment type removed." });
  };

  const handleToggleActive = (id: string) => {
    persist(types.map((t) => (t.id === id ? { ...t, isActive: !t.isActive } : t)));
  };

  const getAccountLabel = (code: string) => {
    if (!code) return "Chosen at payment time";
    const acct = allAccounts.find((a) => a.code === code);
    return acct ? `${acct.code} — ${acct.name}` : code;
  };

  const requirementBadges = (pt: PaymentTypeConfig) => {
    const items: string[] = [];
    if (pt.requires.vendor) items.push("Vendor");
    if (pt.requires.member) items.push("Member");
    if (pt.requires.expenseAccount) items.push("Expense Account");
    return items;
  };

  const isFormValid = formLabel.trim().length > 0;

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between">
        <div>
          <CardTitle className="text-base">Payment Types</CardTitle>
          <CardDescription>
            Payment types describe the kind of payment being made. The vendor, member or expense account
            is chosen on each individual payment — a type is never tied to one particular vendor or expense.
          </CardDescription>
        </div>
        <Button size="sm" onClick={openCreate} className="gap-1">
          <Plus className="h-4 w-4" /> Add Type
        </Button>
      </CardHeader>
      <CardContent>
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead>Payment Type</TableHead>
                <TableHead>Chosen on each payment</TableHead>
                <TableHead>Default source of funds</TableHead>
                <TableHead className="text-center">Active</TableHead>
                <TableHead className="text-center">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {types.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                    No payment types configured. Click "Add Type" to get started.
                  </TableCell>
                </TableRow>
              ) : (
                types.map((pt) => (
                  <TableRow key={pt.id} className={!pt.isActive ? "opacity-50" : ""}>
                    <TableCell>
                      <div>
                        <p className="font-medium">{pt.label}</p>
                        {pt.description && (
                          <p className="text-xs text-muted-foreground line-clamp-2">{pt.description}</p>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {requirementBadges(pt).length === 0 ? (
                          <span className="text-xs text-muted-foreground">—</span>
                        ) : (
                          requirementBadges(pt).map((b) => (
                            <Badge key={b} variant="outline" className="text-[10px]">{b}</Badge>
                          ))
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <span
                        className={`text-xs font-mono ${
                          pt.defaultCreditAccountCode ? "text-foreground" : "text-muted-foreground italic"
                        }`}
                      >
                        {getAccountLabel(pt.defaultCreditAccountCode)}
                      </span>
                    </TableCell>
                    <TableCell className="text-center">
                      <Switch checked={pt.isActive} onCheckedChange={() => handleToggleActive(pt.id)} />
                    </TableCell>
                    <TableCell className="text-center">
                      <div className="flex gap-1 justify-center">
                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(pt)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:text-destructive disabled:opacity-30"
                          disabled={pt.isBuiltIn}
                          onClick={() => handleDelete(pt)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>

      {/* Create / Edit Dialog */}
      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit Payment Type" : "Add Payment Type"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Type Name</Label>
              <Input
                value={formLabel}
                onChange={(e) => setFormLabel(e.target.value)}
                placeholder="e.g., Vendor, Expense, Cash Advance"
              />
            </div>

            <div className="space-y-2">
              <Label>Description</Label>
              <Textarea
                value={formDescription}
                onChange={(e) => setFormDescription(e.target.value)}
                placeholder="Brief description of this payment type…"
                rows={2}
              />
            </div>

            <Separator />

            <div>
              <p className="text-sm font-medium text-foreground">What must be chosen on each payment</p>
              <p className="text-xs text-muted-foreground">
                These are selected afresh for every payment, so one type serves all vendors, members and expenses.
              </p>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <Label>Vendor</Label>
                  <p className="text-xs text-muted-foreground">Pick a registered vendor or supplier</p>
                </div>
                <Switch checked={formReqVendor} onCheckedChange={setFormReqVendor} />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <Label>Member</Label>
                  <p className="text-xs text-muted-foreground">Pick any member as the payee</p>
                </div>
                <Switch checked={formReqMember} onCheckedChange={setFormReqMember} />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <Label>Expense Account</Label>
                  <p className="text-xs text-muted-foreground">Pick the expense account to charge</p>
                </div>
                <Switch checked={formReqExpense} onCheckedChange={setFormReqExpense} />
              </div>
            </div>

            <Separator />

            <div className="space-y-2">
              <Label>Default Source of Funds (optional)</Label>
              <Select value={formCreditAccount || "__none__"} onValueChange={setFormCreditAccount}>
                <SelectTrigger>
                  <SelectValue placeholder="Chosen at payment time" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">— Chosen at payment time —</SelectItem>
                  {allAccounts.map((a) => (
                    <SelectItem key={a.code} value={a.code}>
                      {a.code} — {a.name} ({a.categoryLabel})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center justify-between">
              <div>
                <Label>Active</Label>
                <p className="text-xs text-muted-foreground">Only active types appear in payment requests</p>
              </div>
              <Switch checked={formIsActive} onCheckedChange={setFormIsActive} />
            </div>

            {editingType?.isBuiltIn && (
              <p className="text-xs text-muted-foreground">
                This is a standard payment type — it can be renamed or deactivated but not deleted.
              </p>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDialog(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={!isFormValid}>
              {editingId ? "Save Changes" : "Add Type"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
