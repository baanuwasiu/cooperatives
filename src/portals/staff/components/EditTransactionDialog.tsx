
import React, { useState } from "react";
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogClose } from "@/shared/ui/dialog";
import { Button } from "@/shared/ui/button";
import { Calendar } from "@/shared/ui/calendar";
import { CalendarIcon } from "lucide-react";
import { format, parseISO } from "date-fns";
import { Popover, PopoverTrigger, PopoverContent } from "@/shared/ui/popover";

type EditTxnProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  date: string;
  narration: string;
  onSave: (changes: { date: string; narration: string }) => void | Promise<void>;
};

export function EditTransactionDialog({
  open,
  onOpenChange,
  date,
  narration,
  onSave,
}: EditTxnProps) {
  const [editDate, setEditDate] = useState<Date>(() => (date ? parseISO(date) : new Date()));
  const [editNarration, setEditNarration] = useState(narration);
  const [saving, setSaving] = useState(false);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit Transaction</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <div>
            <label className="block text-xs font-medium mb-1">Date</label>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" className="h-10 w-full justify-start font-normal text-left">
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {editDate ? format(editDate, "MMM d, yyyy") : "Pick a date"}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={editDate}
                  onSelect={(d?: Date) => d && setEditDate(d)}
                  initialFocus
                  className="p-3 pointer-events-auto"
                />
              </PopoverContent>
            </Popover>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Narration</label>
            <input
              type="text"
              className="h-10 w-full rounded-md border border-input px-3 py-2 text-sm"
              value={editNarration}
              onChange={(e) => setEditNarration(e.target.value)}
            />
          </div>
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="ghost">
              Cancel
            </Button>
          </DialogClose>
          <Button
            disabled={saving}
            onClick={async () => {
              setSaving(true);
              try {
                await onSave({ date: format(editDate, "yyyy-MM-dd"), narration: editNarration });
                onOpenChange(false);
              } catch {
                // Error toast is shown by the caller; keep the dialog open to retry.
              } finally {
                setSaving(false);
              }
            }}
            type="submit"
          >
            {saving ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
