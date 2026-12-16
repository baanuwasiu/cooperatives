import { supabase } from "@/shared/integrations/supabase/client";
import type { Database } from "@/shared/integrations/supabase/types";

type DbTranche = Database["public"]["Enums"]["tranche_t"];
export type TrancheUi = "first" | "second";

const UI_TO_DB_TRANCHE: Record<TrancheUi, DbTranche> = {
  first: "Tranche1",
  second: "Tranche2",
};
const DB_TO_UI_TRANCHE: Record<DbTranche, TrancheUi> = {
  Tranche1: "first",
  Tranche2: "second",
};

export interface RecoveryObligation {
  type: string;
  amount: number;
}

export interface RecoveryExpectedLine {
  memberId: string;          // members.id (uuid)
  staffId: string;
  fullName: string;
  monthlySavings: number;
  targetSavings: number;
  loanObligations: RecoveryObligation[];
  creditObligations: RecoveryObligation[];
  totalExpected: number;
}

export interface RecoveryActualLine {
  staffId: string;
  fullName: string;
  actualAmount: number;
}

export interface RecoveryVariation {
  memberId: string;
  staffId: string;
  fullName: string;
  totalExpected: number;
  actualAmount: number;
  difference: number;
  variationType: "match" | "over" | "under";
}

export interface RecoveryBatch {
  id: string;
  batchNo: string;
  month: string;       // YYYY-MM
  tranche: TrancheUi;
  status: "generated" | "uploaded" | "processed";
  generatedDate: string;
  processedDate?: string;
  expectedRecords: RecoveryExpectedLine[];
  actualRecords?: RecoveryActualLine[];
  variations?: RecoveryVariation[];
  totalExpected: number;
  totalActual?: number;
  journalRef?: string | null;
}

// ────────────────────────────────────────────────────────────
// Expected schedule generation (in-memory, no DB write yet)
// ────────────────────────────────────────────────────────────

/**
 * Generate the expected recovery schedule for the given period+tranche.
 * Pulls from members, deduction_instructions and active loans.
 * Credit-sales obligations are not yet modelled in DB → omitted.
 */
export async function generateExpectedRecoveries(
  month: string,
  tranche: TrancheUi
): Promise<RecoveryExpectedLine[]> {
  const dbTranche = UI_TO_DB_TRANCHE[tranche];

  const [{ data: members, error: mErr }, { data: deductions, error: dErr }, { data: loans, error: lErr }] =
    await Promise.all([
      supabase
        .from("members")
        .select("id, staff_id, surname, other_names, monthly_savings")
        .eq("status", "Active")
        .order("staff_id"),
      supabase
        .from("deduction_instructions")
        .select("member_id, amount, enabled")
        .eq("tranche", dbTranche),
      supabase
        .from("loans")
        .select("member_id, category, monthly_repayment, status")
        .eq("status", "Active"),
    ]);
  if (mErr) throw mErr;
  if (dErr) throw dErr;
  if (lErr) throw lErr;

  const targetByMember = new Map<string, number>();
  for (const d of deductions || []) {
    if (d.enabled) targetByMember.set(d.member_id, Number(d.amount) || 0);
  }

  const loansByMember = new Map<string, { category: string; monthly: number }[]>();
  for (const l of loans || []) {
    const arr = loansByMember.get(l.member_id) || [];
    arr.push({
      category: prettyLoanCategory(l.category),
      monthly: Number(l.monthly_repayment) || 0,
    });
    loansByMember.set(l.member_id, arr);
  }

  return (members || []).map((m) => {
    const monthlySavings = (Number(m.monthly_savings) || 0) / 2;
    const targetSavings = targetByMember.get(m.id) || 0;
    const loanObligations: RecoveryObligation[] = (loansByMember.get(m.id) || []).map((l) => ({
      type: l.category,
      amount: l.monthly / 2,
    }));
    const creditObligations: RecoveryObligation[] = [];
    const totalExpected =
      monthlySavings +
      targetSavings +
      loanObligations.reduce((s, l) => s + l.amount, 0);
    return {
      memberId: m.id,
      staffId: m.staff_id,
      fullName: `${m.other_names} ${m.surname}`.trim(),
      monthlySavings,
      targetSavings,
      loanObligations,
      creditObligations,
      totalExpected,
    };
  });
}

function prettyLoanCategory(c: string): string {
  switch (c) {
    case "Regular": return "Regular Loan";
    case "Special": return "Special Loan";
    case "Ram": return "RAM Loan";
    case "Administrator": return "Administrator Loan";
    default: return `${c} Loan`;
  }
}

// ────────────────────────────────────────────────────────────
// Batch persistence
// ────────────────────────────────────────────────────────────

function periodDate(month: string): string {
  // month is YYYY-MM → first of month
  return `${month}-01`;
}

async function nextBatchNo(month: string, tranche: TrancheUi): Promise<string> {
  const ym = month.replace("-", "");
  const t = tranche === "first" ? "T1" : "T2";
  const prefix = `RB-${ym}-${t}`;
  const { data, error } = await supabase
    .from("recovery_batches")
    .select("batch_no")
    .like("batch_no", `${prefix}%`)
    .order("batch_no", { ascending: false })
    .limit(1);
  if (error) throw error;
  const last = data?.[0]?.batch_no;
  const next = last ? Number(last.split("-").pop()) + 1 : 1;
  return `${prefix}-${String(next).padStart(2, "0")}`;
}

/** Create a new batch + expected lines, status = "generated". */
export async function createRecoveryBatch(
  month: string,
  tranche: TrancheUi,
  expected: RecoveryExpectedLine[],
  actorId?: string | null
): Promise<RecoveryBatch> {
  const totalExpected = expected.reduce((s, r) => s + r.totalExpected, 0);
  const batchNo = await nextBatchNo(month, tranche);

  const { data: batch, error } = await supabase
    .from("recovery_batches")
    .insert({
      batch_no: batchNo,
      period_date: periodDate(month),
      tranche: UI_TO_DB_TRANCHE[tranche],
      total_amount: totalExpected,
      posted: false,
      created_by: actorId ?? null,
    })
    .select("*")
    .single();
  if (error) throw error;

  const lineRows = expected.map((e) => ({
    batch_id: batch.id,
    member_id: e.memberId,
    expected_amount: e.totalExpected,
    recovered_amount: 0,
    notes: JSON.stringify({
      monthlySavings: e.monthlySavings,
      targetSavings: e.targetSavings,
      loanObligations: e.loanObligations,
      creditObligations: e.creditObligations,
      staffId: e.staffId,
      fullName: e.fullName,
    }),
  }));
  const { error: lErr } = await supabase.from("recovery_lines").insert(lineRows);
  if (lErr) throw lErr;

  return loadBatchById(batch.id);
}

/** Upload actuals from CSV, set recovered_amount per member, status = "uploaded". */
export async function uploadActuals(
  batchId: string,
  actuals: RecoveryActualLine[]
): Promise<RecoveryBatch> {
  const bySid = new Map(
    actuals.map((a) => [a.staffId.replace(/\D/g, "").padStart(4, "0"), a])
  );

  const { data: lines, error: lErr } = await supabase
    .from("recovery_lines")
    .select("*")
    .eq("batch_id", batchId);
  if (lErr) throw lErr;

  const uploadedAt = new Date().toISOString();

  for (const line of (lines || []) as LineRow[]) {
    const meta = parseLineNotes(line.notes);
    const key = meta.staffId.replace(/\D/g, "").padStart(4, "0");
    const act = bySid.get(key);
    const { error } = await supabase
      .from("recovery_lines")
      .update({
        recovered_amount: act ? act.actualAmount : 0,
        notes: JSON.stringify({
          monthlySavings: meta.monthlySavings,
          targetSavings: meta.targetSavings,
          loanObligations: meta.loanObligations,
          creditObligations: meta.creditObligations,
          staffId: meta.staffId,
          fullName: meta.fullName,
          uploadedAt,
        }),
      })
      .eq("id", line.id);
    if (error) throw error;
  }

  return loadBatchById(batchId);
}


/**
 * Mark a batch as posted. Journal entry creation is deferred until per-member
 * sub-accounts exist; for now we just flip `posted = true`.
 */
export async function postRecoveryBatch(batchId: string): Promise<RecoveryBatch> {
  const { error } = await supabase
    .from("recovery_batches")
    .update({ posted: true })
    .eq("id", batchId);
  if (error) throw error;
  return loadBatchById(batchId);
}

// ────────────────────────────────────────────────────────────
// Loading
// ────────────────────────────────────────────────────────────

type BatchRow = Database["public"]["Tables"]["recovery_batches"]["Row"];
type LineRow = Database["public"]["Tables"]["recovery_lines"]["Row"];

function parseLineNotes(notes: string | null): {
  monthlySavings: number;
  targetSavings: number;
  loanObligations: RecoveryObligation[];
  creditObligations: RecoveryObligation[];
  staffId: string;
  fullName: string;
  uploadedAt: string | null;
} {
  const empty = {
    monthlySavings: 0, targetSavings: 0,
    loanObligations: [] as RecoveryObligation[],
    creditObligations: [] as RecoveryObligation[],
    staffId: "", fullName: "", uploadedAt: null as string | null,
  };
  if (!notes) return empty;
  try {
    const o = JSON.parse(notes);
    return {
      monthlySavings: Number(o.monthlySavings) || 0,
      targetSavings: Number(o.targetSavings) || 0,
      loanObligations: Array.isArray(o.loanObligations) ? o.loanObligations : [],
      creditObligations: Array.isArray(o.creditObligations) ? o.creditObligations : [],
      staffId: String(o.staffId || ""),
      fullName: String(o.fullName || ""),
      uploadedAt: o.uploadedAt ? String(o.uploadedAt) : null,
    };
  } catch {
    return empty;
  }
}

function mapBatch(batch: BatchRow, lines: LineRow[]): RecoveryBatch {
  const month = batch.period_date.slice(0, 7);
  const tranche = DB_TO_UI_TRANCHE[batch.tranche];
  const expectedRecords: RecoveryExpectedLine[] = lines.map((l) => {
    const meta = parseLineNotes(l.notes);
    return {
      memberId: l.member_id,
      staffId: meta.staffId,
      fullName: meta.fullName,
      monthlySavings: meta.monthlySavings,
      targetSavings: meta.targetSavings,
      loanObligations: meta.loanObligations,
      creditObligations: meta.creditObligations,
      totalExpected: Number(l.expected_amount) || 0,
    };
  });
  // A batch counts as "uploaded" once the remittance file has been applied —
  // even if every recovered amount came back as zero.
  const hasActuals =
    lines.some((l) => Number(l.recovered_amount) > 0) ||
    lines.some((l) => parseLineNotes(l.notes).uploadedAt !== null);

  const actualRecords: RecoveryActualLine[] | undefined = hasActuals
    ? lines.map((l) => {
        const meta = parseLineNotes(l.notes);
        return {
          staffId: meta.staffId,
          fullName: meta.fullName,
          actualAmount: Number(l.recovered_amount) || 0,
        };
      })
    : undefined;
  const variations: RecoveryVariation[] | undefined = hasActuals
    ? expectedRecords.map((e) => {
        const act = actualRecords!.find((a) => a.staffId === e.staffId);
        const actualAmount = act?.actualAmount ?? 0;
        const difference = actualAmount - e.totalExpected;
        const variationType: RecoveryVariation["variationType"] =
          difference === 0 ? "match" : difference > 0 ? "over" : "under";
        return {
          memberId: e.memberId,
          staffId: e.staffId,
          fullName: e.fullName,
          totalExpected: e.totalExpected,
          actualAmount,
          difference,
          variationType,
        };
      })
    : undefined;

  const totalExpected = expectedRecords.reduce((s, r) => s + r.totalExpected, 0);
  const totalActual = hasActuals
    ? lines.reduce((s, l) => s + (Number(l.recovered_amount) || 0), 0)
    : undefined;

  const status: RecoveryBatch["status"] = batch.posted
    ? "processed"
    : hasActuals
    ? "uploaded"
    : "generated";

  return {
    id: batch.id,
    batchNo: batch.batch_no,
    month,
    tranche,
    status,
    generatedDate: batch.created_at.slice(0, 10),
    processedDate: batch.posted ? batch.created_at.slice(0, 10) : undefined,
    expectedRecords,
    actualRecords,
    variations,
    totalExpected,
    totalActual,
    journalRef: batch.journal_entry_id,
  };
}

export async function loadBatchById(id: string): Promise<RecoveryBatch> {
  const { data: batch, error } = await supabase
    .from("recovery_batches")
    .select("*")
    .eq("id", id)
    .single();
  if (error) throw error;
  const { data: lines, error: lErr } = await supabase
    .from("recovery_lines")
    .select("*")
    .eq("batch_id", id);
  if (lErr) throw lErr;
  return mapBatch(batch as BatchRow, (lines || []) as LineRow[]);
}

export async function listRecoveryBatches(): Promise<RecoveryBatch[]> {
  const { data: batches, error } = await supabase
    .from("recovery_batches")
    .select("*")
    .order("period_date", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) throw error;
  if (!batches?.length) return [];
  const ids = batches.map((b) => b.id);
  const { data: lines, error: lErr } = await supabase
    .from("recovery_lines")
    .select("*")
    .in("batch_id", ids);
  if (lErr) throw lErr;

  const linesByBatch = new Map<string, LineRow[]>();
  for (const l of (lines || []) as LineRow[]) {
    const arr = linesByBatch.get(l.batch_id) || [];
    arr.push(l);
    linesByBatch.set(l.batch_id, arr);
  }
  return (batches as BatchRow[]).map((b) => mapBatch(b, linesByBatch.get(b.id) || []));
}

export async function findBatch(
  month: string,
  tranche: TrancheUi
): Promise<RecoveryBatch | null> {
  const { data, error } = await supabase
    .from("recovery_batches")
    .select("*")
    .eq("period_date", periodDate(month))
    .eq("tranche", UI_TO_DB_TRANCHE[tranche])
    .order("created_at", { ascending: false })
    .limit(1);
  if (error) throw error;
  if (!data?.length) return null;
  return loadBatchById(data[0].id);
}

export function compareRecoveries(
  expected: RecoveryExpectedLine[],
  actuals: RecoveryActualLine[]
): RecoveryVariation[] {
  return expected.map((e) => {
    const act = actuals.find((a) => a.staffId === e.staffId);
    const actualAmount = act ? act.actualAmount : 0;
    const difference = actualAmount - e.totalExpected;
    const variationType: RecoveryVariation["variationType"] =
      difference === 0 ? "match" : difference > 0 ? "over" : "under";
    return {
      memberId: e.memberId,
      staffId: e.staffId,
      fullName: e.fullName,
      totalExpected: e.totalExpected,
      actualAmount,
      difference,
      variationType,
    };
  });
}
