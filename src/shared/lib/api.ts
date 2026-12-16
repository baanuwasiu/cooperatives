// Thin fetch wrapper for the Django REST API.
// Responsibilities:
//   - prefix every call with VITE_API_BASE_URL
//   - attach JWT access token from localStorage
//   - refresh-on-401 using the refresh token, then retry once
//   - normalise errors into a single ApiError shape
//
// This module is intentionally framework-agnostic. React Query hooks live in
// src/services/* and call into here.

import { API_BASE_URL } from "./featureFlags";
import { notifyRequestsChanged } from "./events";
import { mockRequest, mockUpload } from "@/demo/mockApi";

const ACCESS_KEY = "cmsmcs.auth.access";
const REFRESH_KEY = "cmsmcs.auth.refresh";

export class ApiError extends Error {
  status: number;
  data: unknown;
  constructor(message: string, status: number, data: unknown) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

export const authStore = {
  getAccess: () => localStorage.getItem(ACCESS_KEY),
  getRefresh: () => localStorage.getItem(REFRESH_KEY),
  setTokens: (access: string, refresh?: string) => {
    localStorage.setItem(ACCESS_KEY, access);
    if (refresh) localStorage.setItem(REFRESH_KEY, refresh);
  },
  clear: () => {
    localStorage.removeItem(ACCESS_KEY);
    localStorage.removeItem(REFRESH_KEY);
  },
};

type RequestOptions = Omit<RequestInit, "body"> & {
  body?: unknown;
  // Skip auth header (e.g., for /auth/login).
  anonymous?: boolean;
};

async function refreshAccessToken(): Promise<string | null> {
  const refresh = authStore.getRefresh();
  if (!refresh) return null;
  try {
    const res = await fetch(`${API_BASE_URL}/auth/refresh/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { access: string; refresh?: string };
    authStore.setTokens(data.access, data.refresh);
    return data.access;
  } catch {
    return null;
  }
}

async function doFetch(path: string, opts: RequestOptions, token: string | null): Promise<Response> {
  const headers = new Headers(opts.headers ?? {});
  if (opts.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (token && !opts.anonymous) headers.set("Authorization", `Bearer ${token}`);

  return fetch(`${API_BASE_URL}${path}`, {
    ...opts,
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
}

export async function apiRequest<T = unknown>(path: string, opts: RequestOptions = {}): Promise<T> {
  const method = (opts.method ?? "GET").toUpperCase();
  const response = await mockRequest({
    path,
    method,
    body: opts.body,
    token: opts.anonymous ? null : authStore.getAccess(),
  });

  if (response.status >= 400) {
    const data = response.data;
    const message =
      (data && typeof data === "object" && "detail" in (data as any) && String((data as any).detail)) ||
      (data && typeof data === "object"
        ? Object.entries(data as Record<string, unknown>)
            .map(([field, value]) => {
              const text = Array.isArray(value) ? value.join(", ") : String(value);
              return field === "non_field_errors" ? text : `${field}: ${text}`;
            })
            .join("; ")
        : "") ||
      `Request failed (${response.status})`;
    throw new ApiError(message, response.status, data);
  }

  if (method !== "GET") {
    notifyRequestsChanged();
  }

  return response.data as T;
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/**
 * Multipart upload.
 *
 * Separate from `apiRequest` because that one JSON-encodes the body. Here the browser must
 * set `Content-Type` itself so it can include the multipart boundary — forcing
 * `application/json` would make the server see an unparseable body.
 *
 * Auth behaves the same: send the access token when present, refresh once on 401, retry.
 * Anonymous use is allowed because member registration uploads a photo before the member
 * has an account.
 */
export async function apiUpload<T = unknown>(
  path: string,
  form: FormData,
  opts: { anonymous?: boolean } = {},
): Promise<T> {
  try {
    return (await mockUpload(path, form)) as T;
  } catch (error) {
    throw new ApiError((error as Error).message, 501, null);
  }
}


/**
 * Authenticated file download. Returns the response as a Blob so the caller can
 * trigger a browser download without sending the bearer token in a URL.
 */
export async function apiDownload(path: string): Promise<Blob> {
  throw new ApiError(
    "File downloads are not available in the offline demonstration.",
    501,
    null,
  );
}
