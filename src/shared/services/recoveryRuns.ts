import { apiDownload, apiRequest, apiUpload } from "@/shared/lib/api";

export type RecoveryTranche = "first" | "second";

export type RecoveryComponent = {
  kind: string;
  label: string;
  amount: string;
  accountId: string;
  accountCode: string;
  accountName: string;
  sourceRef?: string;
  scheduleId?: string;
  dueDate?: string;
};

export type RecoveryLine = {
  id: string;
  memberId: string;
  staffId: string;
  employeeName: string;
  monthlySavings: string;
  targetSavings: string;
  loanObligations: { type: string; amount: string; accountId: string; sourceRef?: string; dueDate?: string }[];
  creditObligations: { type: string; amount: string; accountId: string; sourceRef?: string; dueDate?: string }[];
  components: RecoveryComponent[];
  expected: string;
  actual: string;
  variance: string;
  classification: "match" | "under" | "over" | "missing";
  missingFromUpload: boolean;
  uploadedName?: string | null;
};

export type RecoveryUnmatched = {
  id: string;
  batchId: string | null;
  batchNo: string | null;
  staffId: string;
  employeeName: string;
  amount: string;
  status: string;
  reason: string;
  resolvedAt: string | null;
  resolutionJournal: string | null;
};

export type RecoveryBatch = {
  id: string;
  batchNo: string;
  year: number | null;
  month: number | null;
  recoveryDate: string | null;
  tranche: RecoveryTranche;
  status: string;
  posted: boolean;
  totalExpected: string;
  totalActual: string;
  uploadedFilename: string | null;
  uploadedAt: string | null;
  processedAt: string | null;
  lines: RecoveryLine[];
  unmatched: RecoveryUnmatched[];
  loanTypes: { id: string; label: string }[];
  purchaseTypes: string[];
  journal: { id: string | null; reference: string | null; status: string | null } | null;
};

export async function generateRecovery(year: number, month: number, tranche: RecoveryTranche): Promise<RecoveryBatch> {
  return apiRequest<RecoveryBatch>("/v1/recoveries/generate/", {
    method: "POST",
    body: { year, month, tranche },
  });
}

export async function listRecoveryBatchesNew(): Promise<RecoveryBatch[]> {
  return apiRequest<RecoveryBatch[]>("/v1/recoveries/batches/");
}

export async function getRecoveryBatch(id: string): Promise<RecoveryBatch> {
  return apiRequest<RecoveryBatch>(`/v1/recoveries/batches/${id}/`);
}

export async function uploadRecoveryFile(batchId: string, file: File): Promise<RecoveryBatch> {
  const form = new FormData();
  form.append("file", file);
  return apiUpload<RecoveryBatch>(`/v1/recoveries/batches/${batchId}/upload/`, form);
}

export async function postRecoveryBatchNew(
  batchId: string,
  approverId: string,
  recoveryDate?: string,
): Promise<RecoveryBatch> {
  return apiRequest<RecoveryBatch>(`/v1/recoveries/batches/${batchId}/post/`, {
    method: "POST",
    body: { approverId, recoveryDate: recoveryDate || undefined },
  });
}

export async function discardRecoveryBatch(batchId: string): Promise<void> {
  await apiRequest(`/v1/recoveries/batches/${batchId}/discard/`, { method: "POST" });
}

export async function listRecoveryUnmatchedNew(): Promise<RecoveryUnmatched[]> {
  return apiRequest<RecoveryUnmatched[]>("/v1/recoveries/unmatched/");
}

export async function resolveRecoveryUnmatched(id: string): Promise<RecoveryUnmatched> {
  return apiRequest<RecoveryUnmatched>(`/v1/recoveries/unmatched/${id}/resolve/`, { method: "POST" });
}

export async function downloadRecoveryExport(batchId: string, mode: "finance" | "detail") {
  const blob = await apiDownload(`/v1/recoveries/batches/${batchId}/export/?mode=${mode}`);
  return blob;
}

export async function downloadRecoveryDiscrepancies(batchId: string) {
  return apiDownload(`/v1/recoveries/batches/${batchId}/discrepancies/`);
}

export async function downloadRecoveryTemplate() {
  return apiDownload("/v1/recoveries/template/");
}

export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
