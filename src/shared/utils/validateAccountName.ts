// Validates that a bank account name contains every meaningful token of the
// member's registered full name (case-insensitive, order-independent, extra
// tokens allowed). Prevents members from filing withdrawals to accounts that
// don't clearly belong to them.

function tokenize(s: string): string[] {
  return (s || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2);
}

export function accountNameMatchesProfile(
  accountName: string,
  fullName: string,
): { ok: boolean; missing: string[] } {
  const acct = new Set(tokenize(accountName));
  const profile = tokenize(fullName);
  if (profile.length === 0) return { ok: false, missing: [] };
  const missing = profile.filter((t) => !acct.has(t));
  return { ok: missing.length === 0, missing };
}
