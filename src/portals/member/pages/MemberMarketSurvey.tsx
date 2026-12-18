import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Plus,
  Store,
  X,
} from "lucide-react";

import { Button } from "@/shared/ui/button";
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
  getMarketSurveyState,
  MARKET_SURVEY_VENDOR_LABELS,
  MARKET_SURVEY_VENDOR_STATUSES,
  MARKET_SURVEY_WOULD_BUY_LABELS,
  submitMarketSurvey,
  type MarketSurveyState,
  type MarketSurveyVendorStatus,
  type MarketSurveyWouldBuy,
} from "@/shared/services/feedback";
import { cn } from "@/shared/lib/utils";

const MAX_ITEMS = 5;

export default function MemberMarketSurvey() {
  const navigate = useNavigate();
  const [state, setState] = useState<MarketSurveyState | null>(null);
  const [items, setItems] = useState<string[]>([""]);
  const [wouldBuy, setWouldBuy] = useState<MarketSurveyWouldBuy | "">("");
  const [vendorStatus, setVendorStatus] = useState<MarketSurveyVendorStatus | "">("");
  const [vendorOffer, setVendorOffer] = useState("");
  const [comment, setComment] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    getMarketSurveyState()
      .then((next) => {
        if (!active) return;
        setState(next);
        if (next.response) {
          setItems(next.response.items.length ? next.response.items : [""]);
          setWouldBuy(next.response.would_buy);
          setVendorStatus(next.response.vendor_status ?? "");
          setVendorOffer(next.response.vendor_offer ?? "");
          setComment(next.response.comment ?? "");
        }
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

  const hasResponse = !!state?.response;
  const isVendorInterested =
    vendorStatus === "own_coop" ||
    vendorStatus === "other_coops" ||
    vendorStatus === "both";

  function setItem(index: number, value: string) {
    setItems((current) =>
      current.map((item, itemIndex) => (itemIndex === index ? value : item)),
    );
  }

  function addItem() {
    if (items.length < MAX_ITEMS) setItems((current) => [...current, ""]);
  }

  function removeItem(index: number) {
    setItems((current) =>
      current.length === 1
        ? [""]
        : current.filter((_, itemIndex) => itemIndex !== index),
    );
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const cleanedItems = items.map((item) => item.trim()).filter(Boolean);
    if (cleanedItems.length === 0) {
      toast.error("Add at least one item first.");
      return;
    }
    if (!wouldBuy) {
      toast.error("Tell us whether you would have bought the item(s).");
      return;
    }
    if (!vendorStatus) {
      toast.error("Tell us whether you are a vendor or business owner.");
      return;
    }

    setSubmitting(true);
    try {
      const next = await submitMarketSurvey({
        items: cleanedItems,
        would_buy: wouldBuy,
        vendor_status: vendorStatus,
        vendor_offer: isVendorInterested ? vendorOffer.trim() : "",
        comment: comment.trim(),
      });
      setState(next);
      setItems(next.response?.items.length ? next.response.items : cleanedItems);
      toast.success(hasResponse ? "Your response was updated" : "Thank you for your response");
    } catch (err) {
      toast.error("Could not save your response", {
        description: (err as Error).message,
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="p-4 md:p-6 max-w-2xl mx-auto space-y-4">
      <Button
        variant="ghost"
        size="sm"
        className="-ml-2 text-muted-foreground"
        onClick={() => navigate("/members/dashboard")}
      >
        <ArrowLeft className="mr-1 h-4 w-4" />
        Back to Home
      </Button>

      {loading ? (
        <div className="flex items-center justify-center py-16 text-sm text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Loading survey…
        </div>
      ) : error ? (
        <Card>
          <CardContent className="p-6 text-center">
            <p className="text-sm font-medium">Market survey unavailable</p>
            <p className="mt-1 text-sm text-muted-foreground">{error}</p>
          </CardContent>
        </Card>
      ) : state ? (
        <>
          <div className="rounded-2xl bg-nav text-nav-foreground p-5">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-nav-hover">
                <Store className="h-5 w-5" />
              </span>
              <div>
                <h1 className="text-lg font-semibold">Market Survey</h1>
                <p className="text-xs opacity-70">
                  Two buying questions + a vendor option
                </p>
              </div>
            </div>
            <p className="mt-4 text-sm leading-6 opacity-85">
              We are exploring a local marketplace that would connect members with
              vendors in their area, with purchases backed by the cooperative&apos;s
              credit. This is not a purchase request and does not affect your account.
            </p>
          </div>

          <Card className="border-primary/20 bg-primary/5">
            <CardContent className="p-4 text-sm">
              <p className="font-medium text-foreground">
                All members are being asked, including those in Abuja.
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Your location is taken from your member profile:{" "}
                <span className="font-medium text-foreground">
                  {state.member.location || "Not provided"}
                </span>
                {state.member.is_abuja ? " (Abuja)" : ""}. You can update it in your Profile.
              </p>
            </CardContent>
          </Card>

          {hasResponse && (
            <Card className="border-emerald-500/30 bg-emerald-500/5">
              <CardContent className="flex items-start gap-2 p-4 text-sm">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <div>
                  <p className="font-medium">Your response is recorded.</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    You can update it below at any time.
                  </p>
                </div>
              </CardContent>
            </Card>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <Card>
              <CardContent className="space-y-4 p-5">
                <div>
                  <h2 className="text-base font-semibold">
                    1. What would you have bought?
                  </h2>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    List the item or items you would have bought if they had been
                    available or accessible to you.
                  </p>
                </div>

                <div className="space-y-2">
                  {items.map((item, index) => (
                    <div key={index} className="flex items-center gap-2">
                      <Input
                        value={item}
                        onChange={(event) => setItem(index, event.target.value)}
                        placeholder={
                          index === 0
                            ? "e.g. Rice, laptop, solar panel"
                            : "Another item"
                        }
                        maxLength={200}
                        autoFocus={index === 0}
                      />
                      {items.length > 1 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => removeItem(index)}
                          aria-label="Remove item"
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  ))}
                </div>

                {items.length < MAX_ITEMS && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={addItem}
                  >
                    <Plus className="mr-1 h-4 w-4" />
                    Add another item
                  </Button>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardContent className="space-y-4 p-5">
                <div>
                  <h2 className="text-base font-semibold">
                    2. Would you have bought it?
                  </h2>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    If the item(s) were available through the proposed local
                    marketplace with your cooperative&apos;s credit backing,
                    would you have bought them?
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {(["yes", "maybe", "no"] as MarketSurveyWouldBuy[]).map(
                    (choice) => (
                      <button
                        key={choice}
                        type="button"
                        aria-pressed={wouldBuy === choice}
                        onClick={() => setWouldBuy(choice)}
                        className={cn(
                          "rounded-xl border px-3 py-3 text-sm font-semibold transition-colors",
                          wouldBuy === choice
                            ? "border-primary bg-primary text-primary-foreground"
                            : "bg-background text-foreground hover:border-primary/40 hover:bg-muted",
                        )}
                      >
                        {MARKET_SURVEY_WOULD_BUY_LABELS[choice]}
                      </button>
                    ),
                  )}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="space-y-4 p-5">
                <div>
                  <h2 className="text-base font-semibold">
                    3. Are you also a vendor or business owner?
                  </h2>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    Members can also sell through the proposed marketplace. If you
                    have goods or services to sell, tell us if you would like to
                    sell to cooperative members on a credit-backed basis.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="market-survey-vendor-status">
                    Vendor option
                  </Label>
                  <Select
                    value={vendorStatus}
                    onValueChange={(value) =>
                      setVendorStatus(value as MarketSurveyVendorStatus)
                    }
                  >
                    <SelectTrigger id="market-survey-vendor-status">
                      <SelectValue placeholder="Select an option" />
                    </SelectTrigger>
                    <SelectContent>
                      {MARKET_SURVEY_VENDOR_STATUSES.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {isVendorInterested && (
                  <div className="space-y-2">
                    <Label
                      htmlFor="market-survey-vendor-offer"
                      className="text-sm font-medium"
                    >
                      What do you sell?{" "}
                      <span className="font-normal text-muted-foreground">
                        (optional)
                      </span>
                    </Label>
                    <Textarea
                      id="market-survey-vendor-offer"
                      value={vendorOffer}
                      onChange={(event) => setVendorOffer(event.target.value)}
                      placeholder="e.g. solar panels, groceries, tailoring, transport"
                      rows={3}
                      maxLength={1000}
                    />
                  </div>
                )}

                {vendorStatus && (
                  <p className="text-[11px] text-muted-foreground">
                    Selected: {MARKET_SURVEY_VENDOR_LABELS[vendorStatus]}
                  </p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardContent className="space-y-2 p-5">
                <Label htmlFor="market-survey-comment" className="text-sm font-medium">
                  Anything else? <span className="font-normal text-muted-foreground">(optional)</span>
                </Label>
                <Textarea
                  id="market-survey-comment"
                  value={comment}
                  onChange={(event) => setComment(event.target.value)}
                  placeholder="For example: the local market I use, or a delivery preference"
                  rows={4}
                  maxLength={2000}
                />
              </CardContent>
            </Card>

            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Saving…
                </>
              ) : hasResponse ? (
                "Update response"
              ) : (
                "Submit response"
              )}
            </Button>

            <p className="px-2 text-center text-[11px] leading-4 text-muted-foreground">
              This survey is for planning. It does not create an order, change your
              account, or commit you to a purchase.
            </p>
          </form>
        </>
      ) : null}
    </div>
  );
}
