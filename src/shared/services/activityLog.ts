import { supabase } from "@/shared/integrations/supabase/client";

export type ActivityLogRow = {
  id: string;
  actor_user_id: string | null;
  actor_name: string | null;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  summary: string;
  metadata: Record<string, unknown>;
  created_at: string;
};

export type LogInput = {
  action: string;
  entityType?: string;
  entityId?: string | null;
  summary: string;
  metadata?: Record<string, unknown>;
};

/** Fire-and-forget. Never blocks the caller on failure. */
export async function logActivity(input: LogInput): Promise<void> {
  try {
    const { data: u } = await supabase.auth.getUser();
    const actor = u.user?.id ?? null;
    const actorName = (u.user?.user_metadata?.full_name as string | undefined)
      ?? u.user?.email
      ?? null;
    await (supabase as any).from("activity_log").insert({
      actor_user_id: actor,
      actor_name: actorName,
      action: input.action,
      entity_type: input.entityType ?? null,
      entity_id: input.entityId ?? null,
      summary: input.summary,
      metadata: input.metadata ?? {},
    });
  } catch (e) {
    // eslint-disable-next-line no-console
    console.warn("activity log failed", (e as Error).message);
  }
}

export async function listActivityLog(opts: {
  from?: string; to?: string; action?: string; actorId?: string; limit?: number;
} = {}): Promise<ActivityLogRow[]> {
  let q: any = (supabase as any).from("activity_log").select("*").order("created_at", { ascending: false });
  if (opts.from) q = q.gte("created_at", opts.from);
  if (opts.to) q = q.lte("created_at", opts.to);
  if (opts.action) q = q.eq("action", opts.action);
  if (opts.actorId) q = q.eq("actor_user_id", opts.actorId);
  q = q.limit(opts.limit ?? 500);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as ActivityLogRow[];
}
