import { supabase } from "@/shared/integrations/supabase/client";

export type RequestTypeKey =
  | "loan"
  | "direct-purchase"
  | "credit-sales"
  | "withdrawal"
  | "direct-deposit"
  | "savings-recovery";

export const REQUEST_TYPE_LABELS: Record<RequestTypeKey, string> = {
  loan: "Loan Requests",
  "direct-purchase": "Direct Purchase Requests",
  "credit-sales": "Credit Purchase Requests",
  withdrawal: "Savings Withdrawal Requests",
  "direct-deposit": "Direct Deposit Notifications",
  "savings-recovery": "Savings Mandate Change Requests",
};

export const REQUEST_TYPE_KEYS = Object.keys(REQUEST_TYPE_LABELS) as RequestTypeKey[];

export type RequestAvailability = {
  /** Master switch — when false every member request is closed. */
  enabled: boolean;
  /** Message shown to members when a request is unavailable. */
  message: string;
  types: Record<RequestTypeKey, boolean>;
};

export const DEFAULT_REQUEST_AVAILABILITY: RequestAvailability = {
  enabled: true,
  message:
    "This service is temporarily unavailable while we carry out maintenance. Please try again later or contact the secretariat.",
  types: REQUEST_TYPE_KEYS.reduce(
    (acc, k) => ({ ...acc, [k]: true }),
    {} as Record<RequestTypeKey, boolean>
  ),
};

function normalise(raw: any): RequestAvailability {
  if (!raw || typeof raw !== "object") return DEFAULT_REQUEST_AVAILABILITY;
  return {
    enabled: raw.enabled !== false,
    message: typeof raw.message === "string" && raw.message.trim()
      ? raw.message
      : DEFAULT_REQUEST_AVAILABILITY.message,
    types: REQUEST_TYPE_KEYS.reduce(
      (acc, k) => ({ ...acc, [k]: raw?.types?.[k] !== false }),
      {} as Record<RequestTypeKey, boolean>
    ),
  };
}

/** Reads the availability config. Falls back to "everything open" if unset. */
export async function getRequestAvailability(): Promise<RequestAvailability> {
  const { data, error } = await (supabase.from("app_settings") as any)
    .select("request_availability")
    .eq("singleton", true)
    .maybeSingle();
  if (error) {
    console.warn("[requestAvailability] read failed", error.message);
    return DEFAULT_REQUEST_AVAILABILITY;
  }
  return normalise((data as any)?.request_availability);
}

export async function saveRequestAvailability(value: RequestAvailability): Promise<void> {
  const { error } = await (supabase.from("app_settings") as any)
    .update({ request_availability: value })
    .eq("singleton", true);
  if (error) throw error;
}

export function isRequestOpen(cfg: RequestAvailability, key: RequestTypeKey): boolean {
  return cfg.enabled && cfg.types[key] !== false;
}

/** Throws a user-facing error when the given request type is closed. */
export async function assertRequestOpen(key: RequestTypeKey): Promise<void> {
  const cfg = await getRequestAvailability();
  if (!isRequestOpen(cfg, key)) throw new Error(cfg.message);
}
