import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/shared/ui/dialog";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Textarea } from "@/shared/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { Badge } from "@/shared/ui/badge";
import { useAccounts, type Account } from "@/portals/staff/context/AccountsContext";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editAccount?: (Account & { categorySlug: string; subcategorySlug: string }) | null;
  defaultCategorySlug?: string;
  defaultSubcategorySlug?: string;
  onSave: (data: { code: string; name: string; description?: string; categorySlug: string; subcategorySlug: string }) => boolean | Promise<boolean>;
};

export default function AccountDialog({ open, onOpenChange, editAccount, defaultCategorySlug, defaultSubcategorySlug, onSave }: Props) {
  const { config, getNextAccountCodeForSub, codeFormat } = useAccounts();
  const [codeInput, setCodeInput] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [categorySlug, setCategorySlug] = useState("");
  const [subcategorySlug, setSubcategorySlug] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (editAccount) {
      setCodeInput(editAccount.code);
      setName(editAccount.name);
      setDescription(editAccount.description || "");
      setCategorySlug(editAccount.categorySlug);
      setSubcategorySlug(editAccount.subcategorySlug);
    } else {
      setCodeInput("");
      setName("");
      setDescription("");
      setCategorySlug(defaultCategorySlug || "");
      setSubcategorySlug(defaultSubcategorySlug || "");
    }
    setError("");
  }, [editAccount, defaultCategorySlug, defaultSubcategorySlug, open]);

  const selectedCategory = config.categories.find((c) => c.slug === categorySlug);
  const subcategories = selectedCategory?.subcategories || [];

  const totalDigits = codeFormat.categoryDigits + codeFormat.subcategoryDigits + codeFormat.accountDigits;

  // A new account gets the next free code; an existing leaf may be renumbered,
  // subject to the backend's prefix and collision checks.
  const generatedCode = editAccount
    ? codeInput
    : (categorySlug && subcategorySlug ? getNextAccountCodeForSub(categorySlug, subcategorySlug) : "");

  const handleSave = async () => {
    if (!name.trim() || !categorySlug || !subcategorySlug) {
      setError("All fields are required.");
      return;
    }
    if (!generatedCode) {
      setError("Cannot generate account code. Subcategory may be full.");
      return;
    }
    if (!/^\d+$/.test(generatedCode) || generatedCode.length !== totalDigits) {
      setError(`The account number must be ${totalDigits} digits.`);
      return;
    }
    setSaving(true);
    try {
      const saved = await onSave({ code: generatedCode, name: name.trim(), description: description.trim() || undefined, categorySlug, subcategorySlug });
      if (saved !== false) onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  const stmtLabels: Record<string, string> = { income: "Income", position: "Position", "trial-balance": "Trial Balance" };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{editAccount ? "Edit Account" : "Add Account"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Account Code</Label>
              <Input
                value={generatedCode}
                readOnly={!editAccount}
                onChange={(e) => setCodeInput(e.target.value.replace(/[^0-9]/g, ""))}
                maxLength={totalDigits}
                className={`font-mono ${editAccount ? "" : "bg-muted"}`}
              />
              <p className="text-xs text-muted-foreground mt-1">
                {editAccount
                  ? `Editable ${totalDigits}-digit number; it must stay inside this subcategory.`
                  : `${totalDigits}-digit code (auto-generated)`}
              </p>
            </div>
            <div>
              <Label>Account Name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g., Cooperative Bank" />
            </div>
          </div>
          <div>
            <Label>Description (optional)</Label>
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} />
          </div>
          {!editAccount && (
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Category</Label>
                <Select value={categorySlug} onValueChange={(v) => { setCategorySlug(v); setSubcategorySlug(""); }}>
                  <SelectTrigger><SelectValue placeholder="Select category" /></SelectTrigger>
                  <SelectContent>
                    {config.categories.map((c) => (
                      <SelectItem key={c.slug} value={c.slug}>{c.label} ({c.codePrefix})</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Subcategory</Label>
                <Select value={subcategorySlug} onValueChange={setSubcategorySlug}>
                  <SelectTrigger><SelectValue placeholder="Select subcategory" /></SelectTrigger>
                  <SelectContent>
                    {subcategories.map((s) => (
                      <SelectItem key={s.slug} value={s.slug}>{s.label} ({s.codePrefix})</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
          {selectedCategory && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <span>Normal Balance:</span>
              <Badge variant="outline" className="capitalize">{selectedCategory.normalBalance}</Badge>
              <span className="ml-2">Statements:</span>
              {selectedCategory.statements.map((s) => (
                <Badge key={s} variant="secondary" className="text-xs">{stmtLabels[s]}</Badge>
              ))}
            </div>
          )}
          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>Cancel</Button>
          <Button onClick={handleSave} disabled={saving}>{saving ? "Saving…" : "Save"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
