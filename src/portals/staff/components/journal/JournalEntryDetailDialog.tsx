import { useState } from "react";
import type { JournalEntry } from "@/portals/staff/data/journalEntries";
import { postJournalEntry, rollbackJournalEntry } from "@/shared/services/journal";
import { useAuth } from "@/shared/AuthContext";
import { formatAmount } from "@/shared/utils/formatAmount";
import { useToast } from "@/shared/hooks/use-toast";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/shared/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/shared/ui/alert-dialog";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Separator } from "@/shared/ui/separator";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/shared/ui/table";
import {
  CalendarDays, FileText, User, CheckCircle2, Clock, XCircle, Send,
  StickyNote, RotateCcw, ArrowRightLeft, AlertTriangle, MessageSquare,
} from "lucide-react";

const STATUS_CONFIG: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline"; icon: any }> = {
  draft: { label: "Draft", variant: "secondary", icon: FileText },
  "pending-approval": { label: "Pending Approval", variant: "outline", icon: Clock },
  approved: { label: "Approved", variant: "default", icon: CheckCircle2 },
  rejected: { label: "Rejected", variant: "destructive", icon: XCircle },
  posted: { label: "Posted", variant: "default", icon: Send },
};

const ACTION_COLORS: Record<string, string> = {
  created: "text-muted-foreground",
  submitted: "text-blue-600 dark:text-blue-400",
  approved: "text-primary",
  rejected: "text-destructive",
  redirected: "text-amber-600 dark:text-amber-400",
  posted: "text-primary",
  "rolled-back": "text-destructive",
};

interface Props {
  entry: JournalEntry | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChanged?: () => void | Promise<void>;
}

export default function JournalEntryDetailDialog({ entry, open, onOpenChange, onChanged }: Props) {
  const { toast } = useToast();
  const { user, member } = useAuth();
  const actorId = user?.id ?? "";
  const actorName = member ? `${member.other_names ?? ""} ${member.surname ?? ""}`.trim() : (user?.email ?? "User");

  const [showRollback, setShowRollback] = useState(false);
  const [showPostConfirm, setShowPostConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!entry) return null;

  const statusInfo = STATUS_CONFIG[entry.status] || STATUS_CONFIG.draft;
  const StatusIcon = statusInfo.icon;
  const canPost = entry.status === "approved" && !entry.rolledBack;
  const isManualEntry = !entry.source || entry.source === "general";
  const canRollback = entry.status === "posted" && !entry.rolledBack && !entry.originalRef && isManualEntry;

  const handlePost = async () => {
    setBusy(true);
    try {
      await postJournalEntry(entry, actorId, actorName);
      toast({ title: "Journal Posted", description: `${entry.reference} has been posted to the Chart of Accounts.` });
      await onChanged?.();
      onOpenChange(false);
    } catch (e) {
      toast({ title: "Failed to post", description: (e as Error).message, variant: "destructive" });
    } finally {
      setBusy(false);
      setShowPostConfirm(false);
    }
  };

  const handleRollback = async () => {
    setBusy(true);
    try {
      const rev = await rollbackJournalEntry(entry, actorId, actorName);
      toast({ title: "Journal Rolled Back", description: `Reversing entry ${rev.reference} has been created and posted.`, variant: "destructive" });
      await onChanged?.();
      onOpenChange(false);
    } catch (e) {
      toast({ title: "Failed to rollback", description: (e as Error).message, variant: "destructive" });
    } finally {
      setBusy(false);
      setShowRollback(false);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center justify-between">
              <span className="font-mono text-base">{entry.reference}</span>
              <div className="flex items-center gap-2">
                {entry.rolledBack && (
                  <Badge variant="destructive" className="gap-1 text-[10px]">
                    <RotateCcw className="h-2.5 w-2.5" /> Rolled Back
                  </Badge>
                )}
                {entry.originalRef && (
                  <Badge variant="outline" className="gap-1 text-[10px]">
                    <ArrowRightLeft className="h-2.5 w-2.5" /> Reversal
                  </Badge>
                )}
                <Badge variant={statusInfo.variant} className="gap-1 text-xs">
                  <StatusIcon className="h-3 w-3" />
                  {statusInfo.label}
                </Badge>
              </div>
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="space-y-1">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                  <CalendarDays className="h-3 w-3" /> Date
                </p>
                <p className="text-sm font-medium">{entry.date}</p>
              </div>
              <div className="space-y-1">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                  <User className="h-3 w-3" /> Created By
                </p>
                <p className="text-sm font-medium">{entry.createdByName}</p>
              </div>
              {entry.assignedToName && (
                <div className="space-y-1">
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                    <Send className="h-3 w-3" /> Assigned To
                  </p>
                  <p className="text-sm font-medium">{entry.assignedToName}</p>
                </div>
              )}
              {/* Approval attribution, with its date. An entry is worth nothing as an
                  audit record unless it says who released it and when. */}
              <div className="space-y-1">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                  <CheckCircle2 className="h-3 w-3" /> Approved By
                </p>
                <p className="text-sm font-medium">
                  {entry.approvedByName ?? <span className="text-muted-foreground">Not yet approved</span>}
                </p>
                {entry.approvedDate && (
                  <p className="text-[10px] text-muted-foreground">{entry.approvedDate}</p>
                )}
              </div>
              <div className="space-y-1">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Total</p>
                <p className="text-sm font-mono font-bold text-primary">₦{formatAmount(entry.totalDebit)}</p>
              </div>
            </div>

            <div className="rounded-md bg-muted/40 p-3">
              <p className="text-sm">{entry.description}</p>
            </div>

            <Separator />

            <div className="rounded-lg border overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50">
                    <TableHead className="text-xs">Account</TableHead>
                    <TableHead className="text-xs text-right">Debit (₦)</TableHead>
                    <TableHead className="text-xs text-right">Credit (₦)</TableHead>
                    <TableHead className="text-xs">Memo</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {entry.lines.map((line, i) => (
                    <TableRow key={i}>
                      <TableCell className="text-xs">
                        <span className="font-mono text-muted-foreground">{line.accountCode}</span>{" — "}
                        <span className="font-medium">{line.accountName}</span>
                      </TableCell>
                      <TableCell className="text-xs text-right font-mono">{line.debit > 0 ? formatAmount(line.debit) : "—"}</TableCell>
                      <TableCell className="text-xs text-right font-mono">{line.credit > 0 ? formatAmount(line.credit) : "—"}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{line.memo || "—"}</TableCell>
                    </TableRow>
                  ))}
                  <TableRow className="bg-muted/30 font-semibold border-t-2">
                    <TableCell className="text-xs text-right">Totals</TableCell>
                    <TableCell className="text-xs text-right font-mono">{formatAmount(entry.totalDebit)}</TableCell>
                    <TableCell className="text-xs text-right font-mono">{formatAmount(entry.totalCredit)}</TableCell>
                    <TableCell />
                  </TableRow>
                </TableBody>
              </Table>
            </div>

            {entry.notes && (
              <div className="rounded-md border border-amber-200 bg-amber-50/50 dark:border-amber-900 dark:bg-amber-950/30 p-3">
                <p className="text-xs font-medium text-amber-700 dark:text-amber-400 flex items-center gap-1 mb-1">
                  <StickyNote className="h-3 w-3" /> Notes
                </p>
                <p className="text-sm">{entry.notes}</p>
              </div>
            )}

            {entry.comments.length > 0 && (
              <>
                <Separator />
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                    <MessageSquare className="h-3 w-3" /> Activity Trail
                  </p>
                  <div className="space-y-2">
                    {entry.comments.map((c) => (
                      <div key={c.id} className="flex gap-2 text-xs">
                        <div className="mt-0.5 h-5 w-5 rounded-full bg-muted flex items-center justify-center text-[10px] font-bold shrink-0">
                          {c.userName.charAt(0)}
                        </div>
                        <div className="flex-1 space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="font-medium">{c.userName}</span>
                            {c.action && (
                              <Badge variant="outline" className={`text-[9px] px-1 py-0 h-4 capitalize ${ACTION_COLORS[c.action] || ""}`}>
                                {c.action.replace("-", " ")}
                              </Badge>
                            )}
                            <span className="text-muted-foreground">{c.date}</span>
                          </div>
                          <p className="text-muted-foreground">{c.text}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}

            {(canPost || canRollback) && (
              <>
                <Separator />
                <div className="flex gap-2 justify-end">
                  {canPost && (
                    <Button onClick={() => setShowPostConfirm(true)} disabled={busy} className="gap-1.5 bg-primary text-primary-foreground">
                      <Send className="h-3.5 w-3.5" /> Post to Accounts
                    </Button>
                  )}
                  {canRollback && (
                    <Button variant="destructive" onClick={() => setShowRollback(true)} disabled={busy} className="gap-1.5">
                      <RotateCcw className="h-3.5 w-3.5" /> Rollback
                    </Button>
                  )}
                </div>
              </>
            )}
            {entry.status === "posted" && !entry.rolledBack && !entry.originalRef && !isManualEntry && (
              <div className="rounded-md border bg-muted/40 p-3 text-xs text-muted-foreground">
                This journal was raised by the <strong className="text-foreground">{entry.source}</strong> process.
                Reverse it from that process so its records and any stock move together.
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={showPostConfirm} onOpenChange={setShowPostConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <Send className="h-4 w-4 text-primary" /> Post Journal Entry?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This will post <strong>{entry.reference}</strong> to the Chart of Accounts. All affected account balances will be updated.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handlePost} disabled={busy} className="bg-primary text-primary-foreground">
              Post Entry
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={showRollback} onOpenChange={setShowRollback}>
        <AlertDialogContent className="max-w-lg">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-5 w-5" /> Rollback Journal Entry
            </AlertDialogTitle>
            <AlertDialogDescription className="space-y-3">
              <p>
                You are about to roll back <strong className="text-foreground">{entry.reference}</strong>.
                This is a serious action that will:
              </p>
              <ul className="list-disc pl-5 space-y-1 text-sm">
                <li>Create a <strong>new reversing entry</strong> that swaps all debits and credits</li>
                <li>Automatically post the reversal to the Chart of Accounts</li>
                <li>Mark the original entry as <strong>rolled back</strong></li>
                <li>This action <strong>cannot be undone</strong></li>
              </ul>
              <div className="rounded-md bg-destructive/10 border border-destructive/20 p-3">
                <p className="text-sm font-medium text-destructive">
                  Amount: ₦{formatAmount(entry.totalDebit)} — All {entry.lines.length} line(s) will be reversed.
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleRollback} disabled={busy} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Confirm Rollback
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
