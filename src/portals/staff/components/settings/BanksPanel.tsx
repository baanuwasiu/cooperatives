import { useState } from "react";
import { Plus, Pencil, Trash2, Search, BadgeDollarSign } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { Input } from "@/shared/ui/input";
import { Button } from "@/shared/ui/button";
import { Label } from "@/shared/ui/label";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/shared/ui/dialog";
import ConfirmActionDialog from "@/portals/staff/components/ConfirmActionDialog";
import type { Bank } from "@/shared/services/banks";

interface Props {
  banks: Bank[];
  onAdd: (name: string) => Promise<void> | void;
  onRename: (bank: Bank, name: string) => Promise<void> | void;
  onRemove: (bank: Bank) => Promise<void> | void;
}

export default function BanksPanel({ banks, onAdd, onRename, onRemove }: Props) {
  const [newBankName, setNewBankName] = useState("");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Bank | null>(null);
  const [editName, setEditName] = useState("");
  const [removing, setRemoving] = useState<Bank | null>(null);
  const [busy, setBusy] = useState(false);

  const filtered = banks.filter((b) =>
    b.name.toLowerCase().includes(query.trim().toLowerCase())
  );

  const handleAdd = async () => {
    const name = newBankName.trim();
    if (!name) return;
    setBusy(true);
    try {
      await onAdd(name);
      setNewBankName("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {/* Keep the list narrow — a bank name needs very little width */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Card className="md:col-span-2 xl:col-span-2 max-w-2xl">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <BadgeDollarSign className="h-4 w-4" /> Acceptable Banks
            </CardTitle>
            <CardDescription>
              Banks members and vendors can select for disbursement.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex gap-2">
              <Input
                placeholder="Enter bank name"
                value={newBankName}
                onChange={(e) => setNewBankName(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") handleAdd(); }}
              />
              <Button onClick={handleAdd} disabled={busy || !newBankName.trim()}>
                <Plus className="h-4 w-4 mr-1" /> Add
              </Button>
            </div>

            {banks.length > 4 && (
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  className="pl-8"
                  placeholder="Search banks…"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
            )}

            <div className="border rounded-lg divide-y max-h-[360px] overflow-y-auto">
              {filtered.map((b) => (
                <div
                  key={b.id}
                  className="group flex items-center justify-between gap-2 px-3 py-2 hover:bg-muted/40 transition-colors"
                >
                  <span className="text-sm truncate">{b.name}</span>
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                    <Button
                      variant="ghost" size="icon" className="h-7 w-7"
                      aria-label={`Edit ${b.name}`}
                      onClick={() => { setEditing(b); setEditName(b.name); }}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost" size="icon"
                      className="h-7 w-7 text-destructive hover:text-destructive/80 hover:bg-destructive/10"
                      aria-label={`Remove ${b.name}`}
                      onClick={() => setRemoving(b)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
              {filtered.length === 0 && (
                <div className="p-6 text-center text-sm text-muted-foreground">
                  {banks.length === 0 ? "No banks configured." : "No matches found."}
                </div>
              )}
            </div>
            <p className="text-xs text-muted-foreground">{banks.length} bank(s) configured</p>
          </CardContent>
        </Card>
      </div>

      <Dialog open={!!editing} onOpenChange={(o) => { if (!o) setEditing(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Bank</DialogTitle>
            <DialogDescription>Rename this financial institution.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="bank-name">Bank name</Label>
            <Input
              id="bank-name"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") document.getElementById("bank-save")?.click(); }}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
            <Button
              id="bank-save"
              disabled={busy || !editName.trim() || editName.trim() === editing?.name}
              onClick={async () => {
                if (!editing) return;
                setBusy(true);
                try {
                  await onRename(editing, editName.trim());
                  setEditing(null);
                } finally {
                  setBusy(false);
                }
              }}
            >
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmActionDialog
        open={!!removing}
        onOpenChange={(o) => { if (!o) setRemoving(null); }}
        title="Remove bank"
        description={`${removing?.name ?? "This bank"} will no longer be selectable for disbursements. Existing records are not affected.`}
        confirmLabel="Remove"
        onConfirm={async () => {
          const b = removing;
          setRemoving(null);
          if (b) await onRemove(b);
        }}
      />
    </>
  );
}
