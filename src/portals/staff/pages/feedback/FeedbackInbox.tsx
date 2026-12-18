import { useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import { toast } from "sonner";
import {
  BarChart3,
  Download,
  Inbox,
  Loader2,
  MapPin,
  MessageSquare,
  Send,
  Store,
  Users,
} from "lucide-react";

import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import { Card, CardContent } from "@/shared/ui/card";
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
} from "@/shared/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import { exportToCsv } from "@/shared/utils/exportCsv";
import { cn } from "@/shared/lib/utils";
import {
  addFeedbackReply,
  FEEDBACK_CATEGORIES,
  FEEDBACK_CATEGORY_LABELS,
  FEEDBACK_STATUSES,
  FEEDBACK_STATUS_LABELS,
  getMarketSurveyInsights,
  listAllFeedback,
  listMarketSurveyResponses,
  MARKET_SURVEY_VENDOR_LABELS,
  MARKET_SURVEY_WOULD_BUY_LABELS,
  updateFeedbackStatus,
  type FeedbackCategory,
  type FeedbackRow,
  type FeedbackStatus,
  type MarketSurveyInsight,
  type MarketSurveyResponse,
} from "@/shared/services/feedback";

const STATUS_CLASS: Record<FeedbackStatus, string> = {
  new: "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300",
  reviewed: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  planned: "border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300",
  in_progress: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  resolved: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  closed: "border-muted-foreground/25 bg-muted text-muted-foreground",
};

const WOULD_BUY_CLASS: Record<string, string> = {
  yes: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  maybe: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  no: "border-slate-500/30 bg-slate-500/10 text-slate-700 dark:text-slate-300",
};

export default function FeedbackInbox() {
  const [tab, setTab] = useState("feedback");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<FeedbackRow[]>([]);
  const [responses, setResponses] = useState<MarketSurveyResponse[]>([]);
  const [insights, setInsights] = useState<MarketSurveyInsight | null>(null);

  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [search, setSearch] = useState("");

  const [selected, setSelected] = useState<FeedbackRow | null>(null);
  const [statusDraft, setStatusDraft] = useState<FeedbackStatus>("new");
  const [replyBody, setReplyBody] = useState("");
  const [internalBody, setInternalBody] = useState("");
  const [savingStatus, setSavingStatus] = useState(false);
  const [sendingReply, setSendingReply] = useState(false);
  const [savingNote, setSavingNote] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      listAllFeedback(),
      listMarketSurveyResponses(),
      getMarketSurveyInsights(),
    ])
      .then(([nextFeedback, nextResponses, nextInsights]) => {
        if (!active) return;
        setFeedback(nextFeedback);
        setResponses(nextResponses);
        setInsights(nextInsights);
        setError(null);
      })
      .catch((err) => {
        if (active) setError((err as Error).message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredFeedback = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return feedback.filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (categoryFilter !== "all" && item.category !== categoryFilter) return false;
      if (!needle) return true;
      return [
        item.subject,
        item.message,
        item.submitter_name,
        item.submitter_staff_id,
        item.submitter_email,
      ]
        .join(" ")
        .toLowerCase()
        .includes(needle);
    });
  }, [feedback, statusFilter, categoryFilter, search]);

  const openCount = feedback.filter((item) =>
    ["new", "reviewed", "planned", "in_progress"].includes(item.status),
  ).length;
  const resolvedCount = feedback.filter((item) =>
    ["resolved", "closed"].includes(item.status),
  ).length;

  function openFeedback(item: FeedbackRow) {
    setSelected(item);
    setStatusDraft(item.status);
    setReplyBody("");
    setInternalBody("");
  }

  function replaceFeedback(updated: FeedbackRow) {
    setFeedback((current) =>
      current.map((item) => (item.id === updated.id ? updated : item)),
    );
    setSelected(updated);
  }

  async function handleStatus() {
    if (!selected) return;
    setSavingStatus(true);
    try {
      const updated = await updateFeedbackStatus(selected.id, statusDraft);
      replaceFeedback(updated);
      toast.success("Status updated");
    } catch (err) {
      toast.error("Could not update status", {
        description: (err as Error).message,
      });
    } finally {
      setSavingStatus(false);
    }
  }

  async function handleReply() {
    if (!selected || !replyBody.trim()) return;
    setSendingReply(true);
    try {
      const updated = await addFeedbackReply(selected.id, {
        body: replyBody.trim(),
        is_internal: false,
      });
      replaceFeedback(updated);
      setReplyBody("");
      toast.success("Reply sent to the submitter");
    } catch (err) {
      toast.error("Could not send reply", {
        description: (err as Error).message,
      });
    } finally {
      setSendingReply(false);
    }
  }

  async function handleInternalNote() {
    if (!selected || !internalBody.trim()) return;
    setSavingNote(true);
    try {
      const updated = await addFeedbackReply(selected.id, {
        body: internalBody.trim(),
        is_internal: true,
      });
      replaceFeedback(updated);
      setInternalBody("");
      toast.success("Internal note saved");
    } catch (err) {
      toast.error("Could not save note", {
        description: (err as Error).message,
      });
    } finally {
      setSavingNote(false);
    }
  }

  function exportSurvey() {
    if (!responses.length) {
      toast.info("There are no survey responses to export.");
      return;
    }
    exportToCsv(
      `market-survey-${new Date().toISOString().slice(0, 10)}.csv`,
      responses.map((response) => ({
        Cooperative: response.cooperative_name,
        "Staff ID": response.staff_id,
        Member: response.member_name,
        Location: response.location,
        Abuja: response.is_abuja ? "Yes" : "No",
        "Would buy": MARKET_SURVEY_WOULD_BUY_LABELS[response.would_buy],
        "Vendor status": response.vendor_status
          ? MARKET_SURVEY_VENDOR_LABELS[response.vendor_status]
          : "Not answered",
        "Vendor offer": response.vendor_offer || "",
        Items: response.items.join("; "),
        Comment: response.comment,
        "Submitted at": format(new Date(response.created_at), "yyyy-MM-dd HH:mm"),
      })),
    );
  }

  return (
    <>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Feedback &amp; Insights</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Read and act on application feedback, and see what members say they would
            buy through the proposed cooperative-backed marketplace.
          </p>
        </div>

        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="w-max">
            <TabsTrigger value="feedback">Application feedback</TabsTrigger>
            <TabsTrigger value="survey">Market survey</TabsTrigger>
          </TabsList>

          <TabsContent value="feedback" className="mt-4 space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <Card>
                <CardContent className="flex items-center gap-3 p-4">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <Inbox className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-xs text-muted-foreground">All feedback</p>
                    <p className="text-xl font-bold">{feedback.length}</p>
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="flex items-center gap-3 p-4">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-500/10 text-amber-600">
                    <MessageSquare className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-xs text-muted-foreground">Open</p>
                    <p className="text-xl font-bold">{openCount}</p>
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="flex items-center gap-3 p-4">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600">
                    <Users className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-xs text-muted-foreground">Resolved / closed</p>
                    <p className="text-xl font-bold">{resolvedCount}</p>
                  </div>
                </CardContent>
              </Card>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="relative flex-1">
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search subject, message or submitter…"
                  className="pl-3"
                />
              </div>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[170px]">
                  <SelectValue placeholder="All statuses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  {FEEDBACK_STATUSES.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger className="w-[190px]">
                  <SelectValue placeholder="All categories" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All categories</SelectItem>
                  {FEEDBACK_CATEGORIES.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>From</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Subject</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Received</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredFeedback.map((item) => (
                    <TableRow
                      key={item.id}
                      className="cursor-pointer"
                      onClick={() => openFeedback(item)}
                    >
                      <TableCell>
                        <p className="text-sm font-medium">{item.submitter_name || "Unknown"}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {item.submitter_staff_id
                            ? `Staff ID ${item.submitter_staff_id}`
                            : item.submitter_email || item.portal}
                        </p>
                      </TableCell>
                      <TableCell className="text-sm">
                        {FEEDBACK_CATEGORY_LABELS[item.category]}
                      </TableCell>
                      <TableCell className="max-w-[300px]">
                        <p className="truncate text-sm font-medium">{item.subject}</p>
                        <p className="truncate text-[11px] text-muted-foreground">
                          {item.message}
                        </p>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={cn("text-[10px]", STATUS_CLASS[item.status])}
                        >
                          {FEEDBACK_STATUS_LABELS[item.status]}
                        </Badge>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {format(new Date(item.created_at), "dd MMM yyyy, HH:mm")}
                      </TableCell>
                    </TableRow>
                  ))}
                  {filteredFeedback.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={5} className="py-10 text-center text-sm text-muted-foreground">
                        No feedback matches these filters.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </TabsContent>

          <TabsContent value="survey" className="mt-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">
                Member-only survey for planning the separate cooperative-backed
                marketplace. Responses stay with this cooperative.
              </p>
              <Button variant="outline" size="sm" onClick={exportSurvey}>
                <Download className="mr-1.5 h-4 w-4" />
                Export CSV
              </Button>
            </div>

            {insights && (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
                <Card>
                  <CardContent className="p-4">
                    <p className="text-xs text-muted-foreground">Responses</p>
                    <p className="mt-1 text-2xl font-bold">{insights.total_responses}</p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {insights.total_items} item{insights.total_items === 1 ? "" : "s"} listed
                    </p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4">
                    <p className="text-xs text-muted-foreground">Would buy — Yes</p>
                    <p className="mt-1 text-2xl font-bold text-emerald-600">
                      {insights.would_buy.yes}
                    </p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Maybe {insights.would_buy.maybe} · No {insights.would_buy.no}
                    </p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4">
                    <p className="text-xs text-muted-foreground">Abuja</p>
                    <p className="mt-1 text-2xl font-bold">{insights.abuja.inside}</p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {insights.abuja.outside} outside Abuja
                    </p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4">
                    <p className="text-xs text-muted-foreground">Vendor interest</p>
                    <p className="mt-1 text-2xl font-bold text-amber-600">
                      {insights.vendors.interested}
                    </p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Own {insights.vendors.own_coop} · Other {insights.vendors.other_coops} · Both {insights.vendors.both}
                    </p>
                    <p className="mt-0.5 text-[10px] text-muted-foreground">
                      Not a vendor {insights.vendors.not_vendor} · Not answered {insights.vendors.not_answered}
                    </p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4">
                    <p className="text-xs text-muted-foreground">Cooperative scope</p>
                    <p className="mt-1 truncate text-sm font-semibold">
                      {insights.cooperative_name || "This cooperative"}
                    </p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Isolated survey view
                    </p>
                  </CardContent>
                </Card>
              </div>
            )}

            <div className="grid gap-4 xl:grid-cols-2">
              <Card>
                <CardContent className="p-4">
                  <div className="mb-3 flex items-center gap-2">
                    <Store className="h-4 w-4 text-primary" />
                    <h2 className="text-sm font-semibold">Most requested items</h2>
                  </div>
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Item</TableHead>
                          <TableHead className="text-right">Total</TableHead>
                          <TableHead className="text-right">Yes</TableHead>
                          <TableHead className="text-right">Maybe</TableHead>
                          <TableHead className="text-right">No</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {(insights?.top_items ?? []).map((item) => (
                          <TableRow key={item.item}>
                            <TableCell className="text-sm font-medium">{item.item}</TableCell>
                            <TableCell className="text-right text-sm">{item.total}</TableCell>
                            <TableCell className="text-right text-sm">{item.yes}</TableCell>
                            <TableCell className="text-right text-sm">{item.maybe}</TableCell>
                            <TableCell className="text-right text-sm">{item.no}</TableCell>
                          </TableRow>
                        ))}
                        {(insights?.top_items.length ?? 0) === 0 && (
                          <TableRow>
                            <TableCell colSpan={5} className="py-8 text-center text-sm text-muted-foreground">
                              No survey items yet.
                            </TableCell>
                          </TableRow>
                        )}
                      </TableBody>
                    </Table>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-4">
                  <div className="mb-3 flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-primary" />
                    <h2 className="text-sm font-semibold">Responses by location</h2>
                  </div>
                  {(insights?.locations.length ?? 0) === 0 ? (
                    <p className="py-8 text-center text-sm text-muted-foreground">
                      No survey responses yet.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {insights?.locations.map((location) => (
                        <div
                          key={location.location}
                          className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <MapPin className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                            <span className="truncate text-sm">{location.location}</span>
                            {location.is_abuja && (
                              <Badge variant="secondary" className="text-[10px]">
                                Abuja
                              </Badge>
                            )}
                          </div>
                          <span className="shrink-0 text-xs text-muted-foreground">
                            {location.responses} response{location.responses === 1 ? "" : "s"}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardContent className="p-4">
                <div className="mb-3 flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-primary" />
                  <h2 className="text-sm font-semibold">Member responses</h2>
                </div>
                {responses.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    No members have responded yet.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {responses.map((response) => (
                      <div key={response.id} className="rounded-lg border p-3">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold">{response.member_name || "Member"}</p>
                            <p className="text-[11px] text-muted-foreground">
                              {response.staff_id ? `Staff ID ${response.staff_id} · ` : ""}
                              {response.location || "Location not provided"}
                            </p>
                          </div>
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[10px]",
                              WOULD_BUY_CLASS[response.would_buy],
                            )}
                          >
                            Would buy: {MARKET_SURVEY_WOULD_BUY_LABELS[response.would_buy]}
                          </Badge>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {response.vendor_status && (
                            <Badge variant="outline" className="text-[10px]">
                              {MARKET_SURVEY_VENDOR_LABELS[response.vendor_status]}
                            </Badge>
                          )}
                          {response.items.map((item, index) => (
                            <Badge key={`${response.id}-${index}`} variant="secondary">
                              {item}
                            </Badge>
                          ))}
                        </div>
                        {response.vendor_status === "not_vendor" ? null : response.vendor_offer ? (
                          <p className="mt-2 text-xs text-muted-foreground">
                            Sells: {response.vendor_offer}
                          </p>
                        ) : null}
                        {response.comment && (
                          <p className="mt-2 whitespace-pre-wrap text-xs text-muted-foreground">
                            {response.comment}
                          </p>
                        )}
                        <p className="mt-2 text-[10px] text-muted-foreground">
                          {format(new Date(response.created_at), "dd MMM yyyy, HH:mm")}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {loading && (
          <div className="flex items-center justify-center py-8 text-sm text-muted-foreground">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Loading feedback…
          </div>
        )}
        {error && !loading && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
            {error}
          </div>
        )}
      </div>

      <Sheet open={!!selected} onOpenChange={(open) => { if (!open) setSelected(null); }}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
          {selected && (
            <>
              <SheetHeader>
                <SheetTitle className="pr-6">{selected.subject}</SheetTitle>
                <SheetDescription>
                  {FEEDBACK_CATEGORY_LABELS[selected.category]} ·{" "}
                  {format(new Date(selected.created_at), "dd MMM yyyy, HH:mm")}
                </SheetDescription>
              </SheetHeader>

              <div className="mt-4 space-y-4">
                <div className="rounded-lg border bg-muted/30 p-3 text-xs">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <p className="text-muted-foreground">Submitted by</p>
                      <p className="mt-0.5 break-words font-medium">
                        {selected.submitter_name || "Unknown"}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Portal</p>
                      <p className="mt-0.5 font-medium capitalize">{selected.portal}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Staff ID</p>
                      <p className="mt-0.5 font-medium">{selected.submitter_staff_id || "—"}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Email</p>
                      <p className="mt-0.5 break-words font-medium">{selected.submitter_email || "—"}</p>
                    </div>
                    <div className="col-span-2">
                      <p className="text-muted-foreground">Page</p>
                      <p className="mt-0.5 break-all font-mono text-[11px]">
                        {selected.page_path || "—"}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="whitespace-pre-wrap rounded-lg border p-4 text-sm">
                  {selected.message}
                </div>

                <div className="space-y-2">
                  <p className="text-sm font-semibold">Thread</p>
                  {selected.replies.length === 0 ? (
                    <p className="rounded-lg border border-dashed px-3 py-5 text-center text-xs text-muted-foreground">
                      No replies or internal notes yet.
                    </p>
                  ) : (
                    selected.replies.map((reply) => (
                      <div
                        key={reply.id}
                        className={cn(
                          "rounded-lg border p-3",
                          reply.is_internal && "border-amber-500/30 bg-amber-500/5",
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-medium">
                            {reply.author_name || "Super Admin"}
                          </p>
                          {reply.is_internal && (
                            <Badge variant="outline" className="text-[10px]">
                              Internal note
                            </Badge>
                          )}
                        </div>
                        <p className="mt-1 whitespace-pre-wrap text-sm">{reply.body}</p>
                        <p className="mt-1 text-[10px] text-muted-foreground">
                          {format(new Date(reply.created_at), "dd MMM yyyy, HH:mm")}
                        </p>
                      </div>
                    ))
                  )}
                </div>

                <div className="space-y-2 rounded-lg border p-3">
                  <Label className="text-xs">Status</Label>
                  <div className="flex gap-2">
                    <Select
                      value={statusDraft}
                      onValueChange={(value) => setStatusDraft(value as FeedbackStatus)}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {FEEDBACK_STATUSES.map((item) => (
                          <SelectItem key={item.value} value={item.value}>
                            {item.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button
                      variant="outline"
                      onClick={handleStatus}
                      disabled={savingStatus || statusDraft === selected.status}
                    >
                      {savingStatus ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save"}
                    </Button>
                  </div>
                </div>

                <div className="space-y-2 rounded-lg border p-3">
                  <Label htmlFor="feedback-reply" className="text-xs">
                    Reply to submitter
                  </Label>
                  <Textarea
                    id="feedback-reply"
                    value={replyBody}
                    onChange={(event) => setReplyBody(event.target.value)}
                    placeholder="Write a public reply…"
                    rows={3}
                  />
                  <Button onClick={handleReply} disabled={sendingReply || !replyBody.trim()}>
                    {sendingReply ? (
                      <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="mr-1.5 h-4 w-4" />
                    )}
                    Send reply
                  </Button>
                </div>

                <div className="space-y-2 rounded-lg border p-3">
                  <Label htmlFor="feedback-note" className="text-xs">
                    Internal note <span className="font-normal text-muted-foreground">(not visible to submitter)</span>
                  </Label>
                  <Textarea
                    id="feedback-note"
                    value={internalBody}
                    onChange={(event) => setInternalBody(event.target.value)}
                    placeholder="Working note for follow-up…"
                    rows={3}
                  />
                  <Button
                    variant="outline"
                    onClick={handleInternalNote}
                    disabled={savingNote || !internalBody.trim()}
                  >
                    {savingNote && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                    Add internal note
                  </Button>
                </div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}
