import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/shared/ui/dialog";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { RadioGroup, RadioGroupItem } from "@/shared/ui/radio-group";
import { Checkbox } from "@/shared/ui/checkbox";
import type { BalanceType, StatementType, AccountCategory } from "@/portals/staff/context/AccountsContext";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  category?: AccountCategory | null;
  onSave: (data: { label: string; codePrefix: number; normalBalance: BalanceType; statements: StatementType[] }) => void;
};

const STATEMENT_OPTIONS: { value: StatementType; label: string }[] = [
  { value: "income", label: "Income Statement" },
  { value: "position", label: "Financial Position" },
  { value: "trial-balance", label: "Trial Balance" },
];

export default function CategoryDialog({ open, onOpenChange, category, onSave }: Props) {
  const [label, setLabel] = useState("");
  const [codePrefix, setCodePrefix] = useState("1");
  const [normalBalance, setNormalBalance] = useState<BalanceType>("debit");
  const [statements, setStatements] = useState<StatementType[]>(["trial-balance"]);

  useEffect(() => {
    if (category) {
      setLabel(category.label);
      setCodePrefix(String(category.codePrefix));
      setNormalBalance(category.normalBalance);
      setStatements(category.statements);
    } else {
      setLabel("");
      setCodePrefix("1");
      setNormalBalance("debit");
      setStatements(["trial-balance"]);
    }
  }, [category, open]);

  const toggleStatement = (s: StatementType) => {
    setStatements((prev) => prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]);
  };

  const prefixNum = parseInt(codePrefix, 10);
  const isValidPrefix = !isNaN(prefixNum) && prefixNum >= 1 && prefixNum <= 9;

  const handleSave = () => {
    if (!label.trim() || !isValidPrefix) return;
    onSave({ label: label.trim(), codePrefix: prefixNum, normalBalance, statements });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{category ? "Edit Category" : "Add Category"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Category Name</Label>
              <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g., Contingent Liabilities" />
            </div>
            <div>
              <Label>Code Prefix (1–9)</Label>
              <Input
                value={codePrefix}
                onChange={(e) => setCodePrefix(e.target.value.replace(/\D/g, "").slice(0, 1))}
                placeholder="e.g., 1"
                maxLength={1}
              />
              {codePrefix && !isValidPrefix && (
                <p className="text-xs text-destructive mt-1">Must be 1–9</p>
              )}
            </div>
          </div>
          <div>
            <Label>Normal Balance</Label>
            <RadioGroup value={normalBalance} onValueChange={(v) => setNormalBalance(v as BalanceType)} className="flex gap-4 mt-1">
              <div className="flex items-center gap-2">
                <RadioGroupItem value="debit" id="bal-debit" />
                <Label htmlFor="bal-debit" className="font-normal">Debit</Label>
              </div>
              <div className="flex items-center gap-2">
                <RadioGroupItem value="credit" id="bal-credit" />
                <Label htmlFor="bal-credit" className="font-normal">Credit</Label>
              </div>
            </RadioGroup>
          </div>
          <div>
            <Label>Associated Statements</Label>
            <div className="flex flex-col gap-2 mt-1">
              {STATEMENT_OPTIONS.map((opt) => (
                <div key={opt.value} className="flex items-center gap-2">
                  <Checkbox
                    id={`stmt-${opt.value}`}
                    checked={statements.includes(opt.value)}
                    onCheckedChange={() => toggleStatement(opt.value)}
                  />
                  <Label htmlFor={`stmt-${opt.value}`} className="font-normal">{opt.label}</Label>
                </div>
              ))}
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={handleSave} disabled={!label.trim() || !isValidPrefix}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
