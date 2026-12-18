import { apiRequest } from "@/shared/lib/api";

export type FeedbackCategory =
  | "general"
  | "suggestion"
  | "complaint"
  | "app_issue"
  | "other";

export type FeedbackStatus =
  | "new"
  | "reviewed"
  | "planned"
  | "in_progress"
  | "resolved"
  | "closed";

export type FeedbackPortal = "member" | "staff";

export type FeedbackReply = {
  id: string;
  body: string;
  is_internal: boolean;
  author_name: string;
  created_at: string;
};

export type FeedbackRow = {
  id: string;
  category: FeedbackCategory;
  subject: string;
  message: string;
  page_path: string;
  portal: FeedbackPortal;
  status: FeedbackStatus;
  cooperative_name: string;
  submitter_name: string;
  submitter_email: string;
  submitter_staff_id: string;
  created_at: string;
  updated_at: string;
  replies: FeedbackReply[];
};

export const FEEDBACK_CATEGORIES: { value: FeedbackCategory; label: string }[] = [
  { value: "general", label: "General feedback" },
  { value: "suggestion", label: "Suggestion" },
  { value: "complaint", label: "Complaint" },
  { value: "app_issue", label: "Application issue" },
  { value: "other", label: "Other" },
];

export const FEEDBACK_CATEGORY_LABELS: Record<FeedbackCategory, string> =
  FEEDBACK_CATEGORIES.reduce(
    (acc, item) => ({ ...acc, [item.value]: item.label }),
    {} as Record<FeedbackCategory, string>,
  );

export const FEEDBACK_STATUSES: { value: FeedbackStatus; label: string }[] = [
  { value: "new", label: "New" },
  { value: "reviewed", label: "Reviewed" },
  { value: "planned", label: "Planned" },
  { value: "in_progress", label: "In progress" },
  { value: "resolved", label: "Resolved" },
  { value: "closed", label: "Closed" },
];

export const FEEDBACK_STATUS_LABELS: Record<FeedbackStatus, string> =
  FEEDBACK_STATUSES.reduce(
    (acc, item) => ({ ...acc, [item.value]: item.label }),
    {} as Record<FeedbackStatus, string>,
  );

export type SubmitFeedbackInput = {
  category: FeedbackCategory;
  subject: string;
  message: string;
  page_path: string;
  portal: FeedbackPortal;
};

export async function listMyFeedback(): Promise<FeedbackRow[]> {
  return apiRequest<FeedbackRow[]>("/v1/feedback/?mine=1");
}

/** Super Admin inbox: every feedback case for this cooperative. */
export async function listAllFeedback(): Promise<FeedbackRow[]> {
  return apiRequest<FeedbackRow[]>("/v1/feedback/");
}

export async function submitFeedback(
  input: SubmitFeedbackInput,
): Promise<FeedbackRow> {
  return apiRequest<FeedbackRow>("/v1/feedback/", {
    method: "POST",
    body: input,
  });
}

export async function updateFeedbackStatus(
  feedbackId: string,
  status: FeedbackStatus,
): Promise<FeedbackRow> {
  return apiRequest<FeedbackRow>(`/v1/feedback/${feedbackId}/`, {
    method: "PATCH",
    body: { status },
  });
}

export async function addFeedbackReply(
  feedbackId: string,
  input: { body: string; is_internal: boolean },
): Promise<FeedbackRow> {
  return apiRequest<FeedbackRow>(`/v1/feedback/${feedbackId}/replies/`, {
    method: "POST",
    body: input,
  });
}

export type MarketSurveyWouldBuy = "yes" | "maybe" | "no";

export type MarketSurveyVendorStatus =
  | "not_vendor"
  | "own_coop"
  | "other_coops"
  | "both"
  | "not_interested";

export type MarketSurveyMember = {
  staff_id: string;
  name: string;
  location: string;
  is_abuja: boolean;
};

export type MarketSurveyResponse = {
  id: string;
  member_name: string;
  staff_id: string;
  location: string;
  is_abuja: boolean;
  cooperative_name: string;
  would_buy: MarketSurveyWouldBuy;
  would_buy_display: string;
  vendor_status: MarketSurveyVendorStatus | "";
  vendor_status_display: string;
  vendor_offer: string;
  comment: string;
  items: string[];
  created_at: string;
  updated_at: string;
};

export type MarketSurveyState = {
  cooperative_name: string;
  member: MarketSurveyMember;
  response: MarketSurveyResponse | null;
};

export type MarketSurveySubmission = {
  items: string[];
  would_buy: MarketSurveyWouldBuy;
  vendor_status: MarketSurveyVendorStatus;
  vendor_offer?: string;
  comment?: string;
};

export const MARKET_SURVEY_WOULD_BUY_LABELS: Record<
  MarketSurveyWouldBuy,
  string
> = {
  yes: "Yes",
  maybe: "Maybe",
  no: "No",
};

export const MARKET_SURVEY_VENDOR_STATUSES: {
  value: MarketSurveyVendorStatus;
  label: string;
}[] = [
  { value: "not_vendor", label: "I am not a vendor" },
  { value: "own_coop", label: "Yes — my cooperative's members" },
  { value: "other_coops", label: "Yes — other cooperatives' members" },
  { value: "both", label: "Yes — both" },
  { value: "not_interested", label: "I am a vendor, but not interested" },
];

export const MARKET_SURVEY_VENDOR_LABELS: Record<
  MarketSurveyVendorStatus,
  string
> = MARKET_SURVEY_VENDOR_STATUSES.reduce(
  (acc, item) => ({ ...acc, [item.value]: item.label }),
  {} as Record<MarketSurveyVendorStatus, string>,
);

export async function getMarketSurveyState(): Promise<MarketSurveyState> {
  return apiRequest<MarketSurveyState>("/v1/market-survey/");
}

export async function submitMarketSurvey(
  input: MarketSurveySubmission,
): Promise<MarketSurveyState> {
  return apiRequest<MarketSurveyState>("/v1/market-survey/", {
    method: "POST",
    body: input,
  });
}

export async function listMarketSurveyResponses(): Promise<
  MarketSurveyResponse[]
> {
  return apiRequest<MarketSurveyResponse[]>("/v1/market-survey/responses/");
}

export type MarketSurveyItemInsight = {
  item: string;
  total: number;
  yes: number;
  maybe: number;
  no: number;
};

export type MarketSurveyLocationInsight = {
  location: string;
  is_abuja: boolean;
  responses: number;
  items: number;
};

export type MarketSurveyInsight = {
  cooperative_name: string;
  total_responses: number;
  total_items: number;
  would_buy: {
    yes: number;
    maybe: number;
    no: number;
  };
  vendors: {
    interested: number;
    not_vendor: number;
    own_coop: number;
    other_coops: number;
    both: number;
    not_interested: number;
    not_answered: number;
  };
  abuja: {
    inside: number;
    outside: number;
  };
  top_items: MarketSurveyItemInsight[];
  locations: MarketSurveyLocationInsight[];
};

export async function getMarketSurveyInsights(): Promise<MarketSurveyInsight> {
  return apiRequest<MarketSurveyInsight>("/v1/market-survey/insights/");
}
