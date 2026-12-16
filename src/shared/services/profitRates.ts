// Configurable profit-rate bands.
//
// The bands are global: the loan form and the credit-purchase form resolve the
// rate from the selected tenor/repayment period. Defaults are 1-12 months at 10%
// and 13+ at 20%, but the server is the authority on approval.

import { apiRequest } from "@/shared/lib/api";

export type ProfitRateBand = {
  id: string;
  min_months: number;
  max_months: number | null;
  /** DRF serialises Decimal as a string, e.g. "0.1000". */
  rate: string | number;
  sort_order: number;
  active: boolean;
};

type Paginated<T> = {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
};

export async function fetchProfitRateBands(): Promise<ProfitRateBand[]> {
  const data = await apiRequest<Paginated<ProfitRateBand> | ProfitRateBand[]>(
    "/v1/profit-rate-bands/",
  );
  const rows = Array.isArray(data) ? data : (data.results ?? []);
  return rows
    .filter((band) => band.active !== false)
    .sort(
      (a, b) => a.sort_order - b.sort_order || a.min_months - b.min_months,
    );
}

/** The band that covers `months`, or null when no band applies. */
export function bandForTenor(
  bands: ProfitRateBand[],
  months: number,
): ProfitRateBand | null {
  if (!Number.isFinite(months) || months <= 0) return null;
  return (
    bands.find(
      (band) =>
        band.active !== false &&
        months >= band.min_months &&
        (band.max_months == null || months <= band.max_months),
    ) ?? null
  );
}

export function profitRateForTenor(
  bands: ProfitRateBand[],
  months: number,
): number | null {
  const band = bandForTenor(bands, months);
  return band ? Number(band.rate) : null;
}

export function formatProfitRate(rate: string | number): string {
  const percent = Number(rate) * 100;
  return `${parseFloat(percent.toFixed(2))}%`;
}

/**
 * A display quote for a principal and tenor. The server recalculates the same
 * figures on approval; this is what the form shows the member.
 *
 * `overrideRate` is the optional per-product rate (`LoanType.default_profit_rate`).
 * When it is greater than zero it wins over the global band, matching the server.
 */
export function quoteForTenor(
  principal: number,
  months: number,
  bands: ProfitRateBand[],
  overrideRate?: number | null,
): { rate: number; profit: number; total: number; monthly: number } | null {
  if (!Number.isFinite(principal) || principal <= 0 || months <= 0) return null;
  const band = bandForTenor(bands, months);
  const rate =
    overrideRate && overrideRate > 0
      ? overrideRate
      : band
        ? Number(band.rate)
        : null;
  if (rate == null) return null;
  const profit = Math.round(principal * rate * 100) / 100;
  const total = Math.round((principal + profit) * 100) / 100;
  const monthly = Math.round((total / months) * 100) / 100;
  return { rate, profit, total, monthly };
}
