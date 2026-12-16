import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  endOfDay,
  endOfMonth,
  endOfQuarter,
  endOfYear,
  format,
  startOfDay,
  startOfMonth,
  startOfQuarter,
  startOfYear,
  subMonths,
  subYears,
} from "date-fns";

export type PeriodPreset =
  | "this-month"
  | "last-month"
  | "this-quarter"
  | "year-to-date"
  | "last-year"
  | "custom";

export const PERIOD_PRESETS: { value: PeriodPreset; label: string }[] = [
  { value: "this-month", label: "This Month" },
  { value: "last-month", label: "Last Month" },
  { value: "this-quarter", label: "This Quarter" },
  { value: "year-to-date", label: "Year to Date" },
  { value: "last-year", label: "Last Year" },
  { value: "custom", label: "Custom Range" },
];

const STORAGE_KEY = "cmsmcs.reporting-period";

type ReportingPeriodContextValue = {
  startDate: Date;
  endDate: Date;
  preset: PeriodPreset;
  label: string;
  setPreset: (preset: PeriodPreset) => void;
  setCustomRange: (start: Date, end: Date) => void;
};

const ReportingPeriodContext = createContext<ReportingPeriodContextValue | undefined>(undefined);

function presetRange(preset: Exclude<PeriodPreset, "custom">): { start: Date; end: Date } {
  const now = new Date();
  switch (preset) {
    case "this-month":
      return { start: startOfMonth(now), end: endOfMonth(now) };
    case "last-month": {
      const lastMonth = subMonths(now, 1);
      return { start: startOfMonth(lastMonth), end: endOfMonth(lastMonth) };
    }
    case "this-quarter":
      return { start: startOfQuarter(now), end: endOfQuarter(now) };
    case "last-year": {
      const lastYear = subYears(now, 1);
      return { start: startOfYear(lastYear), end: endOfYear(lastYear) };
    }
    case "year-to-date":
    default:
      return { start: startOfYear(now), end: endOfDay(now) };
  }
}

function initialPeriod(): { startDate: Date; endDate: Date; preset: PeriodPreset } {
  const fallbackRange = presetRange("year-to-date");
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return { startDate: fallbackRange.start, endDate: fallbackRange.end, preset: "year-to-date" };
    const parsed = JSON.parse(stored) as { start?: string; end?: string; preset?: PeriodPreset };
    const start = parsed.start ? new Date(parsed.start) : null;
    const end = parsed.end ? new Date(parsed.end) : null;
    const preset = parsed.preset && PERIOD_PRESETS.some((p) => p.value === parsed.preset)
      ? parsed.preset
      : "custom";
    // Dynamic presets ("Year to Date", "This Month", etc.) must be recalculated
    // against today's date. Restoring their stored end date froze them at the
    // day they were last chosen and made newly posted journals invisible in
    // period-filtered statements, even though account totals still included them.
    if (preset !== "custom") {
      const range = presetRange(preset);
      return { startDate: range.start, endDate: range.end, preset };
    }
    if (start && end && !Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime()) && start <= end) {
      return { startDate: startOfDay(start), endDate: endOfDay(end), preset };
    }
  } catch {
    // Ignore corrupted storage and use the default.
  }
  return { startDate: fallbackRange.start, endDate: fallbackRange.end, preset: "year-to-date" };
}

export function ReportingPeriodProvider({ children }: { children: React.ReactNode }) {
  const [{ startDate, endDate, preset }, setState] = useState(initialPeriod);

  useEffect(() => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        start: format(startDate, "yyyy-MM-dd"),
        end: format(endDate, "yyyy-MM-dd"),
        preset,
      }),
    );
  }, [startDate, endDate, preset]);

  // Named presets roll forward with the calendar. Without this, a tab left
  // open past midnight (or restored from yesterday's storage) keeps a stale
  // end date and hides today's journals from statements.
  useEffect(() => {
    if (preset === "custom") return;
    const sync = () => {
      const range = presetRange(preset);
      setState((current) => {
        if (current.preset !== preset) return current;
        const sameStart = format(current.startDate, "yyyy-MM-dd") === format(range.start, "yyyy-MM-dd");
        const sameEnd = format(current.endDate, "yyyy-MM-dd") === format(range.end, "yyyy-MM-dd");
        return sameStart && sameEnd
          ? current
          : { startDate: range.start, endDate: range.end, preset };
      });
    };
    sync();
    window.addEventListener("focus", sync);
    const timer = window.setInterval(sync, 60_000);
    return () => {
      window.removeEventListener("focus", sync);
      window.clearInterval(timer);
    };
  }, [preset]);

  const setPreset = useCallback((next: PeriodPreset) => {
    if (next === "custom") {
      setState((current) => ({ ...current, preset: "custom" }));
      return;
    }
    const range = presetRange(next);
    setState({ startDate: range.start, endDate: range.end, preset: next });
  }, []);

  const setCustomRange = useCallback((start: Date, end: Date) => {
    const normalizedStart = startOfDay(start);
    const normalizedEnd = endOfDay(end);
    if (normalizedStart > normalizedEnd) return;
    setState({ startDate: normalizedStart, endDate: normalizedEnd, preset: "custom" });
  }, []);

  const value = useMemo<ReportingPeriodContextValue>(() => ({
    startDate,
    endDate,
    preset,
    label: `${format(startDate, "dd MMM yyyy")} – ${format(endDate, "dd MMM yyyy")}`,
    setPreset,
    setCustomRange,
  }), [startDate, endDate, preset, setPreset, setCustomRange]);

  return (
    <ReportingPeriodContext.Provider value={value}>
      {children}
    </ReportingPeriodContext.Provider>
  );
}

export function useReportingPeriod() {
  const context = useContext(ReportingPeriodContext);
  if (!context) {
    throw new Error("useReportingPeriod must be used inside ReportingPeriodProvider");
  }
  return context;
}
