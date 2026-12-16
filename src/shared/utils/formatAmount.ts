
export function formatAmount(value: number | string | null | undefined) {
  const num = Number(value);
  return isNaN(num) ? "0.00" : num.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
