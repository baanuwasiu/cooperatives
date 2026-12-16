/**
 * Offline demo backend.
 *
 * The production app talks to Django through `apiRequest`. In this copy the same
 * function is routed here, so every screen keeps its normal API call shape while the
 * data comes from `snapshot.json` and the browser's localStorage.
 *
 * This is intentionally a demo backend:
 *   - reads use the exported live data;
 *   - generic table writes work for ordinary settings/status/role forms;
 *   - Feedback and Market Survey work fully;
 *   - financial posting endpoints and external integrations are not reimplemented.
 */

import snapshot from "./snapshot.json";

type Row = Record<string, any>;
type ResponseShape = { status: number; data: any };

const STORAGE_KEY = "cooperative-limited.demo.v1";
const DEMO_PASSWORD = "demo";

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

const ROUTE_TO_TABLE: Record<string, string> = Object.fromEntries(
  Object.entries(TABLE_ROUTES).map(([table, route]) => [route, table]),
);

const TABLE_PK: Record<string, string> = {
  ledger_type_map: "ledger_type",
};

let db: any | null = null;

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function loadDb(): any {
  if (db) return db;
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored);
      if (parsed?.version === snapshot.version) {
        db = parsed;
        return db;
      }
    }
  } catch {
    // A corrupt or unavailable storage starts a clean demo.
  }
  db = clone(snapshot);
  if (!Array.isArray(db.feedback)) db.feedback = [];
  if (!Array.isArray(db.market_survey_responses)) db.market_survey_responses = [];
  saveDb();
  return db;
}

function saveDb() {
  if (!db) return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    // Demo data is small, but if storage is disabled the app still runs in memory.
  }
}

export function resetDemoData() {
  db = clone(snapshot);
  if (!Array.isArray(db.feedback)) db.feedback = [];
  if (!Array.isArray(db.market_survey_responses)) db.market_survey_responses = [];
  saveDb();
}

function now() {
  return new Date().toISOString();
}

function uuid() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `demo-${Math.random().toString(36).slice(2)}-${Date.now()}`;
}

function ok(data: any, status = 200): ResponseShape {
  return { status, data };
}

function fail(status: number, detail: string, extra?: Row): ResponseShape {
  return { status, data: { detail, ...(extra ?? {}) } };
}

function normalizePath(input: string) {
  const url = new URL(input, "https://cooperative.demo");
  let pathname = url.pathname;
  if (pathname.startsWith("/api/")) pathname = pathname.slice(4);
  if (!pathname.startsWith("/")) pathname = `/${pathname}`;
  return { pathname, params: url.searchParams };
}

function userFromToken(token: string | null): Row | null {
  if (!token || !token.startsWith("demo:")) return null;
  const id = token.slice("demo:".length);
  return (loadDb().users as Row[]).find((user) => String(user.id) === id) ?? null;
}

function memberForUser(user: Row | null): Row | null {
  if (!user) return null;
  return (
    (loadDb().tables.members as Row[]).find(
      (member) => String(member.user_id) === String(user.id),
    ) ?? null
  );
}

function rolesForUser(user: Row | null): string[] {
  if (!user) return [];
  const roles = new Set<string>();
  for (const row of loadDb().tables.user_roles as Row[]) {
    if (String(row.user_id) === String(user.id)) roles.add(row.role);
  }
  if (user.is_superuser) roles.add("super_admin");
  return Array.from(roles);
}

function isSuperAdmin(user: Row | null) {
  return rolesForUser(user).includes("super_admin");
}

function userDisplayName(user: Row | null, member: Row | null) {
  if (member) return `${member.other_names ?? ""} ${member.surname ?? ""}`.trim();
  if (!user) return "";
  return `${user.first_name ?? ""} ${user.last_name ?? ""}`.trim() || user.username;
}

function authUser(user: Row) {
  return {
    id: user.id,
    username: user.username,
    email: user.email ?? "",
    first_name: user.first_name ?? "",
    last_name: user.last_name ?? "",
    is_staff: !!user.is_staff,
    is_superuser: !!user.is_superuser,
  };
}

function authMember(member: Row | null) {
  if (!member) return null;
  return {
    id: member.id,
    staff_id: member.staff_id,
    surname: member.surname,
    other_names: member.other_names,
    status: member.status,
    photo_url: member.photo_url ?? null,
  };
}

function makeToken(user: Row) {
  return `demo:${user.id}`;
}

function loginUser(body: Row): Row | null {
  const data = loadDb();
  const rawStaff = String(body.staff_id ?? body.staffId ?? "").trim();
  const email = String(body.email ?? "").trim().toLowerCase();

  if (rawStaff) {
    const digits = rawStaff.replace(/\D/g, "").padStart(4, "0").slice(-4);
    const member = (data.tables.members as Row[]).find(
      (row) => String(row.staff_id) === digits,
    );
    if (member?.user_id != null) {
      const user = (data.users as Row[]).find(
        (row) => String(row.id) === String(member.user_id),
      );
      if (user) return user;
    }
    const user = (data.users as Row[]).find(
      (row) =>
        row.username === digits ||
        row.username === `${digits}@cooperative.local` ||
        String(row.username).toLowerCase() === rawStaff.toLowerCase(),
    );
    if (user) return user;
  }

  if (email) {
    return (
      (data.users as Row[]).find(
        (row) =>
          String(row.email ?? "").toLowerCase() === email ||
          String(row.username ?? "").toLowerCase() === email,
      ) ?? null
    );
  }
  return null;
}

function enrichUserRoles(rows: Row[]) {
  const data = loadDb();
  return rows
    .filter((row) => row.role !== "super_admin")
    .filter((row) => {
      const user = (data.users as Row[]).find((item) => String(item.id) === String(row.user_id));
      return !user?.is_superuser;
    })
    .map((row) => {
      const user = (data.users as Row[]).find((item) => String(item.id) === String(row.user_id));
      return {
        ...row,
        username: user?.username ?? row.username ?? "",
        user_email: user?.email ?? row.user_email ?? "",
        user_first_name: user?.first_name ?? row.user_first_name ?? "",
        user_last_name: user?.last_name ?? row.user_last_name ?? "",
      };
    });
}

function tableRows(table: string): Row[] {
  const rows = (loadDb().tables[table] ?? []) as Row[];
  return table === "user_roles" ? enrichUserRoles(rows) : rows;
}

function tablePk(table: string) {
  return TABLE_PK[table] ?? "id";
}

function isPkLike(table: string, value: string) {
  if (table === "ledger_type_map") return true;
  if (table === "app_settings") return /^\d+$/.test(value);
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

function valueMatches(actual: any, expected: string, operator: string) {
  if (actual == null) {
    if (operator.endsWith("is") || operator === "is") return expected === "null";
    if (operator.endsWith("neq") || operator.endsWith("not.eq")) return expected !== "null";
    return false;
  }
  const actualText = typeof actual === "boolean" ? (actual ? "true" : "false") : String(actual);
  const want = String(expected);
  const numeric = (value: string) => /^-?\d+(\.\d+)?$/.test(value);

  const baseOp = operator.replace(/^not\./, "");
  let matches = false;
  switch (baseOp) {
    case "eq":
      matches = actualText === want;
      break;
    case "neq":
      matches = actualText !== want;
      break;
    case "gt":
      matches = numeric(actualText) && numeric(want)
        ? Number(actualText) > Number(want)
        : actualText > want;
      break;
    case "gte":
      matches = numeric(actualText) && numeric(want)
        ? Number(actualText) >= Number(want)
        : actualText >= want;
      break;
    case "lt":
      matches = numeric(actualText) && numeric(want)
        ? Number(actualText) < Number(want)
        : actualText < want;
      break;
    case "lte":
      matches = numeric(actualText) && numeric(want)
        ? Number(actualText) <= Number(want)
        : actualText <= want;
      break;
    case "is":
      if (want === "null") matches = actual == null;
      else if (want === "true") matches = actual === true;
      else if (want === "false") matches = actual === false;
      else matches = actualText.toLowerCase() === want.toLowerCase();
      break;
    case "in": {
      const values = want.replace(/^\(/, "").replace(/\)$/, "").split(",").map((v) => v.trim());
      matches = values.includes(actualText);
      break;
    }
    case "like": {
      const pattern = want.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*").replace(/_/g, ".");
      matches = new RegExp(`^${pattern}$`).test(actualText);
      break;
    }
    case "ilike": {
      const pattern = want.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*").replace(/_/g, ".");
      matches = new RegExp(`^${pattern}$`, "i").test(actualText);
      break;
    }
    default:
      matches = false;
  }
  return operator.startsWith("not.") ? !matches : matches;
}

function filterRows(rows: Row[], params: URLSearchParams) {
  let filtered = rows;
  for (const [key, value] of params.entries()) {
    if (["order", "limit", "offset", "count", "page_size", "page"].includes(key)) continue;
    let operator = "eq";
    let expected = value;
    if (value.startsWith("in.(")) {
      operator = "in";
      expected = value.slice(3);
    } else if (value.startsWith("is.")) {
      operator = "is";
      expected = value.slice(3);
    } else if (value.startsWith("not.")) {
      const rest = value.slice(4);
      const dot = rest.indexOf(".");
      operator = `not.${rest.slice(0, dot)}`;
      expected = rest.slice(dot + 1);
    } else if (value.startsWith("eq.") || value.startsWith("neq.") || value.startsWith("gt.") ||
               value.startsWith("gte.") || value.startsWith("lt.") || value.startsWith("lte.") ||
               value.startsWith("like.") || value.startsWith("ilike.")) {
      const dot = value.indexOf(".");
      operator = value.slice(0, dot);
      expected = value.slice(dot + 1);
    }
    filtered = filtered.filter((row) => valueMatches(row[key], expected, operator));
  }
  return filtered;
}

function sortRows(rows: Row[], order: string | null) {
  if (!order) return rows;
  const specs = order
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const [field, direction] = part.split(".");
      return { field, descending: direction === "desc" };
    })
    .filter((spec) => spec.field);
  if (specs.length === 0) return rows;
  return [...rows].sort((a, b) => {
    for (const spec of specs) {
      const left = a[spec.field];
      const right = b[spec.field];
      if (left == null && right == null) continue;
      if (left == null) return spec.descending ? 1 : -1;
      if (right == null) return spec.descending ? -1 : 1;
      const leftText = String(left);
      const rightText = String(right);
      const bothNumeric = /^-?\d+(\.\d+)?$/.test(leftText) && /^-?\d+(\.\d+)?$/.test(rightText);
      const comparison = bothNumeric
        ? Number(leftText) - Number(rightText)
        : leftText.localeCompare(rightText, undefined, { numeric: true, sensitivity: "base" });
      if (comparison !== 0) return spec.descending ? -comparison : comparison;
    }
    return 0;
  });
}

function findFixture(pathname: string, userId: string | null) {
  const data = loadDb();
  const candidates = [
    userId ? `__user__${userId}:/api${pathname}` : null,
    `/api${pathname}`,
    pathname,
  ].filter(Boolean) as string[];
  for (const key of candidates) {
    if (Object.prototype.hasOwnProperty.call(data.fixtures, key)) {
      return clone(data.fixtures[key]);
    }
  }
  return undefined;
}

function fixture(pathname: string) {
  return loadDb().fixtures[`/api${pathname}`] ?? loadDb().fixtures[pathname];
}

function returnTableRows(table: string, rows: Row[], count?: number) {
  return {
    count: count ?? rows.length,
    next: null,
    previous: null,
    results: rows,
  };
}

function tableDefaultDateFields(table: string, row: Row) {
  const data = loadDb();
  const existing = (data.tables[table] as Row[])[0];
  if (!existing) return row;
  const stamp = now();
  if ("created_at" in existing && row.created_at == null) row.created_at = stamp;
  if ("updated_at" in existing && row.updated_at == null) row.updated_at = stamp;
  if ("granted_at" in existing && row.granted_at == null) row.granted_at = stamp;
  return row;
}

function createTableRows(table: string, payload: any) {
  const data = loadDb();
  const rows = (data.tables[table] ?? []) as Row[];
  const pk = tablePk(table);
  const incoming = Array.isArray(payload) ? payload : [payload];

  if (table === "user_roles") {
    for (const raw of incoming) {
      if (raw?.role === "super_admin") {
        return {
          status: 400,
          data: { role: ["Super Admin accounts are created from the server console."] },
        };
      }
      const target = (data.users as Row[]).find(
        (user) => String(user.id) === String(raw?.user_id),
      );
      if (target?.is_superuser) {
        return {
          status: 400,
          data: { user_id: ["Super Admin accounts are managed from the server console."] },
        };
      }
    }
  }

  const created = incoming.map((raw) => {
    const row = tableDefaultDateFields(table, { ...(raw ?? {}) });
    if (row[pk] == null) row[pk] = uuid();
    rows.push(row);
    return row;
  });

  data.tables[table] = rows;
  saveDb();
  return {
    status: 201,
    data: Array.isArray(payload) ? created : created[0],
  };
}

function updateTableRows(table: string, payload: any, where?: (row: Row) => boolean) {
  const data = loadDb();
  const rows = (data.tables[table] ?? []) as Row[];
  const stamp = now();
  let changed = 0;
  for (const row of rows) {
    if (where && !where(row)) continue;
    Object.assign(row, payload ?? {});
    if ("updated_at" in row || "updated_at" in (toRows(table)[0] ?? {})) row.updated_at = stamp;
    changed += 1;
  }
  saveDb();
  return { changed };
}

function deleteTableRows(table: string, where: (row: Row) => boolean) {
  const data = loadDb();
  const rows = (data.tables[table] ?? []) as Row[];
  const kept = rows.filter((row) => !where(row));
  const removed = rows.length - kept.length;
  data.tables[table] = kept;
  saveDb();
  return { removed };
}

function toRows(table: string) {
  return (loadDb().tables[table] ?? []) as Row[];
}

// ─── Feedback and Market Survey ──────────────────────────────────────────────

function feedbackForUser(feedback: Row, user: Row | null) {
  const superadmin = isSuperAdmin(user);
  return {
    ...feedback,
    replies: (feedback.replies ?? []).filter(
      (reply: Row) => superadmin || !reply.is_internal,
    ),
  };
}

function feedbackList(user: Row | null, mine: boolean) {
  const data = loadDb();
  const all = (data.feedback as Row[])
    .filter((row) => (mine ? String(row.submitter_id) === String(user?.id) : true))
    .filter((row) => mine || superadminOrOwner(row, user));
  return all
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
    .map((row) => feedbackForUser(row, user));
}

function superadminOrOwner(row: Row, user: Row | null) {
  return isSuperAdmin(user) || String(row.submitter_id) === String(user?.id);
}

function canSeeFeedback(row: Row, user: Row | null) {
  return isSuperAdmin(user) || String(row.submitter_id) === String(user?.id);
}

function surveyMemberPayload(member: Row) {
  return {
    staff_id: member.staff_id,
    name: `${member.other_names ?? ""} ${member.surname ?? ""}`.trim(),
    location: member.location ?? "",
    is_abuja: /abuja|federal capital territory|\bfct\b/i.test(
      `${member.location ?? ""} ${member.address ?? ""}`,
    ),
  };
}

function surveyState(member: Row) {
  const data = loadDb();
  const response = (data.market_survey_responses as Row[]).find(
    (row) => String(row.staff_id) === String(member.staff_id),
  );
  const cooperative =
    (data.tables.app_settings as Row[])[0]?.organisation_name ?? "Cooperative Limited";
  return {
    cooperative_name: cooperative,
    member: surveyMemberPayload(member),
    response: response ? clone(response) : null,
  };
}

function surveyInsights() {
  const data = loadDb();
  const responses = data.market_survey_responses as Row[];
  const wouldBuy = { yes: 0, maybe: 0, no: 0 };
  const abuja = { inside: 0, outside: 0 };
  const items = new Map<string, any>();
  const locations = new Map<string, any>();
  let totalItems = 0;

  for (const response of responses) {
    wouldBuy[response.would_buy] = (wouldBuy[response.would_buy] ?? 0) + 1;
    if (response.is_abuja) abuja.inside += 1;
    else abuja.outside += 1;

    const locationKey = String(response.location || "Not provided").trim() || "Not provided";
    const location = locations.get(locationKey) ?? {
      location: locationKey,
      is_abuja: !!response.is_abuja,
      responses: 0,
      items: 0,
    };
    location.responses += 1;
    location.items += (response.items ?? []).length;
    locations.set(locationKey, location);

    for (const rawItem of response.items ?? []) {
      const item = String(rawItem ?? "").trim();
      if (!item) continue;
      totalItems += 1;
      const key = item.toLowerCase();
      const stat = items.get(key) ?? {
        item,
        total: 0,
        yes: 0,
        maybe: 0,
        no: 0,
      };
      stat.total += 1;
      stat[response.would_buy] += 1;
      items.set(key, stat);
    }
  }

  return {
    cooperative_name:
      (data.tables.app_settings as Row[])[0]?.organisation_name ?? "Cooperative Limited",
    total_responses: responses.length,
    total_items: totalItems,
    would_buy: wouldBuy,
    abuja,
    top_items: Array.from(items.values()).sort(
      (a, b) => b.total - a.total || a.item.localeCompare(b.item),
    ),
    locations: Array.from(locations.values()).sort(
      (a, b) => b.responses - a.responses || a.location.localeCompare(b.location),
    ),
  };
}

// ─── Aggregates and searches ───────────────────────────────────────────────

function postedTotals(body: Row) {
  const data = loadDb();
  const requested = (body.account_ids ?? []).map(String);
  const includePending = !!body.include_pending;
  const statuses = new Set(["Posted", "Reversed"]);
  if (includePending) {
    statuses.add("PendingApproval");
    statuses.add("Draft");
  }
  const entryStatus = new Map(
    (data.tables.journal_entries as Row[]).map((entry) => [String(entry.id), entry.status]),
  );
  const totals = new Map<string, { account_id: string; debit: number; credit: number }>();
  for (const line of data.tables.journal_lines as Row[]) {
    if (!statuses.has(entryStatus.get(String(line.entry_id)))) continue;
    if (requested.length && !requested.includes(String(line.account_id))) continue;
    const row = totals.get(String(line.account_id)) ?? {
      account_id: String(line.account_id),
      debit: 0,
      credit: 0,
    };
    row.debit += Number(line.debit ?? 0);
    row.credit += Number(line.credit ?? 0);
    totals.set(row.account_id, row);
  }
  return {
    totals: Array.from(totals.values()).map((row) => ({
      account_id: row.account_id,
      debit: row.debit.toFixed(2),
      credit: row.credit.toFixed(2),
    })),
    account_count: totals.size,
  };
}

function statementLines(params: URLSearchParams) {
  const data = loadDb();
  const loanId = params.get("loan_id");
  const accountIds = (params.get("account_ids") ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  const entries = new Map(
    (data.tables.journal_entries as Row[]).map((entry) => [String(entry.id), entry]),
  );
  const statuses = new Set(["Posted", "Reversed"]);
  let lines = (data.tables.journal_lines as Row[]).filter((line) => {
    const entry = entries.get(String(line.entry_id));
    if (!entry || !statuses.has(entry.status)) return false;
    if (loanId && String(line.loan) !== String(loanId)) return false;
    if (!loanId && accountIds.length && !accountIds.includes(String(line.account_id))) return false;
    return true;
  });

  lines = [...lines].sort((a, b) => {
    const ea = entries.get(String(a.entry_id));
    const eb = entries.get(String(b.entry_id));
    return (
      String(ea?.created_at ?? "").localeCompare(String(eb?.created_at ?? "")) ||
      String(ea?.entry_no ?? "").localeCompare(String(eb?.entry_no ?? "")) ||
      Number(a.line_no ?? 0) - Number(b.line_no ?? 0)
    );
  });

  const payload = lines.map((line) => {
    const entry = entries.get(String(line.entry_id));
    return {
      id: line.id,
      account_id: line.account_id,
      loan_id: line.loan ?? null,
      debit: line.debit ?? "0.00",
      credit: line.credit ?? "0.00",
      particular: line.particular ?? "",
      narration: entry?.narration ?? "",
      entry_id: line.entry_id,
      entry_no: entry?.entry_no ?? "",
      entry_date: entry?.entry_date ?? null,
      created_at: entry?.created_at ?? null,
      status: entry?.status ?? "",
    };
  });

  if (loanId) {
    const linked = (data.tables.journal_lines as Row[]).filter(
      (line) => String(line.loan) === String(loanId),
    ).length;
    return {
      lines: payload,
      line_count: payload.length,
      loan_id: loanId,
      linked_line_count: linked,
      pending_line_count: Math.max(0, linked - payload.length),
    };
  }
  return { lines: payload, line_count: payload.length };
}

function search(queryText: string, user: Row | null) {
  const q = queryText.trim().toLowerCase();
  if (q.length < 2) return [];
  const data = loadDb();
  const staffRoles = new Set([
    "super_admin",
    "admin",
    "accountant",
    "auditor",
    "external_auditor",
    "store_keeper",
  ]);
  if (!rolesForUser(user).some((role) => staffRoles.has(role))) return [];

  const results: any[] = [];
  for (const member of (data.tables.members as Row[]).filter((m) =>
    [m.staff_id, m.surname, m.other_names].some((v) => String(v ?? "").toLowerCase().includes(q)),
  ).slice(0, 6)) {
    results.push({
      type: "member",
      id: member.id,
      reference: member.staff_id,
      title: `${member.surname} ${member.other_names ?? ""}`.trim(),
      subtitle: "Member ledger",
      status: member.status,
    });
  }

  for (const request of (data.tables.requests as Row[]).filter((request) => {
    const member = (data.tables.members as Row[]).find((m) => String(m.id) === String(request.member_id));
    return [
      request.reference,
      request.kind,
      member?.staff_id,
      member?.surname,
      member?.other_names,
    ].some((v) => String(v ?? "").toLowerCase().includes(q));
  }).slice(0, 8)) {
    const member = (data.tables.members as Row[]).find((m) => String(m.id) === String(request.member_id));
    results.push({
      type: "request",
      id: request.id,
      reference: request.reference,
      title: `${request.kind} request`,
      subtitle: member
        ? `${member.surname} ${member.other_names ?? ""}`.trim()
        : String((request.payload ?? {}).fullName ?? ""),
      status: request.status,
      kind: request.kind,
      category: (request.payload ?? {}).category ?? null,
      memberId: member?.id ?? null,
    });
  }

  for (const entry of (data.tables.journal_entries as Row[]).filter((entry) =>
    [entry.entry_no, entry.narration].some((v) => String(v ?? "").toLowerCase().includes(q)),
  ).slice(0, 6)) {
    results.push({
      type: "journal",
      id: entry.id,
      reference: entry.entry_no,
      title: entry.narration,
      subtitle: "Journal entry",
      status: entry.status,
    });
  }

  for (const payment of (data.tables.payments as Row[]).filter((payment) =>
    [payment.payment_no, payment.payee_name, payment.purpose].some((v) =>
      String(v ?? "").toLowerCase().includes(q),
    ),
  ).slice(0, 6)) {
    results.push({
      type: "payment",
      id: payment.id,
      reference: payment.payment_no,
      title: payment.payee_name || "Payment",
      subtitle: payment.purpose || "Payment",
      status: payment.status,
    });
  }

  for (const supplier of (data.tables.suppliers as Row[]).filter((supplier) =>
    [supplier.name, supplier.contact_person].some((v) =>
      String(v ?? "").toLowerCase().includes(q),
    ),
  ).slice(0, 5)) {
    results.push({
      type: "supplier",
      id: supplier.id,
      reference: supplier.name,
      title: supplier.name,
      subtitle: "Vendor / payable account",
      status: supplier.is_active ? "Active" : "Inactive",
    });
  }

  for (const product of (data.tables.products as Row[]).filter((product) =>
    [product.name, product.sku].some((v) => String(v ?? "").toLowerCase().includes(q)),
  ).slice(0, 5)) {
    results.push({
      type: "product",
      id: product.id,
      reference: product.sku || product.name,
      title: product.name,
      subtitle: "Product",
      status: product.is_active ? "Active" : "Inactive",
    });
  }

  return results.slice(0, 24);
}

function tableRequest(
  method: string,
  table: string,
  rest: string[],
  params: URLSearchParams,
  body: any,
): ResponseShape | null {
  const pk = tablePk(table);
  const rows = tableRows(table);
  const isBulkUpdate = rest[0] === "bulk-update";
  const isBulkDelete = rest[0] === "bulk-delete";
  const detailId = rest.length === 1 && isPkLike(table, rest[0]) ? rest[0] : null;

  if (method === "GET") {
    if (detailId) {
      const found = rows.find((row) => String(row[pk]) === detailId);
      return found ? ok(found) : fail(404, "Not found.");
    }
    let filtered = filterRows(rows, params);
    filtered = sortRows(filtered, params.get("order"));
    return ok(returnTableRows(table, filtered));
  }

  if (method === "POST" && (rest.length === 0 || rest[0] === "")) {
    return createTableRows(table, body);
  }

  if (method === "POST" && isBulkUpdate) {
    const ids = (body?.ids ?? []).map(String);
    const values = body?.values ?? {};
    const result = updateTableRows(table, values, (row) => ids.includes(String(row[pk])));
    return ok({ updated: result.changed });
  }

  if (method === "POST" && isBulkDelete) {
    const ids = (body?.ids ?? []).map(String);
    const result = deleteTableRows(table, (row) => ids.includes(String(row[pk])));
    return ok({ deleted: result.removed });
  }

  if (method === "PATCH" && detailId) {
    const result = updateTableRows(table, body, (row) => String(row[pk]) === detailId);
    if (!result.changed) return fail(404, "Not found.");
    const found = tableRows(table).find((row) => String(row[pk]) === detailId);
    return ok(found);
  }

  if (method === "DELETE" && detailId) {
    const result = deleteTableRows(table, (row) => String(row[pk]) === detailId);
    return result.removed ? ok(null, 204) : fail(404, "Not found.");
  }

  return null;
}

// ─── Request router ─────────────────────────────────────────────────────────

export async function mockRequest(input: {
  path: string;
  method?: string;
  body?: any;
  token?: string | null;
}): Promise<ResponseShape> {
  const method = (input.method ?? "GET").toUpperCase();
  const { pathname, params } = normalizePath(input.path);
  const body = input.body ?? {};
  const user = userFromToken(input.token ?? null);
  const userId = user ? String(user.id) : null;

  // Auth
  if (pathname.startsWith("/auth/")) {
    if (pathname === "/auth/login/" && method === "POST") {
      const found = loginUser(body);
      if (!found || body.password !== DEMO_PASSWORD) {
        return fail(401, "Invalid credentials. Please try again.");
      }
      return ok({ access: makeToken(found), refresh: makeToken(found) });
    }
    if (pathname === "/auth/me/" && method === "GET") {
      if (!user) return fail(401, "Authentication credentials were not provided.");
      const member = memberForUser(user);
      return ok({
        user: authUser(user),
        member: authMember(member),
        roles: rolesForUser(user),
      });
    }
    if (pathname === "/auth/refresh/" && method === "POST") {
      const refresh = String(body.refresh ?? "");
      const found = userFromToken(refresh);
      if (!found) return fail(401, "Token is invalid or expired.");
      return ok({ access: makeToken(found), refresh: makeToken(found) });
    }
    if (pathname === "/auth/logout/" && method === "POST") return ok({});
    if (pathname === "/auth/change-password/" && method === "POST") return ok({});
    if (pathname === "/auth/password/" && method === "POST") return ok({});
    if (pathname === "/auth/password-reset/" && method === "POST") return ok({});
    return fail(404, "Auth endpoint not found.");
  }

  // Feedback
  if (pathname === "/v1/feedback/" && method === "GET") {
    if (!user) return fail(401, "Authentication credentials were not provided.");
    const mine = ["1", "true", "yes"].includes(params.get("mine") ?? "");
    return ok(feedbackList(user, mine || !isSuperAdmin(user)));
  }

  if (pathname === "/v1/feedback/" && method === "POST") {
    if (!user) return fail(401, "Authentication credentials were not provided.");
    const subject = String(body.subject ?? "").trim();
    const message = String(body.message ?? "").trim();
    if (subject.length < 3) return fail(400, "Give a short subject.", { subject: ["Give a short subject."] });
    if (message.length < 3) return fail(400, "Tell us a little more.", { message: ["Tell us a little more."] });
    const data = loadDb();
    const member = memberForUser(user);
    const row = {
      id: uuid(),
      category: body.category ?? "general",
      subject,
      message,
      page_path: body.page_path ?? "",
      portal: body.portal ?? (member ? "member" : "staff"),
      status: "new",
      cooperative_name:
        (data.tables.app_settings as Row[])[0]?.organisation_name ?? "Cooperative Limited",
      submitter_id: user.id,
      submitter_name: userDisplayName(user, member),
      submitter_email: member?.email ?? user.email ?? "",
      submitter_staff_id: member?.staff_id ?? "",
      created_at: now(),
      updated_at: now(),
      replies: [],
    };
    data.feedback.unshift(row);
    saveDb();
    return ok(row, 201);
  }

  const feedbackReplyMatch = pathname.match(/^\/v1\/feedback\/([^/]+)\/replies\/$/);
  if (feedbackReplyMatch && method === "POST") {
    if (!user) return fail(401, "Authentication credentials were not provided.");
    if (!isSuperAdmin(user)) return fail(403, "Only the Super Admin can reply to feedback.");
    const data = loadDb();
    const feedback = (data.feedback as Row[]).find((row) => String(row.id) === feedbackReplyMatch[1]);
    if (!feedback) return fail(404, "Feedback not found.");
    const replyBody = String(body.body ?? "").trim();
    if (!replyBody) return fail(400, "Write a reply or note first.");
    const member = memberForUser(user);
    const reply = {
      id: uuid(),
      body: replyBody,
      is_internal: !!body.is_internal,
      author_name: userDisplayName(user, member),
      created_at: now(),
    };
    feedback.replies = feedback.replies ?? [];
    feedback.replies.push(reply);
    feedback.updated_at = now();
    saveDb();
    return ok(feedbackForUser(feedback, user), 201);
  }

  const feedbackMatch = pathname.match(/^\/v1\/feedback\/([^/]+)\/$/);
  if (feedbackMatch && method === "GET") {
    if (!user) return fail(401, "Authentication credentials were not provided.");
    const feedback = (loadDb().feedback as Row[]).find((row) => String(row.id) === feedbackMatch[1]);
    if (!feedback || !canSeeFeedback(feedback, user)) return fail(404, "Not found.");
    return ok(feedbackForUser(feedback, user));
  }
  if (feedbackMatch && method === "PATCH") {
    if (!user) return fail(401, "Authentication credentials were not provided.");
    if (!isSuperAdmin(user)) return fail(403, "Only the Super Admin can change feedback.");
    const data = loadDb();
    const feedback = (data.feedback as Row[]).find((row) => String(row.id) === feedbackMatch[1]);
    if (!feedback) return fail(404, "Not found.");
    if (body.status) feedback.status = body.status;
    feedback.updated_at = now();
    saveDb();
    return ok(feedbackForUser(feedback, user));
  }

  // Market survey
  if (pathname === "/v1/market-survey/" && method === "GET") {
    if (!user) return fail(401, "Authentication credentials were not provided.");
    const member = memberForUser(user);
    if (!member || member.status !== "Active") {
      return fail(403, "Only active members can take the market survey.");
    }
    return ok(surveyState(member));
  }

  if (pathname === "/v1/market-survey/" && method === "POST") {
    if (!user) return fail(401, "Authentication credentials were not provided.");
    const member = memberForUser(user);
    if (!member || member.status !== "Active") {
      return fail(403, "Only active members can take the market survey.");
    }
    const rawItems = Array.isArray(body.items) ? body.items : [];
    const items = Array.from(
      new Set(
        rawItems
          .map((item: any) => String(item ?? "").trim())
          .filter(Boolean),
      ),
    );
    if (items.length === 0) {
      return fail(400, "List at least one item.", { items: ["List at least one item."] });
    }
    if (items.length > 10) {
      return fail(400, "List no more than 10 items.", { items: ["List no more than 10 items."] });
    }
    if (!["yes", "maybe", "no"].includes(body.would_buy)) {
      return fail(400, "Tell us whether you would have bought the item(s).");
    }
    const data = loadDb();
    const existing = (data.market_survey_responses as Row[]).find(
      (row) => String(row.staff_id) === String(member.staff_id),
    );
    const state = surveyState(member);
    const row = {
      id: existing?.id ?? uuid(),
      member_name: `${member.other_names ?? ""} ${member.surname ?? ""}`.trim(),
      staff_id: member.staff_id,
      location: member.location ?? "",
      is_abuja: state.member.is_abuja,
      cooperative_name: state.cooperative_name,
      would_buy: body.would_buy,
      would_buy_display: { yes: "Yes", maybe: "Maybe", no: "No" }[body.would_buy],
      comment: String(body.comment ?? "").trim(),
      items,
      created_at: existing?.created_at ?? now(),
      updated_at: now(),
    };
    if (existing) {
      Object.assign(existing, row);
    } else {
      data.market_survey_responses.unshift(row);
    }
    saveDb();
    return ok(surveyState(member), existing ? 200 : 201);
  }

  if (pathname === "/v1/market-survey/responses/" && method === "GET") {
    if (!isSuperAdmin(user)) return fail(403, "Only the Super Admin can view survey responses.");
    return ok(clone(loadDb().market_survey_responses));
  }
  if (pathname === "/v1/market-survey/insights/" && method === "GET") {
    if (!isSuperAdmin(user)) return fail(403, "Only the Super Admin can view survey insights.");
    return ok(surveyInsights());
  }

  // Aggregates
  if (pathname === "/v1/journal-lines/posted-totals/" && method === "POST") {
    return ok(postedTotals(body));
  }
  if (pathname === "/v1/journal-lines/statement/" && method === "GET") {
    return ok(statementLines(params));
  }
  if (pathname === "/v1/search/" && method === "GET") {
    return ok(search(params.get("q") ?? "", user));
  }

  if (pathname === "/v1/members/guarantor-candidates/" && method === "GET") {
    if (!user) return fail(401, "Authentication credentials were not provided.");
    const data = loadDb();
    const superIds = new Set(
      (data.users as Row[])
        .filter(
          (item) =>
            item.is_superuser ||
            (data.tables.user_roles as Row[]).some(
              (role) => String(role.user_id) === String(item.id) && role.role === "super_admin",
            ),
        )
        .map((item) => String(item.id)),
    );
    const rows = (data.tables.members as Row[])
      .filter((member) => member.status === "Active")
      .filter((member) => String(member.user_id) !== String(user.id))
      .filter((member) => !superIds.has(String(member.user_id)))
      .map((member) => ({
        id: member.id,
        staff_id: member.staff_id,
        surname: member.surname,
        other_names: member.other_names ?? "",
        phone: member.phone ?? "",
        location: member.location ?? "",
      }));
    return ok(rows.slice(0, 500));
  }

  if (pathname === "/v1/requests/withdrawal-history/" && method === "GET") {
    if (!user) return fail(401, "Authentication credentials were not provided.");
    const member = memberForUser(user);
    if (!member) return ok([]);
    const rows = (loadDb().tables.requests as Row[])
      .filter(
        (request) =>
          request.kind === "Withdrawal" &&
          String(request.member_id) === String(member.id),
      )
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    return ok(rows);
  }

  // Software billing configuration can be edited in the demo; the summary and
  // licence-charge action remain a snapshot.
  if (pathname === "/v1/software-billing/config/" && method === "PATCH") {
    if (!isSuperAdmin(user)) return fail(403, "Only a Super Admin can change software billing.");
    const data = loadDb();
    const key = "/api/v1/software-billing/config/";
    const config = data.fixtures[key] ?? {};
    Object.assign(config, body, { updated_at: now() });
    data.fixtures[key] = config;
    saveDb();
    return ok(config);
  }

  // Fixed GET fixtures (ledgers, loan types, dividends, recoveries, shop, etc.).
  if (method === "GET") {
    const found = findFixture(pathname, userId);
    if (found !== undefined) return ok(found);
  }

  // Generic table routes.
  const segments = pathname.split("/").filter(Boolean);
  if (segments[0] === "v1") {
    const table = ROUTE_TO_TABLE[segments[1]];
    if (table) {
      const result = tableRequest(method, table, segments.slice(2), params, body);
      if (result) return result;
    }
  }

  // Any other write would normally execute Django business logic. In the
  // offline showcase those workflows are intentionally not simulated.
  if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    console.warn("[offline demo] unhandled write:", method, pathname);
    return fail(
      501,
      "This workflow is read-only in the offline demonstration. Feedback and Market Survey submissions are live.",
    );
  }

  console.warn("[offline demo] unhandled read:", method, pathname);
  return fail(404, "This endpoint is not part of the offline demonstration.");
}

export async function mockUpload(path: string, form: FormData): Promise<any> {
  if (!path.startsWith("/v1/uploads/")) {
    throw new Error("Uploads are not available in the offline demonstration.");
  }
  const bucket = String(form.get("bucket") ?? "product-images");
  const file = form.get("file");
  if (!(file instanceof File)) throw new Error("Choose an image to upload.");
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Could not read that image."));
    reader.readAsDataURL(file);
  });
  return {
    path: `${bucket}/${file.name}`,
    url: dataUrl,
    content_type: file.type,
    size: file.size,
    width: 0,
    height: 0,
    source_width: 0,
    source_height: 0,
  };
}

if (typeof window !== "undefined") {
  (window as any).cooperativeDemo = {
    reset: () => {
      resetDemoData();
      window.location.reload();
    },
  };
}
