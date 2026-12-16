import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/shared/ui/dialog";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existingLabel?: string;
  existingCodePrefix?: number;
  suggestedPrefix?: number;
  onSave: (label: string, codePrefix: number) => void;
};

export default function SubcategoryDialog({ open, onOpenChange, existingLabel, existingCodePrefix, suggestedPrefix, onSave }: Props) {
  const [label, setLabel] = useState("");
  const [codePrefix, setCodePrefix] = useState("1");

  useEffect(() => {
    setLabel(existingLabel || "");
    setCodePrefix(String(existingCodePrefix ?? suggestedPrefix ?? 1));
  }, [existingLabel, existingCodePrefix, suggestedPrefix, open]);

  const prefixNum = parseInt(codePrefix, 10);
  const isValidPrefix = !isNaN(prefixNum) && prefixNum >= 1 && prefixNum <= 9;

  const handleSave = () => {
    if (!label.trim() || !isValidPrefix) return;
    onSave(label.trim(), prefixNum);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{existingLabel ? "Edit Subcategory" : "Add Subcategory"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <Label>Subcategory Name</Label>
            <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g., Prepaid Expenses" />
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
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={handleSave} disabled={!label.trim() || !isValidPrefix}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
