import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { format } from "date-fns";
import { toast } from "sonner";
import { Loader2, MessageSquare, Send } from "lucide-react";

import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Textarea } from "@/shared/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/shared/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import {
  FEEDBACK_CATEGORIES,
  FEEDBACK_CATEGORY_LABELS,
  FEEDBACK_STATUS_LABELS,
  listMyFeedback,
  submitFeedback,
  type FeedbackCategory,
  type FeedbackPortal,
  type FeedbackRow,
  type FeedbackStatus,
} from "@/shared/services/feedback";
import { cn } from "@/shared/lib/utils";

const STATUS_CLASS: Record<FeedbackStatus, string> = {
  new: "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300",
  reviewed: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  planned: "border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300",
  in_progress: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  resolved: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  closed: "border-muted-foreground/25 bg-muted text-muted-foreground",
};

type FeedbackButtonProps = {
  portal: FeedbackPortal;
  triggerClassName?: string;
  iconClassName?: string;
};

export default function FeedbackButton({
  portal,
  triggerClassName,
  iconClassName = "h-5 w-5",
}: FeedbackButtonProps) {
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState("send");
  const [category, setCategory] = useState<FeedbackCategory>("general");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [history, setHistory] = useState<FeedbackRow[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  async function loadHistory() {
    setHistoryLoading(true);
    try {
      setHistory(await listMyFeedback());
    } catch (error) {
      toast.error("Could not load your feedback", {
        description: (error as Error).message,
      });
    } finally {
      setHistoryLoading(false);
    }
  }

  useEffect(() => {
    if (open) void loadHistory();
  }, [open]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!subject.trim() || !message.trim()) {
      toast.error("Add a subject and a message first.");
      return;
    }
    setSubmitting(true);
    try {
      await submitFeedback({
        category,
        subject: subject.trim(),
        message: message.trim(),
        page_path: location.pathname,
        portal,
      });
      toast.success("Feedback sent", {
        description: "The Super Admin can now review it. Replies will appear under My feedback.",
      });
      setCategory("general");
      setSubject("");
      setMessage("");
      await loadHistory();
      setTab("history");
    } catch (error) {
      toast.error("Could not send feedback", {
        description: (error as Error).message,
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={cn(triggerClassName)}
          title="Share feedback"
          aria-label="Share feedback"
        >
          <MessageSquare className={iconClassName} />
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="w-[92vw] sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Share feedback</SheetTitle>
          <SheetDescription>
            Tell us what is working, what needs fixing, or what could be better.
            The Super Admin reviews every submission.
          </SheetDescription>
        </SheetHeader>

        <Tabs value={tab} onValueChange={setTab} className="mt-5">
          <TabsList className="w-max">
            <TabsTrigger value="send">Send feedback</TabsTrigger>
            <TabsTrigger value="history">My feedback</TabsTrigger>
          </TabsList>

          <TabsContent value="send" className="mt-4">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label>Category</Label>
                <Select
                  value={category}
                  onValueChange={(value) => setCategory(value as FeedbackCategory)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {FEEDBACK_CATEGORIES.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="feedback-subject">Subject</Label>
                <Input
                  id="feedback-subject"
                  value={subject}
                  onChange={(event) => setSubject(event.target.value)}
                  placeholder="A short summary"
                  maxLength={200}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="feedback-message">Message</Label>
                <Textarea
                  id="feedback-message"
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  placeholder="What should we know?"
                  rows={6}
                />
              </div>

              <div className="rounded-lg border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                Page: <span className="font-mono text-foreground">{location.pathname}</span>
              </div>

              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Sending…
                  </>
                ) : (
                  <>
                    <Send className="mr-2 h-4 w-4" />
                    Send feedback
                  </>
                )}
              </Button>
            </form>
          </TabsContent>

          <TabsContent value="history" className="mt-4">
            {historyLoading ? (
              <div className="flex items-center justify-center py-10 text-sm text-muted-foreground">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Loading…
              </div>
            ) : history.length === 0 ? (
              <div className="rounded-lg border border-dashed px-4 py-10 text-center">
                <MessageSquare className="mx-auto h-8 w-8 text-muted-foreground/60" />
                <p className="mt-3 text-sm font-medium">No feedback yet</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Your submissions and any replies will appear here.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {history.map((item) => (
                  <div key={item.id} className="rounded-lg border p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">
                          {item.subject}
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          {FEEDBACK_CATEGORY_LABELS[item.category]} ·{" "}
                          {format(new Date(item.created_at), "dd MMM yyyy, HH:mm")}
                        </p>
                      </div>
                      <Badge
                        variant="outline"
                        className={cn("shrink-0 text-[10px]", STATUS_CLASS[item.status])}
                      >
                        {FEEDBACK_STATUS_LABELS[item.status]}
                      </Badge>
                    </div>
                    <p className="mt-2 whitespace-pre-wrap text-sm text-foreground">
                      {item.message}
                    </p>

                    {item.replies.length > 0 && (
                      <div className="mt-3 space-y-2 border-t pt-3">
                        <p className="text-[11px] font-medium text-muted-foreground">
                          Replies
                        </p>
                        {item.replies.map((reply) => (
                          <div
                            key={reply.id}
                            className="rounded-md bg-muted/50 px-3 py-2"
                          >
                            <p className="whitespace-pre-wrap text-sm">{reply.body}</p>
                            <p className="mt-1 text-[10px] text-muted-foreground">
                              {reply.author_name || "Super Admin"} ·{" "}
                              {format(new Date(reply.created_at), "dd MMM yyyy, HH:mm")}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </SheetContent>
    </Sheet>
  );
}
