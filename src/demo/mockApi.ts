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
  for (const response of db.market_survey_responses as Row[]) {
    if (response.vendor_status == null) response.vendor_status = "";
    if (response.vendor_offer == null) response.vendor_offer = "";
    if (response.vendor_status_display == null) response.vendor_status_display = "";
  }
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
  const url = new URL(input, "https://cooperative.ng");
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
    is_seeded: !!member.is_seeded,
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
        row.username === `${digits}@cooperative.ng` ||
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

const MEMBER_ACCOUNT_TYPES = [
  { type: "regular_loans", label: "Regular Loans", prefix: "101" },
  { type: "special_loans", label: "Special Loans", prefix: "102" },
  { type: "ram_loans", label: "Ram Loans", prefix: "103" },
  { type: "credit_sales", label: "Credit Purchase", prefix: "105" },
  { type: "monthly_savings", label: "Monthly Savings", prefix: "201" },
  { type: "target_savings", label: "Target Savings", prefix: "202" },
] as const;

function findMemberByStaffId(staffId: string) {
  return (
    (loadDb().tables.members as Row[]).find(
      (member) => String(member.staff_id) === String(staffId),
    ) ?? null
  );
}

function memberFullName(member: Row) {
  return `${member.other_names ?? ""} ${member.surname ?? ""}`.trim();
}

function nextUserId(data = loadDb()) {
  return (
    (data.users as Row[]).reduce(
      (max, user) => Math.max(max, Number(user.id) || 0),
      0,
    ) + 1
  );
}

function nextRequestReference(data: any, kind: string, prefix: string) {
  const year = new Date().getFullYear();
  const start = `${prefix}-${year}-`;
  let max = 0;
  for (const row of data.tables.requests as Row[]) {
    if (row.kind !== kind) continue;
    const reference = String(row.reference ?? "");
    if (!reference.startsWith(start)) continue;
    const sequence = Number(reference.slice(start.length));
    if (Number.isFinite(sequence)) max = Math.max(max, sequence);
  }
  return `${start}${String(max + 1).padStart(6, "0")}`;
}

function addMemberRole(data: any, user: Row) {
  if (!Array.isArray(user.groups)) user.groups = [];
  if (!user.groups.includes("member")) user.groups.push("member");
  const rows = data.tables.user_roles as Row[];
  if (
    !rows.some(
      (row) => String(row.user_id) === String(user.id) && row.role === "member",
    )
  ) {
    rows.push({
      id: uuid(),
      username: user.username,
      user_email: user.email ?? "",
      user_first_name: user.first_name ?? "",
      user_last_name: user.last_name ?? "",
      expires_at: null,
      granted_at: null,
      role: "member",
      user_id: user.id,
    });
  }
}

function setDeductionInstructions(
  data: any,
  memberId: string,
  tranche1: number,
  tranche2: number,
) {
  data.tables.deduction_instructions = (
    data.tables.deduction_instructions as Row[]
  ).filter((row) => String(row.member_id) !== String(memberId));
  for (const [tranche, amount] of [
    ["Tranche1", tranche1],
    ["Tranche2", tranche2],
  ] as const) {
    (data.tables.deduction_instructions as Row[]).push({
      id: uuid(),
      amount: Number(amount || 0).toFixed(2),
      enabled: Number(amount || 0) > 0,
      tranche,
      updated_at: now(),
      member_id: memberId,
    });
  }
}

function createMemberAccounts(
  data: any,
  memberId: string,
  staffId: string,
  fullName: string,
  openings: Record<string, number> = {},
) {
  const accounts = data.tables.accounts as Row[];
  if (accounts.some((row) => String(row.member_id) === String(memberId))) return;
  for (const ledger of MEMBER_ACCOUNT_TYPES) {
    const template = accounts.find(
      (row) => row.member_id && row.linked_ledger_type === ledger.type,
    );
    if (!template) continue;
    accounts.push({
      ...clone(template),
      id: uuid(),
      code: `${ledger.prefix}${staffId}`,
      created_at: now(),
      updated_at: now(),
      linked_ledger_type: ledger.type,
      name: `${fullName} \u2014 ${ledger.label}`,
      opening_balance: Number(openings[ledger.type] ?? 0).toFixed(2),
      member_id: memberId,
    });
  }
}

function findDirectPurchaseRequest(data: any, code: string) {
  const wanted = String(code ?? "").trim();
  if (!wanted) return null;
  return (
    (data.tables.requests as Row[]).find(
      (row) =>
        row.kind === "DirectPurchase" &&
        (String(row.id) === wanted ||
          String(row.reference ?? "") === wanted ||
          String(row.payload?.approvalNumber ?? "") === wanted),
    ) ?? null
  );
}

function createMemberFromRegistration(
  data: any,
  request: Row,
  actor: Row,
): { user?: Row; member?: Row; error?: string } {
  const p = request.payload ?? {};
  const staffId = String(p.staffId ?? "").padStart(4, "0");
  if (findMemberByStaffId(staffId)) {
    return { error: `Staff ID ${staffId} is already registered as a member.` };
  }

  const loginEmail = String(
    p.loginEmail || `${staffId}@cooperative.ng`,
  )
    .trim()
    .toLowerCase();
  let user = (data.users as Row[]).find(
    (row) => String(row.username).toLowerCase() === loginEmail,
  );
  if (!user) {
    user = {
      id: nextUserId(data),
      username: loginEmail,
      email: String(p.email ?? "").trim(),
      first_name: String(p.otherNames ?? "").trim(),
      last_name: String(p.surname ?? "").trim(),
      is_staff: false,
      is_superuser: false,
      groups: ["member"],
      password: String(p.password || DEMO_PASSWORD),
    };
    data.users.push(user);
  } else {
    if (p.password) user.password = String(p.password);
    user.email = String(p.email ?? user.email ?? "").trim();
  }
  addMemberRole(data, user);

  const tranche1 = p.savingsTranche?.tranche1?.enabled
    ? Number(p.savingsTranche.tranche1.amount) || 0
    : 0;
  const tranche2 = p.savingsTranche?.tranche2?.enabled
    ? Number(p.savingsTranche.tranche2.amount) || 0
    : 0;
  const target = p.savingsTranche?.targetSavings ?? {};
  const target1 = target.enabled ? Number(target.tranche1Amount) || 0 : 0;
  const target2 = target.enabled ? Number(target.tranche2Amount) || 0 : 0;
  const surname = String(p.surname ?? "").trim();
  const otherNames = String(p.otherNames ?? "").trim();
  const fullName = `${otherNames} ${surname}`.trim();
  const nok = p.nextOfKin ?? {};
  const timestamp = now();
  const memberId = uuid();
  const member = {
    id: memberId,
    address: p.address ?? null,
    bank_account_name: null,
    bank_account_no: null,
    bank_name: null,
    claim_failed_attempts: 0,
    claim_locked_until: null,
    created_at: timestamp,
    date_employed: null,
    date_joined: timestamp,
    department: null,
    designation: null,
    dob: p.dob ?? null,
    email: String(p.email ?? "").trim(),
    gender: p.gender ?? null,
    is_seeded: false,
    location: p.location ?? null,
    monthly_savings: (tranche1 + tranche2).toFixed(2),
    next_of_kin_name: nok.name ?? null,
    next_of_kin_phone: nok.phone ?? null,
    next_of_kin_relationship: nok.relationship ?? null,
    notes: null,
    other_names: otherNames || surname,
    phone: p.phone ?? null,
    phone_e164: p.phone ?? null,
    photo_url: p.imageUrl ?? null,
    profile_completed_at: timestamp,
    staff_id: staffId,
    status: "Active",
    target_savings_tranche1: target1.toFixed(2),
    target_savings_tranche2: target2.toFixed(2),
    target_savings_date: target.targetDate ?? null,
    surname,
    updated_at: timestamp,
    user_id: user.id,
  };
  (data.tables.members as Row[]).push(member);
  createMemberAccounts(data, memberId, staffId, fullName);
  setDeductionInstructions(data, memberId, tranche1, tranche2);

  request.status = "Approved";
  request.member_id = memberId;
  request.reviewed_at = timestamp;
  request.reviewed_by = actor.id;
  request.reviewer_notes = "Approved by the cooperative administration.";
  request.updated_at = timestamp;
  delete p.password;
  request.payload = p;
  return { user, member };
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
  const vendors = {
    interested: 0,
    not_vendor: 0,
    own_coop: 0,
    other_coops: 0,
    both: 0,
    not_interested: 0,
    not_answered: 0,
  };
  const abuja = { inside: 0, outside: 0 };
  const items = new Map<string, any>();
  const locations = new Map<string, any>();
  let totalItems = 0;

  for (const response of responses) {
    wouldBuy[response.would_buy] = (wouldBuy[response.would_buy] ?? 0) + 1;
    const vendorStatus = response.vendor_status || "not_answered";
    if (["own_coop", "other_coops", "both"].includes(vendorStatus)) vendors.interested += 1;
    vendors[vendorStatus] = (vendors[vendorStatus] ?? 0) + 1;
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
    vendors,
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
      if (!found || String(body.password ?? "") !== String(found.password ?? DEMO_PASSWORD)) {
        return fail(401, "Invalid credentials. Please try again.");
      }
      const member = memberForUser(found);
      if (member?.status === "Closed") {
        return fail(403, "This membership is closed. Reactivate your account to continue.");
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

  // Public new-member application.
  if (pathname === "/v1/registrations/" && method === "POST") {
    const data = loadDb();
    const payload = body.payload;
    if (!payload || typeof payload !== "object") {
      return fail(400, "The application details are missing. Please reload the page and try again.");
    }
    const staffDigits = String(payload.staffId ?? "").replace(/\D/g, "");
    if (staffDigits.length !== 4) return fail(400, "Staff ID must be exactly 4 digits.");
    const staffId = staffDigits.padStart(4, "0");
    if (findMemberByStaffId(staffId)) {
      return fail(409, "This Staff ID is already registered as a member.");
    }
    const pendingRegistration = (data.tables.requests as Row[]).some(
      (row) =>
        row.kind === "Registration" &&
        ["Pending", "Approved"].includes(String(row.status)) &&
        String(row.payload?.staffId ?? "") === staffId,
    );
    if (pendingRegistration) {
      return fail(409, "An application for this Staff ID is already pending review.");
    }
    if (!String(payload.email ?? "").trim()) {
      return fail(400, "Please provide a valid correspondence email address.");
    }
    if (!String(payload.password ?? "").length || String(payload.password).length < 8) {
      return fail(400, "Password must be at least 8 characters.");
    }
    const timestamp = now();
    const request = {
      id: uuid(),
      payment_status: null,
      payment_no: null,
      amount: null,
      created_at: timestamp,
      kind: "Registration",
      payload: {
        ...payload,
        staffId,
        loginEmail:
          payload.loginEmail || `${staffId}@cooperative.ng`,
      },
      reference: nextRequestReference(data, "Registration", "REG"),
      reviewed_at: null,
      reviewer_notes: null,
      status: "Pending",
      updated_at: timestamp,
      member_id: null,
      reviewed_by: null,
      submitted_by: null,
    };
    (data.tables.requests as Row[]).unshift(request);
    saveDb();
    return ok({ ok: true, id: request.id, status: "Pending" }, 201);
  }

  // Seeded member reactivation / first-login onboarding.
  if (pathname === "/v1/members/claim/" && method === "POST") {
    const data = loadDb();
    const action = String(body.action ?? "claim").toLowerCase();
    const staffId = String(body.staffId ?? "")
      .replace(/\D/g, "")
      .padStart(4, "0")
      .slice(-4);
    if (staffId.length !== 4) return fail(400, "Enter a 4-digit Staff ID.");
    const member = findMemberByStaffId(staffId);

    if (action === "lookup") {
      if (!member) return ok({ state: "new" });
      if (["Migrated", "Closed"].includes(String(member.status))) {
        return ok({ state: "migrated" });
      }
      if (member.status === "Suspended") return ok({ state: "suspended" });
      return ok({ state: member.is_seeded ? "pending" : "active" });
    }

    if (!member) return fail(404, "Staff ID not found");
    if (member.status === "Suspended") {
      return fail(403, "Account is not active. Contact the cooperative office.");
    }
    if (!member.is_seeded && member.status !== "Closed") {
      return fail(400, "This account is already active. Please sign in instead.");
    }
    if (member.user_id == null) {
      return fail(400, "No login is linked to this Staff ID");
    }
    const lockedUntil = member.claim_locked_until
      ? new Date(member.claim_locked_until).getTime()
      : 0;
    if (lockedUntil > Date.now()) {
      return fail(429, "Too many failed attempts. Try again later.");
    }
    const telephone = String(body.telephone ?? "").replace(/\D/g, "").slice(-11);
    if (telephone.length !== 11) {
      return fail(400, "Provide an 11-digit telephone.");
    }
    const registeredPhone = String(member.phone_e164 || member.phone || "")
      .replace(/\D/g, "")
      .slice(-11);
    if (!registeredPhone || telephone !== registeredPhone) {
      member.claim_failed_attempts = Number(member.claim_failed_attempts || 0) + 1;
      if (member.claim_failed_attempts >= 3) {
        member.claim_locked_until = new Date(Date.now() + 15 * 60 * 1000).toISOString();
        member.claim_failed_attempts = 0;
      }
      saveDb();
      return fail(401, "Telephone does not match our records");
    }
    if (action === "verify") {
      member.claim_failed_attempts = 0;
      saveDb();
      return ok({ ok: true, state: "pending" });
    }
    if (action !== "claim") return fail(400, `Unknown action "${action}".`);

    const newPassword = String(body.newPassword ?? body.password ?? "");
    if (newPassword.length < 8) {
      return fail(400, "Password must be at least 8 characters.");
    }
    const user = (data.users as Row[]).find(
      (row) => String(row.id) === String(member.user_id),
    );
    if (!user) return fail(400, "No login is linked to this Staff ID");
    user.password = newPassword;
    if (body.email) user.email = String(body.email).trim();

    const surname = String(body.surname ?? "").trim();
    const otherNames = String(body.otherNames ?? "").trim();
    const nok = body.nextOfKin ?? {};
    const contactPhone = String(body.contactPhone ?? telephone)
      .replace(/\D/g, "")
      .slice(-11);
    if (surname) member.surname = surname;
    if (otherNames) member.other_names = otherNames;
    if (body.email) member.email = String(body.email).trim();
    if (body.gender) member.gender = body.gender;
    if (body.location) member.location = String(body.location).trim();
    if (contactPhone.length === 11) {
      member.phone = contactPhone;
      member.phone_e164 = contactPhone;
    }
    if (body.photoUrl) member.photo_url = body.photoUrl;
    if (nok.name) member.next_of_kin_name = String(nok.name);
    if (nok.relationship) member.next_of_kin_relationship = String(nok.relationship);
    if (nok.phone) {
      member.next_of_kin_phone = String(nok.phone).replace(/\D/g, "").slice(-11);
    }
    member.is_seeded = false;
    member.status = "Active";
    member.profile_completed_at = now();
    member.claim_failed_attempts = 0;
    member.claim_locked_until = null;
    member.updated_at = now();
    const mandate = body.savingsTranche;
    if (mandate && typeof mandate === "object") {
      const tranche1 = mandate.tranche1?.enabled
        ? Number(mandate.tranche1.amount) || 0
        : 0;
      const tranche2 = mandate.tranche2?.enabled
        ? Number(mandate.tranche2.amount) || 0
        : 0;
      member.monthly_savings = (tranche1 + tranche2).toFixed(2);
      setDeductionInstructions(data, member.id, tranche1, tranche2);
    }
    addMemberRole(data, user);
    saveDb();
    return ok({ ok: true });
  }

  // Registration review actions. Other request actions remain outside this snapshot.
  const requestActionMatch = pathname.match(/^\/v1\/requests\/([^/]+)\/(approve|reject)\/$/);
  if (requestActionMatch && method === "POST") {
    if (!user) return fail(401, "Authentication credentials were not provided.");
    if (
      !rolesForUser(user).some((role) =>
        ["super_admin", "admin", "accountant"].includes(role),
      )
    ) {
      return fail(403, "You do not have permission to review this request.");
    }
    const data = loadDb();
    const request = (data.tables.requests as Row[]).find(
      (row) => String(row.id) === requestActionMatch[1],
    );
    if (!request) return fail(404, "Request not found.");
    if (request.kind !== "Registration") {
      return fail(501, "That action is not available right now. Please try again later.");
    }
    if (request.status !== "Pending") {
      return fail(400, "Only a Pending registration can be reviewed.");
    }
    const action = requestActionMatch[2];
    if (action === "approve") {
      if (!request.payload?.membershipFeePaid) {
        return fail(400, "Confirm the membership fee before approving this registration.");
      }
      const result = createMemberFromRegistration(data, request, user);
      if (result.error) return fail(400, result.error);
      saveDb();
      return ok({ ok: true });
    }
    request.status = "Rejected";
    request.reviewed_at = now();
    request.reviewed_by = user.id;
    request.reviewer_notes = String(body.note || body.reason || "Rejected by administrator.");
    request.updated_at = now();
    saveDb();
    return ok({ ok: true });
  }

  // Public shop order placement. Every order gets its own DP tracking code.
  if (pathname === "/v1/shop/orders/" && method === "POST") {
    const data = loadDb();
    const name = String(body.requesterName ?? "").trim();
    const email = String(body.email ?? "").trim();
    const phone = String(body.phone ?? "").trim();
    if (!name || !email || !phone) {
      return fail(400, "Name, email and phone are required.");
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return fail(400, "Enter a valid email address.");
    }
    const rawItems = Array.isArray(body.items) ? body.items : [];
    if (!rawItems.length) return fail(400, "The order has no items.");
    const products = data.tables.products as Row[];
    const shopProducts = (data.fixtures["/api/v1/shop/products/"] ?? []) as Row[];
    const items: Row[] = [];
    let total = 0;
    let minCoverage: number | null = null;
    for (let index = 0; index < rawItems.length; index += 1) {
      const raw = rawItems[index] ?? {};
      const quantity = Number(raw.quantity);
      if (!Number.isInteger(quantity) || quantity <= 0) {
        return fail(400, `Item ${index + 1}: quantity must be a whole number greater than zero.`);
      }
      const product = products.find(
        (row) => String(row.id) === String(raw.productId),
      );
      if (!product) return fail(400, `Item ${index + 1}: product no longer exists.`);
      if (!product.is_active) {
        return fail(400, `Item ${index + 1}: ${product.name} is not available.`);
      }
      const stock = Number(product.stock_qty || 0);
      if (stock < quantity) {
        return fail(400, `Item ${index + 1}: only ${stock} unit(s) of ${product.name} remain.`);
      }
      minCoverage =
        minCoverage == null ? stock / quantity : Math.min(minCoverage, stock / quantity);
      const unitPrice = Number(product.unit_price || 0);
      const lineTotal = Math.round(unitPrice * quantity * 100) / 100;
      total += lineTotal;
      items.push({
        productId: product.id,
        productName: product.name,
        sku: product.sku,
        quantity,
        unitPrice,
        totalAmount: lineTotal,
      });
    }
    if (total <= 0) return fail(400, "The order total must be greater than zero.");
    const hours = Math.min(24, Math.max(2, Math.round((minCoverage ?? 1) * 6)));
    const timestamp = now();
    const dueAt = new Date(Date.now() + hours * 3600 * 1000).toISOString();
    const request = {
      id: uuid(),
      payment_status: null,
      payment_no: null,
      amount: total.toFixed(2),
      created_at: timestamp,
      kind: "DirectPurchase",
      payload: {
        requesterName: name,
        email,
        phone,
        items,
        totalAmount: total,
        paymentConfirmed: false,
        fulfilled: false,
        reservationHours: hours,
        paymentDueAt: dueAt,
      },
      reference: nextRequestReference(data, "DirectPurchase", "DP"),
      reviewed_at: null,
      reviewer_notes: null,
      status: "Pending",
      updated_at: timestamp,
      member_id: null,
      reviewed_by: null,
      submitted_by: null,
    };
    for (const item of items) {
      const product = products.find((row) => String(row.id) === String(item.productId));
      if (!product) continue;
      product.stock_qty = Number(product.stock_qty || 0) - Number(item.quantity);
      product.updated_at = timestamp;
      const shopProduct = shopProducts.find(
        (row) => String(row.id) === String(item.productId),
      );
      if (shopProduct) {
        shopProduct.quantityInStock = Math.max(
          0,
          Number(shopProduct.quantityInStock || 0) - Number(item.quantity),
        );
      }
    }
    (data.tables.requests as Row[]).unshift(request);
    saveDb();
    return ok(request, 201);
  }

  const shopPaymentEvidenceMatch = pathname.match(
    /^\/v1\/shop\/orders\/([^/]+)\/payment-evidence\/$/,
  );
  if (shopPaymentEvidenceMatch && method === "POST") {
    const data = loadDb();
    const request = findDirectPurchaseRequest(
      data,
      decodeURIComponent(shopPaymentEvidenceMatch[1]),
    );
    if (!request) return fail(404, "Order not found.");
    const payload = request.payload ?? {};
    if (payload.paymentConfirmed) {
      return fail(400, "Payment for this order has already been confirmed.");
    }
    if (["Fulfilled", "Rejected", "Cancelled"].includes(String(request.status))) {
      return fail(400, "This order is no longer open for payment details.");
    }
    const reference = String(body.paymentReference ?? "").trim();
    const payerBank = String(body.payerBank ?? "").trim();
    const payerName = String(body.payerName ?? "").trim();
    const paymentDate = String(body.paymentDate ?? "").trim();
    if (!reference || !payerBank || !payerName || !paymentDate) {
      return fail(400, "Payment reference, payment date, payer bank and payer name are required.");
    }
    request.payload = {
      ...payload,
      paymentReference: reference,
      paymentPayerBank: payerBank,
      paymentPayerName: payerName,
      paymentDate,
      paymentDetailsSubmittedAt: now(),
    };
    request.updated_at = now();
    saveDb();
    return ok(request);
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
    const vendorStatuses = ["not_vendor", "own_coop", "other_coops", "both", "not_interested"];
    if (!vendorStatuses.includes(body.vendor_status)) {
      return fail(400, "Tell us whether you are a vendor or business owner.");
    }
    const vendorInterested = ["own_coop", "other_coops", "both"].includes(body.vendor_status);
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
      vendor_status: body.vendor_status,
      vendor_status_display: {
        not_vendor: "I am not a vendor",
        own_coop: "Yes — my cooperative's members",
        other_coops: "Yes — other cooperatives' members",
        both: "Yes — both",
        not_interested: "I am a vendor, but not interested",
      }[body.vendor_status],
      vendor_offer: vendorInterested ? String(body.vendor_offer ?? "").trim() : "",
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

  const trackedShopOrderMatch = pathname.match(/^\/v1\/shop\/orders\/([^/]+)\/$/);
  if (trackedShopOrderMatch && method === "GET") {
    const request = findDirectPurchaseRequest(
      loadDb(),
      decodeURIComponent(trackedShopOrderMatch[1]),
    );
    if (request) return ok(clone(request));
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
    console.warn("[api] unhandled write:", method, pathname);
    return fail(
      501,
      "That action is not available right now. Please try again later.",
    );
  }

  console.warn("[api] unhandled read:", method, pathname);
  return fail(404, "The requested resource was not found.");
}

export async function mockUpload(path: string, form: FormData): Promise<any> {
  if (!path.startsWith("/v1/uploads/")) {
    throw new Error("The file could not be uploaded. Please try again.");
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
