import React, { createContext, useCallback, useContext, useMemo, useState } from "react";

type DataRefreshContextValue = {
  refreshKey: number;
  refreshPageData: () => void;
};

const DataRefreshContext = createContext<DataRefreshContextValue | undefined>(undefined);

export function DataRefreshProvider({ children }: { children: React.ReactNode }) {
  const [refreshKey, setRefreshKey] = useState(0);
  const refreshPageData = useCallback(() => {
    setRefreshKey((key) => key + 1);
  }, []);
  const value = useMemo(
    () => ({ refreshKey, refreshPageData }),
    [refreshKey, refreshPageData],
  );
  return (
    <DataRefreshContext.Provider value={value}>
      {children}
    </DataRefreshContext.Provider>
  );
}

export function useDataRefresh() {
  const context = useContext(DataRefreshContext);
  if (!context) throw new Error("useDataRefresh must be used inside DataRefreshProvider");
  return context;
}
