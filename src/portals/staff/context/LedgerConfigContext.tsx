import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { listLedgerDefinitions, type LedgerGroupDef } from "@/shared/services/ledgerDefinitions";
import { registerLedgerSlugMap } from "@/shared/services/ledgers";
import { useAuth } from "@/shared/AuthContext";

export type LedgerType = {
  slug: string;
  label: string;
  ledgerType?: string;
  scope?: "member" | "vendor";
  accountCount?: number;
  memberVisible?: boolean;
};

export type LedgerCategory = {
  slug: string;
  label: string;
  scope?: "member" | "vendor";
  types: LedgerType[];
};

export type LedgerConfig = {
  categories: LedgerCategory[];
};

interface LedgerConfigContextValue {
  config: LedgerConfig;
  groups: LedgerGroupDef[];
  loading: boolean;
  /** Set when the live ledger configuration could not be read. */
  error: string | null;
  refresh: () => Promise<void>;
}

const EMPTY_CONFIG: LedgerConfig = { categories: [] };

function toConfig(groups: LedgerGroupDef[]): LedgerConfig {
  return {
    categories: groups.map((g) => ({
      slug: g.slug,
      label: g.label,
      scope: g.scope,
      types: g.types.map((t) => ({
        slug: t.typeSlug,
        label: t.label,
        ledgerType: t.ledgerType,
        scope: t.scope,
        accountCount: t.accountCount,
        memberVisible: t.memberVisible,
      })),
    })),
  };
}

const LedgerConfigContext = createContext<LedgerConfigContextValue | undefined>(undefined);

export function LedgerConfigProvider({ children }: { children: React.ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const [groups, setGroups] = useState<LedgerGroupDef[]>([]);
  const [config, setConfig] = useState<LedgerConfig>(EMPTY_CONFIG);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const defs = await listLedgerDefinitions();
      setGroups(defs);
      setConfig(toConfig(defs));
      setError(null);
      registerLedgerSlugMap(
        Object.fromEntries(
          defs.flatMap((g) => g.types.map((t) => [`${g.slug}/${t.typeSlug}`, t.ledgerType])),
        ),
      );
    } catch (e) {
      setGroups([]);
      setConfig(EMPTY_CONFIG);
      setError((e as Error).message || "Could not load the ledger configuration.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setGroups([]);
      setConfig(EMPTY_CONFIG);
      setError(null);
      setLoading(false);
      return;
    }
    void refresh();
  }, [authLoading, refresh, user?.id]);

  return (
    <LedgerConfigContext.Provider value={{ config, groups, loading, error, refresh }}>
      {children}
    </LedgerConfigContext.Provider>
  );
}

const EMPTY_VALUE: LedgerConfigContextValue = {
  config: EMPTY_CONFIG,
  groups: [],
  loading: false,
  error: null,
  refresh: async () => {},
};

export function useLedgerConfig() {
  const ctx = useContext(LedgerConfigContext);
  return ctx ?? EMPTY_VALUE;
}
