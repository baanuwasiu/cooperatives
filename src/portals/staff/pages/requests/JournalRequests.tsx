import React, { useEffect, useState, useMemo, useCallback } from "react";
import { useToast } from "@/shared/hooks/use-toast";
import { useAuth } from "@/shared/AuthContext";
import { useActivity } from "@/portals/staff/context/ActivityContext";
import { formatAmount } from "@/shared/utils/formatAmount";
import type { JournalEntry } from "@/portals/staff/data/journalEntries";
import {
  listJournalEntries,
  approveJournalEntry,
  rejectJournalEntry,
  deleteJournalEntry,
} from "@/shared/services/journal";
import { listAdminUsers, type StaffUser } from "@/shared/services/staffUsers";
import { supabase } from "@/shared/integrations/supabase/client";
import { apiRequest } from "@/shared/lib/api";
import JournalEntryDetailDialog from "@/portals/staff/components/journal/JournalEntryDetailDialog";
import { Button } from "@/shared/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/shared/ui/tooltip";
import { Badge } from "@/shared/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import { Input } from "@/shared/ui/input";
import { Textarea } from "@/shared/ui/textarea";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/shared/ui/select";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/shared/ui/table";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/shared/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/shared/ui/alert-dialog";
import {
  CheckCircle2, XCircle, ArrowRightLeft, Trash2, Eye, Search,
  ScrollText, Inbox, SendHorizonal, Loader2,
} from "lucide-react";

type ActionType = "approve" | "reject" | "redirect" | "delete";

/**
 * Icon-only row action with a tooltip.
 *
 * The icons alone are ambiguous — a tick, a cross and a swap arrow mean different things
 * to different people — so each one states what it does on hover and carries an
 * `aria-label` for screen readers and keyboard users.
 */
function ActionButton({
  label,
  hint,
  onClick,
  icon,
  className,
}: {
  label: string;
  hint: string;
  onClick: () => void;
  icon: React.ReactNode;
  className?: string;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={`h-7 w-7 ${className ?? ""}`}
          onClick={onClick}
          aria-label={label}
        >
          {icon}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{hint}</TooltipContent>
    </Tooltip>
  );
}

function statusText(status: JournalEntry["status"]): string {
  return status
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function statusVariant(
  status: JournalEntry["status"],
): "default" | "secondary" | "destructive" | "outline" {
  if (status === "posted" || status === "approved") return "default";
  if (status === "rejected") return "destructive";
  if (status === "draft") return "secondary";
  return "outline";
}

export default function JournalRequests() {
  const { toast } = useToast();
  const { user, member } = useAuth();
  const { triggerRefresh } = useActivity();
  const actorId = user?.id ?? "";
  const actorName = member ? `${member.other_names ?? ""} ${member.surname ?? ""}`.trim() : (user?.email ?? "User");

  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [administrators, setAdministrators] = useState<StaffUser[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedEntry, setSelectedEntry] = useState<JournalEntry | null>(null);
  const [actionType, setActionType] = useState<ActionType | null>(null);
  const [actionEntry, setActionEntry] = useState<JournalEntry | null>(null);
  const [comment, setComment] = useState("");
  const [redirectTo, setRedirectTo] = useState("");
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<JournalEntry | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setEntries(await listJournalEntries());
    } catch (e) {
      toast({ title: "Failed to load", description: (e as Error).message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => {
    listAdminUsers().then((u) => setAdministrators(u.filter((a) => String(a.userId) !== String(actorId)))).catch(() => {});
  }, [actorId]);

  const assignedToMe = useMemo(() => {
    const q = searchTerm.toLowerCase();
    return entries
      // Compare as text: the API may hand back a number or a string for the same id,
      // and a strict === on mismatched types silently yields an empty list.
      .filter((e) => String(e.assignedTo ?? "") === String(actorId) && e.status === "pending-approval")
      .filter((e) => !q || e.reference.toLowerCase().includes(q) || e.description.toLowerCase().includes(q) || e.createdByName.toLowerCase().includes(q));
  }, [entries, searchTerm, actorId]);

  const mySubmissions = useMemo(() => {
    const q = searchTerm.toLowerCase();
    return entries
      .filter((e) => String(e.createdBy ?? "") === String(actorId) && e.status === "pending-approval")
      .filter((e) => !q || e.reference.toLowerCase().includes(q) || e.description.toLowerCase().includes(q));
  }, [entries, searchTerm, actorId]);

  /**
   * Administrators a journal may be forwarded to.
   *
   * Excludes the person doing the forwarding (you cannot ask yourself) and the entry's
   * own creator — sending a journal back to its author for "verification" is not a
   * second opinion, and it is the one choice that would silently accomplish nothing.
   */
  const redirectTargets = useMemo(() => {
    const self = String(actorId ?? "");
    const creator = String(actionEntry?.createdBy ?? "");
    return administrators.filter(
      (a) => String(a.userId) !== self && String(a.userId) !== creator,
    );
  }, [administrators, actorId, actionEntry]);

  const openAction = (type: ActionType, entry: JournalEntry) => {
    if (type === "delete") { setDeleteTarget(entry); setShowDeleteConfirm(true); }
    else { setActionType(type); setActionEntry(entry); setComment(""); setRedirectTo(""); }
  };

  const handleAction = async () => {
    if (!actionEntry || !actionType) return;
    setBusy(true);
    try {
      if (actionType === "approve") {
        await approveJournalEntry(actionEntry, actorId, actorName, comment || undefined);
        toast({ title: "Journal Approved & Posted", description: `${actionEntry.reference} was approved and posted to the accounts.` });
      } else if (actionType === "reject") {
        await rejectJournalEntry(actionEntry, actorId, actorName, comment);
        toast({ title: "Journal Rejected", description: `${actionEntry.reference} rejected.` });
      } else if (actionType === "redirect") {
        // Compare as text: the Select yields a string while the API returns numbers.
        const admin = administrators.find((a) => String(a.userId) === String(redirectTo));
        if (!admin) throw new Error("Choose an administrator to redirect to.");
        // Server-side action, not a direct row update — it enforces that the target may
        // approve journals and is neither the author nor the person forwarding.
        await apiRequest(`/v1/journals/${actionEntry.id}/redirect/`, {
          method: "POST",
          body: { approver_id: admin.userId, comment: comment || undefined },
        });
        toast({ title: "Journal Redirected", description: `${actionEntry.reference} redirected to ${admin.firstName}.` });
      }
      await refresh();
      triggerRefresh();
    } catch (e) {
      toast({ title: "Action failed", description: (e as Error).message, variant: "destructive" });
    } finally {
      setBusy(false);
      setActionType(null);
      setActionEntry(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await deleteJournalEntry(deleteTarget.id);
      toast({ title: "Journal Deleted", description: `${deleteTarget.reference} has been removed.` });
      await refresh();
      triggerRefresh();
    } catch (e) {
      toast({ title: "Delete failed", description: (e as Error).message, variant: "destructive" });
    } finally {
      setBusy(false);
      setShowDeleteConfirm(false);
      setDeleteTarget(null);
    }
  };

  const renderTable = (items: JournalEntry[], isAssigned: boolean) => (
    <div className="rounded-lg border overflow-x-auto">
      <Table className="min-w-[1080px]">
        <TableHeader>
          <TableRow className="bg-muted/50">
            <TableHead className="text-xs">Entry Date</TableHead>
            <TableHead className="text-xs">Reference</TableHead>
            <TableHead className="text-xs">Description</TableHead>
            <TableHead className="text-xs text-center">Lines</TableHead>
            <TableHead className="text-xs text-right">Debit</TableHead>
            <TableHead className="text-xs text-right">Credit</TableHead>
            <TableHead className="text-xs">Submitted By</TableHead>
            <TableHead className="text-xs">Assigned To</TableHead>
            <TableHead className="text-xs">Status</TableHead>
            <TableHead className="text-xs text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading ? (
            <TableRow>
              <TableCell colSpan={10} className="h-24 text-center">
                <Loader2 className="h-5 w-5 animate-spin mx-auto text-muted-foreground" />
              </TableCell>
            </TableRow>
          ) : items.length === 0 ? (
            <TableRow>
              <TableCell colSpan={10} className="h-24 text-center text-muted-foreground">
                <div className="flex flex-col items-center gap-1.5">
                  <ScrollText className="h-6 w-6 text-muted-foreground/40" />
                  <p className="text-sm">No pending journal requests</p>
                </div>
              </TableCell>
            </TableRow>
          ) : (
            items.map((entry) => (
              <TableRow key={entry.id} className="align-top hover:bg-muted/40">
                <TableCell className="whitespace-nowrap font-mono text-xs">{entry.date}</TableCell>
                <TableCell className="whitespace-nowrap font-mono text-xs font-medium">{entry.reference}</TableCell>
                <TableCell className="max-w-[280px]">
                  <p className="line-clamp-2 text-xs">{entry.description}</p>
                  {entry.notes && (
                    <p className="mt-1 line-clamp-1 text-[10px] text-muted-foreground">{entry.notes}</p>
                  )}
                </TableCell>
                <TableCell className="text-center text-xs">{entry.lines.length}</TableCell>
                <TableCell className="text-right font-mono text-xs">{formatAmount(entry.totalDebit)}</TableCell>
                <TableCell className="text-right font-mono text-xs">{formatAmount(entry.totalCredit)}</TableCell>
                <TableCell className="text-xs">
                  <p className="font-medium text-foreground">{entry.createdByName || "-"}</p>
                  <p className="text-[10px] text-muted-foreground">{entry.createdDate || entry.date}</p>
                </TableCell>
                <TableCell className="text-xs">{entry.assignedToName || "Unassigned"}</TableCell>
                <TableCell>
                  <Badge variant={statusVariant(entry.status)} className="text-[10px]">
                    {statusText(entry.status)}
                  </Badge>
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-1 justify-end">
                    <ActionButton
                      label="View journal"
                      hint="View the lines, accounts and history"
                      onClick={() => setSelectedEntry(entry)}
                      icon={<Eye className="h-3.5 w-3.5" />}
                    />
                    {isAssigned ? (
                      <>
                        <ActionButton
                          label="Approve journal"
                          hint="Approve and post it to the ledger"
                          className="text-primary hover:text-primary"
                          onClick={() => openAction("approve", entry)}
                          icon={<CheckCircle2 className="h-3.5 w-3.5" />}
                        />
                        <ActionButton
                          label="Reject journal"
                          hint="Reject it and send it back with a reason"
                          className="text-destructive hover:text-destructive"
                          onClick={() => openAction("reject", entry)}
                          icon={<XCircle className="h-3.5 w-3.5" />}
                        />
                        <ActionButton
                          label="Redirect journal"
                          hint="Forward it to another administrator to review"
                          className="text-amber-600 hover:text-amber-600"
                          onClick={() => openAction("redirect", entry)}
                          icon={<ArrowRightLeft className="h-3.5 w-3.5" />}
                        />
                      </>
                    ) : (
                      <>
                        <ActionButton
                          label="Redirect journal"
                          hint="Forward it to another administrator to review"
                          className="text-amber-600 hover:text-amber-600"
                          onClick={() => openAction("redirect", entry)}
                          icon={<ArrowRightLeft className="h-3.5 w-3.5" />}
                        />
                        {entry.source !== "goods-receipt" && entry.source !== "stock-adjustment" && (
                          <ActionButton
                            label="Delete draft"
                            hint="Delete this draft. Posted entries must be reversed instead"
                            className="text-destructive hover:text-destructive"
                            onClick={() => openAction("delete", entry)}
                            icon={<Trash2 className="h-3.5 w-3.5" />}
                          />
                        )}
                      </>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Journals</h1>
        <p className="text-sm text-muted-foreground">Review, approve, or redirect pending journal entries.</p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-lg border bg-card p-3 space-y-1">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground flex items-center gap-1">
            <Inbox className="h-3 w-3" /> Assigned to Me
          </p>
          <p className="text-2xl font-bold text-amber-600">{assignedToMe.length}</p>
        </div>
        <div className="rounded-lg border bg-card p-3 space-y-1">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground flex items-center gap-1">
            <SendHorizonal className="h-3 w-3" /> My Submissions
          </p>
          <p className="text-2xl font-bold text-primary">{mySubmissions.length}</p>
        </div>
      </div>

      <div className="relative">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input placeholder="Search by reference, description, or name…" value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)} className="pl-9 h-9 text-sm" />
      </div>

      <Tabs defaultValue="assigned" className="space-y-3">
        <TabsList>
          <TabsTrigger value="assigned" className="gap-1.5">
            <Inbox className="h-3.5 w-3.5" /> Assigned to Me
            {assignedToMe.length > 0 && (
              <Badge variant="destructive" className="text-[10px] h-4 px-1.5 ml-1">{assignedToMe.length}</Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="submissions" className="gap-1.5">
            <SendHorizonal className="h-3.5 w-3.5" /> My Submissions
          </TabsTrigger>
        </TabsList>
        <TabsContent value="assigned">{renderTable(assignedToMe, true)}</TabsContent>
        <TabsContent value="submissions">{renderTable(mySubmissions, false)}</TabsContent>
      </Tabs>

      <Dialog open={!!actionType} onOpenChange={(o) => !o && setActionType(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="capitalize">
              {actionType === "redirect" ? "Redirect Journal" : `${actionType} Journal`}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            {actionEntry && (
              <div className="rounded-md bg-muted/40 p-3 text-sm space-y-1">
                <p className="font-mono font-medium">{actionEntry.reference}</p>
                <p className="text-muted-foreground text-xs">{actionEntry.description}</p>
                <p className="font-mono text-xs font-medium">₦{formatAmount(actionEntry.totalDebit)}</p>
              </div>
            )}
            {actionType === "redirect" && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium">Redirect to</label>
                <Select value={redirectTo} onValueChange={setRedirectTo}>
                  <SelectTrigger><SelectValue placeholder="Select admin" /></SelectTrigger>
                  <SelectContent>
                    {redirectTargets.length === 0 ? (
                      <div className="px-2 py-1.5 text-xs text-muted-foreground">
                        No other administrators available
                      </div>
                    ) : (
                      redirectTargets.map((a) => (
                        <SelectItem key={a.userId} value={a.userId}>
                          {a.staffId ? `${a.staffId} · ` : ""}{a.firstName} {a.lastName}
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="space-y-1.5">
              <label className="text-xs font-medium">
                Comment {actionType === "reject" ? "(required)" : "(optional)"}
              </label>
              <Textarea value={comment} onChange={(e) => setComment(e.target.value)}
                placeholder="Add a comment…" rows={3} className="text-sm" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setActionType(null)} disabled={busy}>Cancel</Button>
            <Button onClick={handleAction}
              disabled={busy || (actionType === "reject" && !comment.trim()) || (actionType === "redirect" && !redirectTo)}
              className={
                actionType === "approve" ? "bg-primary text-primary-foreground"
                : actionType === "reject" ? "bg-destructive text-destructive-foreground hover:bg-destructive/90"
                : ""
              }>
              {actionType === "approve" ? "Approve" : actionType === "reject" ? "Reject" : "Redirect"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Journal Entry?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove <strong>{deleteTarget?.reference}</strong>. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} disabled={busy} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <JournalEntryDetailDialog
        entry={selectedEntry}
        open={!!selectedEntry}
        onOpenChange={(open) => !open && setSelectedEntry(null)}
        onChanged={refresh}
      />
    </div>
  );
}
