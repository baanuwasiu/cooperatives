import { supabase } from "@/shared/integrations/supabase/client";
import {
  provisionMemberAccounts,
  type LedgerType,
} from "./memberAccounts";

export type MigrationBalances = {
  monthlySavings: number;
  targetSavings: number;
  regularLoans: number;
  specialLoans: number;
  ramLoans: number;
  purchases: number;
};

export type SeedRowInput = {
  staffId: string;
  telephone: string;
  fullNameHint: string;
  balances: MigrationBalances;
};

export type SeedRowResult = {
  staffId: string;
  telephone: string;
  fullNameHint: string;
  ok: boolean;
  memberId?: string;
  error?: string;
};

export const BALANCE_LEDGER_TYPES: Record<keyof MigrationBalances, LedgerType> = {
  monthlySavings: "monthly_savings",
  targetSavings: "target_savings",
  regularLoans: "regular_loans",
  specialLoans: "special_loans",
  ramLoans: "ram_loans",
  purchases: "credit_sales",
};

export const BALANCE_LABELS: Record<keyof MigrationBalances, string> = {
  monthlySavings: "Monthly Savings",
  targetSavings: "Target Savings",
  regularLoans: "Regular Loans",
  specialLoans: "Special Loans",
  ramLoans: "RAM Loans",
  purchases: "Purchases",
};

function normalizePhone(value: string): string {
  return value.replace(/\D/g, "").slice(-11);
}

function validRow(row: SeedRowInput): string | null {
  if (!/^\d{4}$/.test(row.staffId)) return "Staff ID must be exactly 4 digits";
  if (normalizePhone(row.telephone).length !== 11) return "Phone number must be exactly 11 digits";
  if (!row.fullNameHint.trim()) return "Temporary name is required";
  for (const [key, value] of Object.entries(row.balances)) {
    if (typeof value !== "number" || Number.isNaN(value) || value < 0) {
      return `Invalid ${BALANCE_LABELS[key as keyof MigrationBalances]} balance`;
    }
  }
  return null;
}

function randomPassword(): string {
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  let out = "";
  const buf = new Uint32Array(24);
  crypto.getRandomValues(buf);
  for (const n of buf) out += chars[n % chars.length];
  return out + "!9";
}

export type SeedOptions = {
  actorId: string;
};

/**
 * Seed a returning member directly from the old system.
 *
 * Deliberately no journal and no approval: these are brought-forward balances,
 * not a new double-entry transaction. The amounts are written to the member's
 * leaf-account opening balances and recorded in member_opening_balances.
 */
export async function seedReturningMembers(
  rows: SeedRowInput[],
  opts: SeedOptions,
): Promise<SeedRowResult[]> {
  const results: SeedRowResult[] = [];

  for (const raw of rows) {
    const row: SeedRowInput = {
      ...raw,
      staffId: raw.staffId.trim(),
      telephone: normalizePhone(raw.telephone),
      fullNameHint: raw.fullNameHint.trim().replace(/\s+/g, " "),
    };
    const err = validRow(row);
    if (err) {
      results.push({ staffId: row.staffId, telephone: row.telephone, fullNameHint: row.fullNameHint, ok: false, error: err });
      continue;
    }

    const { data: existing } = await supabase
      .from("members")
      .select("id,status,is_seeded,user_id")
      .eq("staff_id", row.staffId)
      .maybeSingle();

    if (existing?.status === "Active" || existing?.status === "Suspended") {
      results.push({
        staffId: row.staffId,
        telephone: row.telephone,
        fullNameHint: row.fullNameHint,
        ok: false,
        error: existing.status === "Active"
          ? "Staff ID is already active in the system"
          : "Staff ID is suspended and already exists",
      });
      continue;
    }
    if (existing && !existing.is_seeded) {
      results.push({
        staffId: row.staffId,
        telephone: row.telephone,
        fullNameHint: row.fullNameHint,
        ok: false,
        error: "Staff ID is already registered and not available for migration",
      });
      continue;
    }

    if (existing) {
      const { count: openingCount } = await supabase
        .from("member_opening_balances")
        .select("id", { count: "exact", head: true })
        .eq("member_id", existing.id);
      if ((openingCount ?? 0) > 0) {
        results.push({
          staffId: row.staffId,
          telephone: row.telephone,
          fullNameHint: row.fullNameHint,
          ok: false,
          error: "Opening balances have already been recorded for this member",
        });
        continue;
      }
    }

    const { data: phoneOwner } = await supabase
      .from("members")
      .select("id")
      .eq("phone", row.telephone)
      .maybeSingle();
    if (phoneOwner && phoneOwner.id !== existing?.id) {
      results.push({
        staffId: row.staffId,
        telephone: row.telephone,
        fullNameHint: row.fullNameHint,
        ok: false,
        error: "Phone number already belongs to another member",
      });
      continue;
    }

    let authUserId: string | null = existing?.user_id ?? null;
    let memberId: string | null = existing?.id ?? null;
    const createdNew = !existing;
    try {
      const loginEmail = `${row.staffId}@cooperative.local`;
      if (!authUserId) {
        const { data: fnData, error: fnErr } = await supabase.functions.invoke(
          "create-member-auth-user",
          { body: { loginEmail, password: randomPassword(), staffId: row.staffId } },
        );
        if (fnErr) throw new Error(`Auth user: ${fnErr.message}`);
        authUserId = (fnData as any)?.user_id ?? null;
      }

      const parts = row.fullNameHint.split(" ");
      const surname = parts.length === 1 ? parts[0] : parts[parts.length - 1];
      const otherNames = parts.length === 1 ? null : parts.slice(0, -1).join(" ");

      const memberFields = {
        surname,
        other_names: otherNames,
        phone: row.telephone,
        phone_e164: row.telephone,
        user_id: authUserId,
        status: "Migrated",
        is_seeded: true,
        monthly_savings: row.balances.monthlySavings,
        notes: "Seeded returning member; awaiting first-login profile completion.",
      };

      if (createdNew) {
        const { data: memberRow, error: mErr } = await supabase
          .from("members")
          .insert({ staff_id: row.staffId, ...memberFields } as any)
          .select("id")
          .single();
        if (mErr) throw mErr;
        memberId = memberRow.id;
      } else {
        const { error: mErr } = await supabase
          .from("members")
          .update(memberFields as any)
          .eq("id", memberId);
        if (mErr) throw mErr;
      }

      if (authUserId && createdNew) {
        await (supabase as any)
          .from("user_roles")
          .insert({ user_id: authUserId, role: "member" });
      }

      await provisionMemberAccounts(memberId!);

      const entries = (Object.keys(row.balances) as (keyof MigrationBalances)[])
        .map((key) => ({
          key,
          amount: Number(row.balances[key]) || 0,
          ledgerType: BALANCE_LEDGER_TYPES[key],
        }))
        .filter((entry) => entry.amount > 0);

      if (entries.length > 0) {
        const balances = Object.fromEntries(
          entries.map((entry) => [entry.ledgerType, entry.amount]),
        );
        const { error: openingErr } = await supabase.functions.invoke(
          "record-member-opening-balances",
          { body: { member_id: memberId, balances } },
        );
        if (openingErr) throw new Error(`Opening balances: ${openingErr.message}`);
      }

      results.push({
        staffId: row.staffId,
        telephone: row.telephone,
        fullNameHint: row.fullNameHint,
        ok: true,
        memberId: memberId!,
      });
    } catch (e: any) {
      try {
        if (memberId && createdNew) {
          // Accounts precede the member and are PROTECTed by it; remove them first so a
          // failed migration does not leave an orphaned, unrecoverable member skeleton.
          await supabase.from("accounts").delete().eq("member_id", memberId);
          await supabase.from("members").delete().eq("id", memberId);
        }
      } catch {
        // Best-effort compensation; the original error is what matters.
      }
      results.push({
        staffId: row.staffId,
        telephone: row.telephone,
        fullNameHint: row.fullNameHint,
        ok: false,
        error: e?.message || String(e),
      });
    }
  }

  return results;
}
