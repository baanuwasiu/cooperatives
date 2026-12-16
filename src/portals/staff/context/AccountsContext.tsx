import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";
import { useAuth } from "@/shared/AuthContext";
import {
  fetchChart,
  createCategory as svcCreateCategory,
  updateCategory as svcUpdateCategory,
  deleteCategory as svcDeleteCategory,
  createSubcategory as svcCreateSubcategory,
  updateSubcategory as svcUpdateSubcategory,
  deleteSubcategory as svcDeleteSubcategory,
  createAccount as svcCreateAccount,
  updateAccount as svcUpdateAccount,
  deleteAccount as svcDeleteAccount,
  type CategoryKind,
  type NormalSide,
} from "@/shared/services/accounts";
import { loadPostedLineMapByCode, type PostedAccountTotals } from "@/shared/services/journal";
import { useToast } from "@/shared/hooks/use-toast";

// ─── Types (frontend-facing unchanged shape) ─────────────────────────────────────────────────────────────────────────────

export type BalanceType = "debit" | "credit";
export type StatementType = "income" | "position" | "trial-balance";

export type AccountTransaction = {
  id: string;
  date: string;
  description: string;
  debit: number;
  credit: number;
  status?: string;
};

export type Account = {
  code: string;
  name: string;
  description?: string;
  isSystem: boolean;
  isActive: boolean;
  linkedLedgerType?: string;
  createdAt: string;
  /** internal — DB row id (added in Block A) */
  _id?: string;
};

export type AccountSubcategory = {
  slug: string;
  label: string;
  codePrefix: number;
  accounts: Account[];
  _id?: string;
};

export type AccountCategory = {
  slug: string;
  label: string;
  codePrefix: number;
  normalBalance: BalanceType;
  statements: StatementType[];
  subcategories: AccountSubcategory[];
  _id?: string;
  _kind?: CategoryKind;
};

export type AccountsConfig = {
  categories: AccountCategory[];
};

export type CodeFormatSettings = {
  categoryDigits: number;
  subcategoryDigits: number;
  accountDigits: number;
};

// ─── Helpers ─────────────────────────────────────────────────────────

const CODE_FORMAT_KEY = "account-code-settings";

/**
 * The Account Code Format is stored on `app_settings.account_code_format` so it
 * is organisation-wide. localStorage is only used as an offline cache, because
 * `getCodeFormatSettings()` is called synchronously from render paths
 * (`formatAccountCode`, `getNextAccountCode`, the seed panel, the settings card).
 *
 * Call `loadCodeFormatSettings()` once at app start; until that resolves the
 * cache holds the legacy default (1·1·4).
 */
const CODE_FORMAT_FALLBACK: CodeFormatSettings = {
  categoryDigits: 1,
  subcategoryDigits: 1,
  accountDigits: 4,
};

let codeFormatCache: CodeFormatSettings | null = null;
let codeFormatLoaded = false;

function readCachedFormat(): CodeFormatSettings {
  if (codeFormatCache) return codeFormatCache;
  try {
    const stored = localStorage.getItem(CODE_FORMAT_KEY);
    if (stored) {
      const parsed = JSON.parse(stored);
      if (parsed?.categoryDigits) codeFormatCache = parsed;
    }
  } catch {}
  return codeFormatCache ?? CODE_FORMAT_FALLBACK;
}

export function getCodeFormatSettings(): CodeFormatSettings {
  return readCachedFormat();
}

/** True once the organisation-wide format has been read from the database. */
export function isCodeFormatLoaded(): boolean {
  return codeFormatLoaded;
}

/**
 * Fetch the organisation-wide format from `app_settings`. Falls back to the
 * cached/default value when the column is absent (migration not yet applied) so
 * the app still runs against an older database.
 */
export async function loadCodeFormatSettings(): Promise<CodeFormatSettings> {
  try {
    const { supabase } = await import("@/shared/integrations/supabase/client");
    const { data, error } = await supabase
      .from("app_settings")
      .select("account_code_format")
      .eq("singleton", true)
      .maybeSingle();
    if (error) throw error;
    const stored = (data as any)?.account_code_format;
    if (stored && typeof stored === "object" && Number(stored.categoryDigits) > 0) {
      codeFormatCache = {
        categoryDigits: Number(stored.categoryDigits),
        subcategoryDigits: Number(stored.subcategoryDigits),
        accountDigits: Number(stored.accountDigits),
      };
    }
  } catch (err) {
    // Column missing or offline — keep whatever the cache already holds.
    console.warn("[code-format] falling back to cached/default format", err);
  }
  codeFormatLoaded = true;
  try {
    localStorage.setItem(CODE_FORMAT_KEY, JSON.stringify(readCachedFormat()));
  } catch {}
  return readCachedFormat();
}

/**
 * Persist the organisation-wide format. Pass `{ persist: false }` to refresh the
 * local cache only.
 *
 * Refuses once the chart holds anything: the format determines how account codes
 * are generated, and existing codes are never re-numbered, so re-basing it would
 * leave the chart describing a layout the app no longer produces.
 */
export async function saveCodeFormatSettings(
  settings: CodeFormatSettings,
  opts: { persist?: boolean } = {},
): Promise<void> {
  if (opts.persist !== false) {
    const { supabase } = await import("@/shared/integrations/supabase/client");
    const [{ count: catCount }, { count: subCount }, { count: acctCount }] = await Promise.all([
      supabase.from("account_categories").select("id", { count: "exact", head: true }),
      supabase.from("account_subcategories").select("id", { count: "exact", head: true }),
      supabase.from("accounts").select("id", { count: "exact", head: true }),
    ]);
    if ((catCount ?? 0) > 0 || (subCount ?? 0) > 0 || (acctCount ?? 0) > 0) {
      throw new Error(
        "The Account Code Format is locked because the chart of accounts has been seeded. Existing account codes are permanent.",
      );
    }
  }

  codeFormatCache = settings;
  codeFormatLoaded = true;
  try {
    localStorage.setItem(CODE_FORMAT_KEY, JSON.stringify(settings));
  } catch {}
  if (opts.persist === false) return;
  const { supabase } = await import("@/shared/integrations/supabase/client");
  const { error } = await supabase
    .from("app_settings")
    .update({ account_code_format: settings } as any)
    .eq("singleton", true);
  if (error) throw error;
}

function slugify(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

export function getNextSubcategoryPrefix(subcategories: AccountSubcategory[]): number {
  if (subcategories.length === 0) return 1;
  const max = Math.max(...subcategories.map((s) => s.codePrefix));
  return Math.min(max + 1, 9);
}

export function getNextAccountCode(catPrefix: number, subPrefix: number, accounts: Account[]): string {
  const fmt = getCodeFormatSettings();
  const catPart = String(catPrefix).padStart(fmt.categoryDigits, "0");
  const subPart = String(subPrefix).padStart(fmt.subcategoryDigits, "0");
  const prefix = `${catPart}${subPart}`;
  const acctDigits = fmt.accountDigits;
  const maxAcct = Math.pow(10, acctDigits) - 1;
  const existing = accounts
    .map((a) => a.code)
    .filter((c) => c.startsWith(prefix))
    .map((c) => parseInt(c.slice(prefix.length), 10))
    .filter((n) => !isNaN(n));
  const next = existing.length === 0 ? 1 : Math.max(...existing) + 1;
  if (next > maxAcct) return "";
  return `${prefix}${String(next).padStart(acctDigits, "0")}`;
}

export function formatAccountCode(catPrefix: number, subPrefix: number): string {
  const fmt = getCodeFormatSettings();
  const catPart = String(catPrefix).padStart(fmt.categoryDigits, "0");
  const subPart = String(subPrefix).padStart(fmt.subcategoryDigits, "0");
  return `${catPart}${subPart}`;
}

// Derive front-end "statements" tags from DB kind
function statementsFromKind(kind: CategoryKind): StatementType[] {
  if (kind === "Income" || kind === "Expense") return ["income", "trial-balance"];
  return ["position", "trial-balance"];
}

function kindFromStatements(statements: StatementType[], normalBalance: BalanceType): CategoryKind {
  if (statements.includes("income")) {
    return normalBalance === "credit" ? "Income" : "Expense";
  }
  // position-based
  if (normalBalance === "debit") return "Asset";
  // credit + position → could be Liability or Equity. Default Liability; user can edit.
  return "Liability";
}

function parseCategoryPrefix(code: string): number {
  const n = parseInt(code, 10);
  if (!isNaN(n) && n >= 10 && n % 10 === 0) return n / 10;
  return parseInt(code[0] ?? "1", 10) || 1;
}

function parseSubPrefix(code: string): number {
  // Subcategory codes are full codes like 106; the subcategory segment is "06".
  // Reading only code[1] returned 0 for every 1xx code, so the COA displayed 101
  // for every Asset subcategory.
  if (code.length >= 2) return parseInt(code.slice(1), 10) || 1;
  return parseInt(code, 10) || 1;
}

// ─── Mock Transactions (preserved for Block B replacement) ───────────

export const MOCK_TRANSACTIONS: Record<string, AccountTransaction[]> = {};

// ─── Context ─────────────────────────────────────────────────────────

interface AccountsContextValue {
  config: AccountsConfig;
  codeFormat: CodeFormatSettings;
  loading: boolean;
  mockTransactions: Record<string, AccountTransaction[]>;
  refresh: () => Promise<void>;
  addCategory: (cat: Omit<AccountCategory, "slug" | "subcategories">) => void;
  editCategory: (slug: string, updates: { label?: string; codePrefix?: number; normalBalance?: BalanceType; statements?: StatementType[] }) => void;
  removeCategory: (slug: string) => { success: boolean; message?: string };
  addSubcategory: (categorySlug: string, label: string, codePrefix?: number) => void;
  editSubcategory: (categorySlug: string, subSlug: string, newLabel: string, codePrefix?: number) => void;
  removeSubcategory: (categorySlug: string, subSlug: string) => { success: boolean; message?: string };
  addAccount: (categorySlug: string, subSlug: string, account: Omit<Account, "createdAt" | "isSystem" | "isActive">) => { success: boolean; message?: string };
  editAccount: (categorySlug: string, subSlug: string, code: string, updates: Partial<Pick<Account, "name" | "description" | "code" | "isActive">>) => Promise<{ success: boolean; message?: string }>;
  removeAccount: (categorySlug: string, subSlug: string, code: string) => Promise<{ success: boolean; message?: string }>;
  getAllAccounts: () => (Account & { categorySlug: string; subcategorySlug: string; categoryLabel: string; subcategoryLabel: string; normalBalance: BalanceType })[];
  isCodeUnique: (code: string, excludeCode?: string) => boolean;
  getNextAccountCodeForSub: (categorySlug: string, subSlug: string) => string;
  getAccountTransactions: (code: string) => AccountTransaction[];
  getAccountTotals: (code: string) => { debit: number; credit: number; balance: number };
}

const AccountsContext = createContext<AccountsContextValue | undefined>(undefined);

export function AccountsProvider({ children }: { children: React.ReactNode }) {
  const { toast } = useToast();
  const { isAuthenticated } = useAuth();
  const [codeFormat, setCodeFormat] = useState<CodeFormatSettings>(() => getCodeFormatSettings());
  const [config, setConfig] = useState<AccountsConfig>({ categories: [] });
  const [loading, setLoading] = useState(true);
  const [postedMap, setPostedMap] = useState<Map<string, PostedAccountTotals>>(new Map());
  const mockTransactions = useRef<Record<string, AccountTransaction[]>>({}).current;

  const refresh = useCallback(async () => {
    // The chart is authenticated data. Fetching before sign-in produced a burst of 401s
    // and a "Failed to load accounts" toast on every cold load, and — worse — the result
    // was cached empty and never reloaded after the user signed in, because `refresh`
    // only depended on `toast`. Gating on `isAuthenticated` fixes both: no request while
    // signed out, and a refetch the moment auth arrives.
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    try {
      const chart = await fetchChart();
      const mapped: AccountsConfig = {
        categories: chart.categories.map((c) => {
          const kind = c.kind as CategoryKind;
          return {
            _id: c.id,
            _kind: kind,
            slug: slugify(c.name),
            label: c.name,
            codePrefix: parseCategoryPrefix(c.code),
            normalBalance: c.normal_side === "Credit" ? "credit" : "debit",
            statements: statementsFromKind(kind),
            subcategories: c.subcategories.map((s) => ({
              _id: s.id,
              slug: slugify(s.name),
              label: s.name,
              codePrefix: parseSubPrefix(s.code),
              accounts: s.accounts.map((a) => ({
                _id: a.id,
                code: a.code,
                name: a.name,
                description: a.description ?? undefined,
                isSystem: (a as any).is_system ?? false,
                isActive: (a as any).is_active ?? true,
                linkedLedgerType: (a as any).linked_ledger_type ?? undefined,
                createdAt: a.created_at,
              })),
            })),
          };
        }),
      };
      setConfig(mapped);
      // Load posted-line aggregates in parallel for financial statements
      try {
        const map = await loadPostedLineMapByCode();
        setPostedMap(map);
      } catch (err: any) {
        console.error("[AccountsContext] posted lines fetch failed", err);
      }
    } catch (err: any) {
      console.error("[AccountsContext] fetch failed", err);
      toast({ title: "Failed to load accounts", description: err.message ?? String(err), variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [toast, isAuthenticated]);

  useEffect(() => { refresh(); }, [refresh]);

  // Pull the organisation-wide Account Code Format before anything generates a
  // code. Synchronous readers hit the module cache this fills.
  useEffect(() => {
    let active = true;
    loadCodeFormatSettings()
      .then((fmt) => { if (active) setCodeFormat(fmt); })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  // ── Mutations: optimistic local + write-through ─────────────────────

  const addCategory = useCallback((cat: Omit<AccountCategory, "slug" | "subcategories">) => {
    const kind = kindFromStatements(cat.statements, cat.normalBalance);
    const code = `${cat.codePrefix}0`;
    setConfig((prev) => ({
      categories: [...prev.categories, { ...cat, slug: slugify(cat.label), subcategories: [], _kind: kind }],
    }));
    svcCreateCategory({
      name: cat.label,
      code,
      kind,
      normal_side: cat.normalBalance === "credit" ? "Credit" : "Debit",
      sort_order: cat.codePrefix,
    })
      .then(() => refresh())
      .catch((e) => {
        toast({ title: "Save failed", description: e.message, variant: "destructive" });
        refresh();
      });
  }, [refresh, toast]);

  const editCategory = useCallback((slug: string, updates: { label?: string; codePrefix?: number; normalBalance?: BalanceType; statements?: StatementType[] }) => {
    const cat = config.categories.find((c) => c.slug === slug);
    if (!cat?._id) return;
    setConfig((prev) => ({
      categories: prev.categories.map((c) => (c.slug === slug ? { ...c, ...updates } : c)),
    }));
    const dbUpdates: any = {};
    if (updates.label) dbUpdates.name = updates.label;
    if (updates.codePrefix !== undefined) {
      dbUpdates.code = `${updates.codePrefix}0`;
      dbUpdates.sort_order = updates.codePrefix;
    }
    if (updates.normalBalance) dbUpdates.normal_side = updates.normalBalance === "credit" ? "Credit" : "Debit";
    if (updates.statements || updates.normalBalance) {
      dbUpdates.kind = kindFromStatements(updates.statements ?? cat.statements, updates.normalBalance ?? cat.normalBalance);
    }
    svcUpdateCategory(cat._id, dbUpdates).then(refresh).catch((e) => {
      toast({ title: "Save failed", description: e.message, variant: "destructive" });
      refresh();
    });
  }, [config, refresh, toast]);

  const removeCategory = useCallback((slug: string): { success: boolean; message?: string } => {
    const cat = config.categories.find((c) => c.slug === slug);
    if (!cat?._id) return { success: false, message: "Category not found" };
    const totalAccounts = cat.subcategories.reduce((sum, s) => sum + s.accounts.length, 0);
    if (totalAccounts > 0) return { success: false, message: "Cannot remove — category has accounts." };
    setConfig((prev) => ({ categories: prev.categories.filter((c) => c.slug !== slug) }));
    svcDeleteCategory(cat._id).then(refresh).catch((e) => {
      toast({ title: "Delete failed", description: e.message, variant: "destructive" });
      refresh();
    });
    return { success: true };
  }, [config, refresh, toast]);

  const addSubcategory = useCallback((categorySlug: string, label: string, codePrefix?: number) => {
    const cat = config.categories.find((c) => c.slug === categorySlug);
    if (!cat?._id) return;
    const prefix = codePrefix ?? getNextSubcategoryPrefix(cat.subcategories);
    const code = `${cat.codePrefix}${prefix}`;
    setConfig((prev) => ({
      categories: prev.categories.map((c) =>
        c.slug !== categorySlug ? c : { ...c, subcategories: [...c.subcategories, { slug: slugify(label), label, codePrefix: prefix, accounts: [] }] }
      ),
    }));
    svcCreateSubcategory({ category_id: cat._id, name: label, code, sort_order: prefix })
      .then(refresh)
      .catch((e) => {
        toast({ title: "Save failed", description: e.message, variant: "destructive" });
        refresh();
      });
  }, [config, refresh, toast]);

  const editSubcategory = useCallback((categorySlug: string, subSlug: string, newLabel: string, codePrefix?: number) => {
    const cat = config.categories.find((c) => c.slug === categorySlug);
    const sub = cat?.subcategories.find((s) => s.slug === subSlug);
    if (!sub?._id || !cat) return;
    setConfig((prev) => ({
      categories: prev.categories.map((c) =>
        c.slug === categorySlug
          ? { ...c, subcategories: c.subcategories.map((s) => s.slug === subSlug ? { ...s, label: newLabel, ...(codePrefix !== undefined ? { codePrefix } : {}) } : s) }
          : c
      ),
    }));
    const dbUpdates: any = { name: newLabel };
    if (codePrefix !== undefined) {
      dbUpdates.code = `${cat.codePrefix}${codePrefix}`;
      dbUpdates.sort_order = codePrefix;
    }
    svcUpdateSubcategory(sub._id, dbUpdates).then(refresh).catch((e) => {
      toast({ title: "Save failed", description: e.message, variant: "destructive" });
      refresh();
    });
  }, [config, refresh, toast]);

  const removeSubcategory = useCallback((categorySlug: string, subSlug: string): { success: boolean; message?: string } => {
    const cat = config.categories.find((c) => c.slug === categorySlug);
    const sub = cat?.subcategories.find((s) => s.slug === subSlug);
    if (!sub?._id) return { success: false, message: "Subcategory not found" };
    if (sub.accounts.length > 0) return { success: false, message: "Cannot remove — subcategory has accounts." };
    setConfig((prev) => ({
      categories: prev.categories.map((c) =>
        c.slug === categorySlug ? { ...c, subcategories: c.subcategories.filter((s) => s.slug !== subSlug) } : c
      ),
    }));
    svcDeleteSubcategory(sub._id).then(refresh).catch((e) => {
      toast({ title: "Delete failed", description: e.message, variant: "destructive" });
      refresh();
    });
    return { success: true };
  }, [config, refresh, toast]);

  const isCodeUnique = useCallback((code: string, excludeCode?: string): boolean => {
    return !config.categories.some((c) =>
      c.subcategories.some((s) => s.accounts.some((a) => a.code === code && a.code !== excludeCode))
    );
  }, [config]);

  const getNextAccountCodeForSub = useCallback((categorySlug: string, subSlug: string): string => {
    const cat = config.categories.find((c) => c.slug === categorySlug);
    if (!cat) return "";
    const sub = cat.subcategories.find((s) => s.slug === subSlug);
    if (!sub) return "";
    return getNextAccountCode(cat.codePrefix, sub.codePrefix, sub.accounts);
  }, [config]);

  const addAccount = useCallback((categorySlug: string, subSlug: string, account: Omit<Account, "createdAt" | "isSystem" | "isActive">): { success: boolean; message?: string } => {
    if (!isCodeUnique(account.code)) return { success: false, message: "Account code already exists." };
    const cat = config.categories.find((c) => c.slug === categorySlug);
    const sub = cat?.subcategories.find((s) => s.slug === subSlug);
    if (!sub?._id) return { success: false, message: "Subcategory not found" };
    setConfig((prev) => ({
      categories: prev.categories.map((c) =>
        c.slug === categorySlug
          ? { ...c, subcategories: c.subcategories.map((s) => s.slug === subSlug ? { ...s, accounts: [...s.accounts, { ...account, isSystem: false, isActive: true, createdAt: new Date().toISOString() }] } : s) }
          : c
      ),
    }));
    svcCreateAccount({
      subcategory_id: sub._id,
      code: account.code,
      name: account.name,
      description: account.description ?? null,
    }).then(refresh).catch((e) => {
      toast({ title: "Save failed", description: e.message, variant: "destructive" });
      refresh();
    });
    return { success: true };
  }, [config, isCodeUnique, refresh, toast]);

  const editAccount = useCallback(async (categorySlug: string, subSlug: string, code: string, updates: Partial<Pick<Account, "name" | "description" | "code" | "isActive">>): Promise<{ success: boolean; message?: string }> => {
    const cat = config.categories.find((c) => c.slug === categorySlug);
    const sub = cat?.subcategories.find((s) => s.slug === subSlug);
    const acct = sub?.accounts.find((a) => a.code === code);
    if (!acct?._id) return { success: false, message: "Account not found" };

    try {
      await svcUpdateAccount(acct._id, {
        name: updates.name,
        description: updates.description ?? null,
        ...(updates.code ? { code: updates.code } : {}),
        ...(updates.isActive !== undefined ? { is_active: updates.isActive } : {}),
      });
      await refresh();
      return { success: true };
    } catch (e) {
      const message = (e as Error).message;
      toast({ title: "Save failed", description: message, variant: "destructive" });
      await refresh();
      return { success: false, message };
    }
  }, [config, refresh, toast]);

  const removeAccount = useCallback(async (categorySlug: string, subSlug: string, code: string): Promise<{ success: boolean; message?: string }> => {
    const cat = config.categories.find((c) => c.slug === categorySlug);
    const sub = cat?.subcategories.find((s) => s.slug === subSlug);
    const account = sub?.accounts.find((a) => a.code === code);
    if (!account?._id) return { success: false, message: "Account not found" };

    try {
      await svcDeleteAccount(account._id);
      await refresh();
      return { success: true };
    } catch (e) {
      const message = (e as Error).message;
      toast({ title: "Delete failed", description: message, variant: "destructive" });
      await refresh();
      return { success: false, message };
    }
  }, [config, refresh, toast]);

  const getAllAccounts = useCallback(() => {
    return config.categories.flatMap((c) =>
      c.subcategories.flatMap((s) =>
        s.accounts.map((a) => ({
          ...a,
          categorySlug: c.slug,
          subcategorySlug: s.slug,
          categoryLabel: c.label,
          subcategoryLabel: s.label,
          normalBalance: c.normalBalance,
        }))
      )
    );
  }, [config]);

  const getAccountTransactions = useCallback(
    (code: string): AccountTransaction[] => postedMap.get(code)?.transactions ?? [],
    [postedMap]
  );
  const getAccountTotals = useCallback(
    (code: string) => postedMap.get(code)?.totals ?? { debit: 0, credit: 0, balance: 0 },
    [postedMap]
  );

  return (
    <AccountsContext.Provider
      value={{
        config,
        codeFormat,
        loading,
        mockTransactions,
        refresh,
        addCategory,
        editCategory,
        removeCategory,
        addSubcategory,
        editSubcategory,
        removeSubcategory,
        addAccount,
        editAccount,
        removeAccount,
        getAllAccounts,
        isCodeUnique,
        getNextAccountCodeForSub,
        getAccountTransactions,
        getAccountTotals,
      }}
    >
      {children}
    </AccountsContext.Provider>
  );
}

export function useAccounts() {
  const ctx = useContext(AccountsContext);
  if (!ctx) throw new Error("useAccounts must be used within AccountsProvider");
  return ctx;
}
