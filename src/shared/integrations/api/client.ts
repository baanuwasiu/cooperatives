// Supabase-shaped client backed by the Django REST API.
//
// WHY THIS SHAPE
//   202 service functions across 30 files were written against Supabase's query
//   builder: `.from("accounts").select("*").eq("member_id", id).order("code")`.
//   Rewriting all of them would break the SPA until every module was done. This
//   adapter keeps those call shapes and translates them to HTTP, so the migration is
//   "swap the client" rather than "rewrite the app".
//
//   src/integrations/supabase/client.ts now just re-exports `supabase` from here, so
//   the 30 importing files need no edit at all.
//
// SUPPORTED
//   .from(t).select / .insert / .update / .delete / .upsert
//   .eq .neq .gt .gte .lt .lte .in .is .like .ilike .not
//   .order .limit .range
//   .single() .maybeSingle()
//   .rpc(name, args)                 -> POST /api/v1/<rpc>/  (see RPC_ROUTES)
//   .auth.*                          -> /api/auth/*
//   .functions.invoke(name, {body})  -> mapped action endpoint
//
// NOT SUPPORTED — these throw immediately with a clear message rather than silently
// returning wrong data:
//   .or(...)                         nested PostgREST OR groups
//   select("*, other(...)")          embedded joins (21 call sites; port individually)
//   .storage.*                       media stays on Supabase during the transition
//
// ERRORS DO NOT THROW
//   Supabase resolves `{data, error}`; the 202 functions all do `if (error) throw`.
//   Matching that is what keeps them working unchanged.

import { API_BASE_URL } from "@/shared/lib/featureFlags";
import { ApiError, apiRequest, authStore } from "@/shared/lib/api";

const API_PREFIX = "/v1";
const AUTH_PREFIX = "/auth";

// How many rows a single update/delete may span. Mirrors `bulk_max_rows` in
// api/bulk.py; keep the two in step.
const MAX_BULK_ROWS = 5000;

// Ceiling for an unpaged list read. DRF returns 50 rows per page and the adapter walks
// `next` links until this many rows have been collected.
const MAX_LIST_ROWS = 2000;

/**
 * Turn an absolute `next` URL from DRF into a path relative to API_BASE_URL, because
 * `apiRequest` prepends the base.
 */
function toApiPath(url: string): string {
  try {
    const next = new URL(url);
    const base = new URL(API_BASE_URL);
    if (next.origin === base.origin && next.pathname.startsWith(base.pathname)) {
      return next.pathname.slice(base.pathname.length) + next.search;
    }
    return next.pathname + next.search;
  } catch {
    return url;
  }
}

// Tables whose primary key is not `id`. `ledger_type_map` is keyed by its natural key,
// so resolving a row by `id` there would return nothing.
const TABLE_PK: Record<string, string> = {
  ledger_type_map: "ledger_type",
};

// Table -> REST path. ONE place to fix if your router basenames differ.
// Default convention: underscores become hyphens, matching DRF router defaults.
const TABLE_ROUTES: Record<string, string> = {
  members: "members",
  user_roles: "user-roles",
  deduction_instructions: "deduction-instructions",
  account_categories: "account-categories",
  account_subcategories: "account-subcategories",
  accounts: "accounts",
  ledger_type_map: "ledger-type-maps",
  app_settings: "app-settings",
  member_opening_balances: "member-opening-balances",
  journal_entries: "journal-entries",
  journal_lines: "journal-lines",
  requests: "requests",
  loans: "loans",
  loan_types: "loan-types",
  loan_guarantors: "loan-guarantors",
  payments: "payments",
  products: "products",
  suppliers: "suppliers",
  sales: "sales",
  sale_items: "sale-items",
  recovery_batches: "recovery-batches",
  recovery_lines: "recovery-lines",
  recovery_unmatched: "recovery-unmatched",
  banks: "banks",
  activity_log: "activity-log",
};

// Postgres RPCs -> Django service endpoints.
const RPC_ROUTES: Record<string, string> = {
  provision_member_accounts: "members/provision-accounts",
  link_member_to_auth_user: "members/link-login",
};

/**
 * Supabase edge functions -> Django endpoints.
 *
 * These are the only `functions.invoke` names the app uses. Each needs a real
 * route on the backend; unmapped names fall through to `actions/<name>/` which almost
 * certainly does not exist, so an unlisted call fails with a clear 404 rather than
 * silently doing nothing.
 */
const FUNCTION_ROUTES: Record<string, string> = {
  // Public: files a Pending reset request after verifying Staff ID + telephone.
  "member-password-reset": "password-resets/",
  // Public: a member submits their own registration.
  "submit-registration": "registrations/",
  // Claiming a seeded member row on first login.
  "claim-seeded-member": "members/claim/",
  "record-member-opening-balances": "members/migration-opening/",
  // Admin-only user administration.
  "create-external-auditor": "users/external-auditors/",
  "create-member-auth-user": "users/create-member/",
  "delete-member-auth-user": "users/delete/",
};

type Filter = [string, string, unknown];
type Result<T> = { data: T; error: ApiError | null; count?: number | null };

const OP_MAP: Record<string, string> = {
  eq: "eq",
  neq: "neq",
  gt: "gt",
  gte: "gte",
  lt: "lt",
  lte: "lte",
  in: "in",
  is: "is",
  like: "like",
  ilike: "ilike",
};

function routeFor(table: string): string {
  const route = TABLE_ROUTES[table];
  if (!route) {
    throw new Error(
      `api adapter: no route mapped for table "${table}". Add it to TABLE_ROUTES.`,
    );
  }
  return `${API_PREFIX}/${route}`;
}

function encodeFilter([field, op, value]: Filter): string {
  if (op === "in") {
    const list = (value as unknown[]).map((v) => String(v)).join(",");
    return `${encodeURIComponent(field)}=in.(${encodeURIComponent(list)})`;
  }
  if (op === "is") {
    const literal = value === null ? "null" : String(value);
    return `${encodeURIComponent(field)}=is.${literal}`;
  }
  return `${encodeURIComponent(field)}=${op}.${encodeURIComponent(String(value))}`;
}

/** DRF paginated envelope → {rows, count}. */
function unwrap<T>(payload: unknown): { rows: T[]; count: number | null } {
  if (Array.isArray(payload)) return { rows: payload as T[], count: payload.length };
  if (payload && typeof payload === "object" && "results" in (payload as any)) {
    const p = payload as { results: T[]; count?: number };
    return { rows: p.results ?? [], count: p.count ?? null };
  }
  return { rows: payload == null ? [] : [payload as T], count: null };
}

class QueryBuilder<T = any> implements PromiseLike<Result<T>> {
  private table: string;
  private filters: Filter[] = [];
  private orderSpec: string[] = [];
  private limitN?: number;
  private offsetN?: number;
  private intent: "select" | "insert" | "update" | "delete" | "upsert" = "select";
  private payload?: unknown;
  private conflictKey?: string;
  private wantsSingle = false;
  private wantsMaybeSingle = false;
  private wantsCount = false;
  private wantsHead = false;

  constructor(table: string) {
    this.table = table;
  }

  // ── writes ───────────────────────────────────────────────────────────────

  insert(values: unknown): this {
    this.intent = "insert";
    this.payload = values;
    return this;
  }

  update(values: unknown): this {
    this.intent = "update";
    this.payload = values;
    return this;
  }

  upsert(values: unknown, opts?: { onConflict?: string }): this {
    this.intent = "upsert";
    this.payload = values;
    this.conflictKey = opts?.onConflict;
    return this;
  }

  delete(): this {
    this.intent = "delete";
    return this;
  }

  select(columns?: string, opts?: { count?: "exact"; head?: boolean }): this {
    if (columns && /\(\s*[^)]*\)/.test(columns)) {
      throw new Error(
        'api adapter: embedded joins such as select("*, members(...)") are not ' +
          "supported. Port this call site to an explicit endpoint.",
      );
    }
    if (opts?.count === "exact") this.wantsCount = true;
    if (opts?.head) this.wantsHead = true;
    return this;
  }

  // ── filters ──────────────────────────────────────────────────────────────

  private add(field: string, op: string, value: unknown): this {
    this.filters.push([field, op, value]);
    return this;
  }

  eq(field: string, value: unknown) { return this.add(field, "eq", value); }
  neq(field: string, value: unknown) { return this.add(field, "neq", value); }
  gt(field: string, value: unknown) { return this.add(field, "gt", value); }
  gte(field: string, value: unknown) { return this.add(field, "gte", value); }
  lt(field: string, value: unknown) { return this.add(field, "lt", value); }
  lte(field: string, value: unknown) { return this.add(field, "lte", value); }
  like(field: string, value: unknown) { return this.add(field, "like", value); }
  ilike(field: string, value: unknown) { return this.add(field, "ilike", value); }

  in(field: string, values: unknown[]) { return this.add(field, "in", values); }

  is(field: string, value: null | boolean) { return this.add(field, "is", value); }

  not(field: string, op: string, value: unknown): this {
    const mapped = OP_MAP[op];
    if (!mapped) throw new Error(`api adapter: unsupported .not() operator "${op}".`);
    return this.add(field, `not.${mapped}`, value);
  }

  filter(field: string, op: string, value: unknown): this {
    const mapped = OP_MAP[op];
    if (!mapped) throw new Error(`api adapter: unsupported .filter() operator "${op}".`);
    return this.add(field, mapped, value);
  }

  or(): this {
    throw new Error(
      "api adapter: .or() (nested OR groups) is not supported. Port this call site.",
    );
  }

  order(column: string, opts?: { ascending?: boolean }): this {
    this.orderSpec.push(`${column}.${opts?.ascending === false ? "desc" : "asc"}`);
    return this;
  }

  limit(n: number): this {
    this.limitN = n;
    return this;
  }

  range(from: number, to: number): this {
    this.offsetN = from;
    this.limitN = to - from + 1;
    return this;
  }

  single(): this {
    this.wantsSingle = true;
    return this;
  }

  maybeSingle(): this {
    this.wantsMaybeSingle = true;
    return this;
  }

  // ── execution ────────────────────────────────────────────────────────────

  private queryString(): string {
    const parts: string[] = this.filters.map(encodeFilter);
    if (this.orderSpec.length) parts.push(`order=${this.orderSpec.join(",")}`);
    if (this.limitN !== undefined) parts.push(`limit=${this.limitN}`);
    if (this.offsetN !== undefined) parts.push(`offset=${this.offsetN}`);
    if (this.wantsCount) parts.push("count=exact");
    return parts.length ? `?${parts.join("&")}` : "";
  }

  /**
   * Fetch every page of a list.
   *
   * DRF paginates every list at `PAGE_SIZE` (50 in this project) and returns the rest
   * behind an absolute `next` URL. The first version of this adapter read only
   * `results` and ignored `next`, so EVERY list silently truncated at 50 rows — the
   * chart of accounts, journal lines, members, everything. It looked like data was
   * missing or queries were wrong rather than paginated.
   *
   * `cap` bounds the work: a caller asking for a specific range does not need the whole
   * table, and an accidental unbounded read should not walk ten thousand rows.
   */
  private async fetchPages<Row = T>(
    query: string,
    cap: number,
  ): Promise<{ rows: Row[]; count: number | null }> {
    // Ask for large pages. The server default is 50 rows, which is right for a screen
    // but means a chart reset touching 5,000 journal lines takes 100 sequential
    // requests. `page_size` lifts it to 500 for this walk; DRF's `next` link preserves
    // the parameter, so every page keeps the larger size.
    const paged = cap > 50
      ? `${query ? `${query}&` : "?"}page_size=${Math.min(cap, 500)}`
      : query;

    const payload = await apiRequest<unknown>(`${routeFor(this.table)}/${paged}`);
    let { rows, count } = unwrap<Row>(payload);
    let next = (payload as { next?: string | null })?.next ?? null;

    while (next && rows.length < cap) {
      const page = await apiRequest<unknown>(toApiPath(next));
      const parsed = unwrap<Row>(page);
      rows = rows.concat(parsed.rows);
      next = (page as { next?: string | null })?.next ?? null;
    }

    if (rows.length > cap) rows = rows.slice(0, cap);
    return { rows, count };
  }

  private async run(): Promise<Result<T>> {
    const base = routeFor(this.table);

    try {
      if (this.intent === "select") {
        // A `head` request only needs the row count, which every page envelope carries.
        // Fetching one row keeps the response small while still returning `count`.
        if (this.wantsHead) {
          const qs = this.queryString();
          const payload = await apiRequest<unknown>(
            `${base}/${qs ? `${qs}&limit=1` : "?limit=1"}`,
          );
          return { data: null as T, error: null, count: unwrap<T>(payload).count };
        }

        const cap = this.limitN !== undefined
          ? Math.max(this.limitN + (this.offsetN ?? 0), 1)
          : MAX_LIST_ROWS;

        const { rows, count } = await this.fetchPages(this.queryString(), cap);

        // Apply range locally: the server accepts `limit`/`offset` but they are consumed
        // by paging, so slicing here keeps .limit()/.range() semantics exact.
        const start = this.offsetN ?? 0;
        const sliced = this.limitN !== undefined
          ? rows.slice(start, start + this.limitN)
          : rows.slice(start);

        return this.narrow(sliced, count);
      }

      if (this.intent === "insert") {
        const payload = await apiRequest<unknown>(`${base}/`, {
          method: "POST",
          body: this.payload,
        });
        const { rows, count } = unwrap<T>(payload);
        return this.narrow(rows, count);
      }

      if (this.intent === "update") {
        const targets = await this.resolveTargets();
        if (targets.length === 0) return { data: null as T, error: null };

        // One row: address it directly, which returns the object the caller expects.
        if (targets.length === 1) {
          const payload = await apiRequest<unknown>(`${base}/${targets[0]}/`, {
            method: "PATCH",
            body: this.payload,
          });
          const { rows, count } = unwrap<T>(payload);
          return this.narrow(rows, count);
        }

        // Many rows: set-based, matching Supabase. Updating one row at a time here
        // would silently leave the rest untouched.
        await apiRequest<unknown>(`${base}/bulk-update/`, {
          method: "POST",
          body: { ids: targets, values: this.payload },
        });
        return { data: null as T, error: null };
      }

      if (this.intent === "delete") {
        const targets = await this.resolveTargets();
        if (targets.length === 0) return { data: null as T, error: null };

        if (targets.length === 1) {
          await apiRequest<unknown>(`${base}/${targets[0]}/`, { method: "DELETE" });
          return { data: null as T, error: null };
        }

        await apiRequest<unknown>(`${base}/bulk-delete/`, {
          method: "POST",
          body: { ids: targets },
        });
        return { data: null as T, error: null };
      }

      // upsert: update by conflict key if a row exists, else create.
      const target = await this.resolveUpsertTarget();
      if (target) {
        const payload = await apiRequest<unknown>(`${base}/${target}/`, {
          method: "PATCH",
          body: this.payload,
        });
        const { rows, count } = unwrap<T>(payload);
        return this.narrow(rows, count);
      }
      const payload = await apiRequest<unknown>(`${base}/`, {
        method: "POST",
        body: this.payload,
      });
      const { rows, count } = unwrap<T>(payload);
      return this.narrow(rows, count);
    } catch (err) {
      return { data: null as T, error: err as ApiError };
    }
  }

  /**
   * Resolve an upsert's existing row.
   *
   * Two key shapes exist. Most tables use a surrogate `id`, but `ledger_type_map` is
   * keyed by its natural primary key `ledger_type` and has NO `id` column — the only
   * two `.upsert()` call sites in the app target exactly that table. So the row's
   * `id` is preferred and the conflict value is the fallback.
   */
  private async resolveUpsertTarget(): Promise<string | null> {
    if (!this.conflictKey) return null;
    const match = this.filters.find(([f]) => f === this.conflictKey);
    if (!match) return null;

    const payload = await apiRequest<unknown>(
      `${routeFor(this.table)}/?${encodeFilter(match)}&limit=1`,
    );
    const { rows } = unwrap<Record<string, unknown>>(payload);
    if (!rows.length) return null;

    const row = rows[0];
    return String(row.id ?? row[this.conflictKey] ?? match[2]);
  }

  /**
   * Primary key values matching the current filters.
   *
   * Update/delete need addresses, and filters are not addresses. Returns ALL matches,
   * not just the first: Supabase's builder is set-oriented, and three call sites depend
   * on that — a chart reset deletes every journal line with
   * `.delete().neq("id", NEVER)`, and `syncLedgerTypeMap` deactivates every ledger type
   * with `.update({active:false}).neq("ledger_type","")`. Touching one row would report
   * success while leaving the table intact.
   */
  private async resolveTargets(): Promise<string[]> {
    if (!this.filters.length) {
      throw new Error(
        `api adapter: refusing an unfiltered ${this.intent} on "${this.table}".`,
      );
    }

    const pkField = TABLE_PK[this.table] ?? "id";
    // Walk every page: a chart reset can match thousands of rows, and stopping at the
    // first page of 50 would silently delete only a fraction of them.
    const { rows } = await this.fetchPages<Record<string, unknown>>(
      this.queryStringWithoutLimit(),
      MAX_BULK_ROWS + 1,
    );

    if (rows.length > MAX_BULK_ROWS) {
      throw new Error(
        `api adapter: ${this.intent} on "${this.table}" matched more than ` +
          `${MAX_BULK_ROWS} rows. Narrow the filter or raise bulk_max_rows on the backend.`,
      );
    }

    return rows
      .map((row) => row[pkField])
      .filter((v) => v !== undefined && v !== null)
      .map((v) => String(v));
  }

  /** The filter part only, so a caller can append its own limit. */
  private queryStringWithoutLimit(): string {
    const parts: string[] = this.filters.map(encodeFilter);
    if (this.orderSpec.length) parts.push(`order=${this.orderSpec.join(",")}`);
    return parts.length ? `?${parts.join("&")}` : "";
  }

  private narrow(rows: T[], count: number | null): Result<T> {
    if (this.wantsSingle) {
      if (rows.length !== 1) {
        return {
          data: null as T,
          error: new ApiError(
            rows.length === 0
              ? "No rows returned, but exactly one was expected."
              : `${rows.length} rows returned, but exactly one was expected.`,
            406,
            null,
          ),
          count,
        };
      }
      return { data: rows[0], error: null, count };
    }
    if (this.wantsMaybeSingle) {
      return { data: (rows[0] ?? null) as T, error: null, count };
    }
    return { data: rows as unknown as T, error: null, count };
  }

  then<R1 = Result<T>, R2 = never>(
    onfulfilled?: ((value: Result<T>) => R1 | PromiseLike<R1>) | null,
    onrejected?: ((reason: unknown) => R2 | PromiseLike<R2>) | null,
  ): PromiseLike<R1 | R2> {
    return this.run().then(onfulfilled, onrejected);
  }
}

// ── auth ────────────────────────────────────────────────────────────────────

export type ApiUser = {
  id: string;
  username: string;
  email: string | null;
  is_staff: boolean;
};

export type MeResponse = {
  user: ApiUser;
  member: Record<string, unknown> | null;
  roles: string[];
};

const AUTH_CHANGE_EVENT = "cmsmcs:auth-change";

function emitAuthChange() {
  window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
}

const auth = {
  /** Email + password. Also accepts a Staff ID via `signInWithStaffId`. */
  async signInWithPassword({ email, password }: { email: string; password: string }) {
    try {
      const data = await apiRequest<{ access: string; refresh?: string }>(
        `${AUTH_PREFIX}/login/`,
        { method: "POST", body: { email, password }, anonymous: true },
      );
      authStore.setTokens(data.access, data.refresh);
      emitAuthChange();
      return { data: { user: null }, error: null };
    } catch (err) {
      return { data: null, error: err as ApiError };
    }
  },

  /**
   * The member portal signs in with a 4-digit Staff ID.
   *
   * The backend stores the login principal as `{staffId}@cooperative.local` (see
   * `services/registration.py::_login_email`), and its `/api/auth/login/` serializer
   * expects `email` — sending only `staff_id` returns 400 "email: This field is
   * required", which looks like a failed login rather than a shape mismatch.
   *
   * So both keys are sent:
   *   `email`     the derived principal, which is what the current serializer reads
   *   `staff_id`  the raw input, so a backend that resolves members server-side can use
   *               it directly (and cover members whose login used a supplied loginEmail)
   *
   * DRF ignores keys the serializer does not declare, so sending both is safe.
   */
  async signInWithStaffId({ staffId, password }: { staffId: string; password: string }) {
    const digits = String(staffId ?? "").replace(/\D/g, "");
    const derivedEmail = digits ? `${digits.padStart(4, "0")}@cooperative.local` : "";
    try {
      const data = await apiRequest<{ access: string; refresh?: string }>(
        `${AUTH_PREFIX}/login/`,
        {
          method: "POST",
          body: { email: derivedEmail, staff_id: staffId, password },
          anonymous: true,
        },
      );
      authStore.setTokens(data.access, data.refresh);
      emitAuthChange();
      return { data: { user: null }, error: null };
    } catch (err) {
      return { data: null, error: err as ApiError };
    }
  },

  async getSession() {
    if (!authStore.getAccess()) return { data: { session: null }, error: null };
    try {
      const me = await apiRequest<MeResponse>(`${AUTH_PREFIX}/me/`);
      return { data: { session: { user: me.user } }, error: null };
    } catch (err) {
      return { data: { session: null }, error: err as ApiError };
    }
  },

  async getUser() {
    try {
      const me = await apiRequest<MeResponse>(`${AUTH_PREFIX}/me/`);
      return { data: { user: me.user }, error: null };
    } catch (err) {
      return { data: { user: null }, error: err as ApiError };
    }
  },

  /**
   * The full identity payload: user, member and roles in one round trip.
   *
   * `getUser()` deliberately returns only the user, matching Supabase's shape. The
   * AuthContext needs the member and roles too, and separating them here keeps the
   * difference between "who is logged in" and "what are they" explicit.
   */
  async getMe() {
    try {
      const me = await apiRequest<MeResponse>(`${AUTH_PREFIX}/me/`);
      return { data: me, error: null };
    } catch (err) {
      return { data: null, error: err as ApiError };
    }
  },

  /**
   * No realtime exists, so this is a simple event subscription. The callback fires on
   * sign-in and sign-out rather than on server-pushed changes.
   */
  onAuthStateChange(callback: (event: string, session: unknown) => void) {
    const handler = () => callback("SIGNED_IN", { user: null });
    window.addEventListener(AUTH_CHANGE_EVENT, handler);
    return {
      data: {
        subscription: {
          unsubscribe: () => window.removeEventListener(AUTH_CHANGE_EVENT, handler),
        },
      },
    };
  },

  async signOut() {
    authStore.clear();
    emitAuthChange();
    return { error: null };
  },

  async updateUser({ password }: { password: string }) {
    try {
      await apiRequest(`${AUTH_PREFIX}/password/`, { method: "POST", body: { password } });
      return { data: { user: null }, error: null };
    } catch (err) {
      return { data: null, error: err as ApiError };
    }
  },

  /**
   * `options` is accepted (and currently ignored) because callers pass a redirect URL.
   * Django emails a link built from its own template, so the client-side redirect is not
   * used — but the second argument must not be a type error.
   */
  async resetPasswordForEmail(email: string, _options?: { redirectTo?: string }) {
    try {
      await apiRequest(`${AUTH_PREFIX}/password-reset/`, {
        method: "POST",
        body: { email },
        anonymous: true,
      });
      return { data: {}, error: null };
    } catch (err) {
      return { data: null, error: err as ApiError };
    }
  },
};

// ── functions / rpc ─────────────────────────────────────────────────────────

const functions = {
  async invoke(name: string, opts?: { body?: unknown }) {
    const route = FUNCTION_ROUTES[name];
    if (!route) {
      return {
        data: null,
        error: new ApiError(
          `api adapter: edge function "${name}" has no Django route. Add it to FUNCTION_ROUTES.`,
          501,
          null,
        ),
      };
    }
    try {
      const data = await apiRequest<unknown>(`${API_PREFIX}/${route}`, {
        method: "POST",
        body: opts?.body ?? {},
      });
      return { data, error: null };
    } catch (err) {
      return { data: null, error: err as ApiError };
    }
  },
};

// ── the exported client ─────────────────────────────────────────────────────

export const supabase = {
  from<T = any>(table: string) {
    return new QueryBuilder<T>(table);
  },

  /**
   * Postgres RPCs. These are database functions in Supabase; in Django they are
   * service endpoints. Kept separate from `functions.invoke` because the two use
   * different route tables and must not fall through to each other — `rpc` has its
   * own allowlist rather than a generic default.
   */
  async rpc(name: string, args?: Record<string, unknown>) {
    const route = RPC_ROUTES[name];
    if (!route) {
      return {
        data: null,
        error: new ApiError(
          `api adapter: rpc "${name}" has no Django route. Add it to RPC_ROUTES.`,
          501,
          null,
        ),
      };
    }
    try {
      const data = await apiRequest<unknown>(`${API_PREFIX}/${route}/`, {
        method: "POST",
        body: args ?? {},
      });
      return { data, error: null };
    } catch (err) {
      return { data: null, error: err as ApiError };
    }
  },

  functions,
  auth,

  get storage(): never {
    throw new Error(
      "api adapter: storage is not proxied. Media stays on Supabase Storage during " +
        "the transition — keep using the Supabase client for uploads only.",
    );
  },
};

export default supabase;
