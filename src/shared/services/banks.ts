import { supabase } from "@/shared/integrations/supabase/client";

export type Bank = {
  id: string;
  name: string;
  short_code: string | null;
  is_active: boolean;
  created_at: string;
};

export async function listBanks(activeOnly = false): Promise<Bank[]> {
  let q = supabase.from("banks").select("*").order("name", { ascending: true });
  if (activeOnly) q = q.eq("is_active", true);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as Bank[];
}

export async function addBank(name: string): Promise<Bank> {
  const { data, error } = await supabase
    .from("banks")
    // Explicit rather than relying on the column default: a bank added here is added to
    // be used, and members only ever see active banks.
    .insert({ name: name.trim(), is_active: true })
    .select("*")
    .single();
  if (error) throw error;
  return data as Bank;
}

export async function renameBank(id: string, name: string): Promise<void> {
  const { error } = await supabase.from("banks").update({ name: name.trim() }).eq("id", id);
  if (error) throw error;
}

export async function removeBank(id: string): Promise<void> {
  const { error } = await supabase.from("banks").delete().eq("id", id);
  if (error) throw error;
}

export async function setBankActive(id: string, is_active: boolean): Promise<void> {
  const { error } = await supabase.from("banks").update({ is_active }).eq("id", id);
  if (error) throw error;
}
