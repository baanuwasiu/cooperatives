/**
 * A member's own statement for one or more ledger types.
 *
 * WHY THIS EXISTS
 *   The savings page and the loans page need the same thing: the posted journal lines for
 *   the member's leaf accounts, grouped by ledger type, with a signed amount. They had two
 *   copies of the logic — and one of them read a hardcoded fixture, which is why the loan
 *   history was empty while the balance was right.
 *
 * SIGN CONVENTION
 *   The sign follows the account's NORMAL side, not a universal debit-minus-credit:
 *     savings (credit-normal)     credit = money in,  debit = money out
 *     loans   (debit-normal)      debit  = balance up (money received),
 *                                 credit = balance down (repayment)
 *   For a loan, "+" therefore means the outstanding balance grew, which is the money the
 *   member received — the same "in / out" reading as savings, just on the other side.
 */

import { getMemberAccountBalances } from "./memberAccounts";
import { fetchStatementLines } from "./postedTotals";

export type StatementRow = {
  id: string;
  date: string;
  description: string;
  reference: string;
  createdAt: string;
  /** Positive = increased the balance, negative = reduced it. */
  amount: number;
  /** "Reversed" rows remain visible but are struck through. */
  status?: string;
};

export type LedgerStatement = {
  ledgerType: string;
  label: string;
  /** Absent when the member holds no account for this ledger type. */
  accountCode: string | null;
  accountId: string | null;
  balance: number;
  rows: StatementRow[];
};

export type LedgerTypeDef = { ledgerType: string; label: string };

/**
 * Statements for every ledger type the member actually holds.
 *
 * Types with no account are dropped entirely rather than shown empty: a member with only a
 * regular loan should not see tabs for Special, Ram and Administrator.
 */
export async function loadLedgerStatements(
  memberId: string,
  defs: LedgerTypeDef[],
): Promise<LedgerStatement[]> {
  const balances = await getMemberAccountBalances(memberId);

  const results = await Promise.all(
    defs.map(async (def): Promise<LedgerStatement | null> => {
      const account = balances.accounts.find(
        (a) => a.linkedLedgerType === def.ledgerType,
      );
      if (!account) return null;

      let lines: Awaited<ReturnType<typeof fetchStatementLines>> = [];
      try {
        lines = await fetchStatementLines([account.id]);
      } catch {
        lines = [];
      }

      const rows = lines
        .map((line) => {
          const debit = Number(line.debit) || 0;
          const credit = Number(line.credit) || 0;
          return {
            id: line.id,
            date: line.entry_date ?? "",
            description: line.particular || line.narration || line.entry_no,
            reference: line.entry_no,
            createdAt: line.created_at ?? line.entry_date ?? "",
            amount:
              account.normalSide === "Credit" ? credit - debit : debit - credit,
            status: line.status,
          };
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

      return {
        ledgerType: def.ledgerType,
        label: def.label,
        accountCode: account.code,
        accountId: account.id,
        balance: account.balance,
        rows,
      };
    }),
  );

  return results.filter((r): r is LedgerStatement => r !== null);
}
