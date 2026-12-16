
import React, { createContext, useContext, useState, ReactNode, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import LoadingScreen from "./LoadingScreen";

type LoadingContextType = {
  showLoading: (duration?: number) => void;
  hideLoading: () => void;
  loadingNavigate: (to: string, opts?: { duration?: number, replace?: boolean }) => void;
  isLoading: boolean;
};

const LoadingContext = createContext<LoadingContextType | undefined>(undefined);

export function LoadingProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const showLoading = useCallback((duration: number = 2000) => {
    setLoading(true);
    setTimeout(() => setLoading(false), duration);
  }, []);

  const hideLoading = useCallback(() => setLoading(false), []);

  // Use this instead of direct navigate for page transitions
  const loadingNavigate = useCallback((to: string, opts?: { duration?: number, replace?: boolean }) => {
    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      navigate(to, { replace: opts?.replace || false });
    }, opts?.duration ?? 2000);
  }, [navigate]);

  return (
    <LoadingContext.Provider value={{ showLoading, hideLoading, loadingNavigate, isLoading: loading }}>
      {loading && <LoadingScreen />}
      {children}
    </LoadingContext.Provider>
  );
}

export function useLoading() {
  const ctx = useContext(LoadingContext);
  if (!ctx) throw new Error("useLoading must be used within a LoadingProvider");
  return ctx;
}
