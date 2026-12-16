import { supabase } from "@/shared/integrations/supabase/client";

export type Supplier = {
  id: string;
  name: string;
  contact_person: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  bank_name: string | null;
  bank_account_no: string | null;
  bank_account_name: string | null;
  is_active: boolean;
  account_id?: string | null;
  account_code?: string | null;
  account_balance?: number | null;
  created_at: string;
  updated_at: string;
};

export type NewSupplierInput = Omit<
  Supplier,
  "id" | "created_at" | "updated_at" | "is_active" | "account_id" | "account_code"
> & {
  is_active?: boolean;
};

export async function listSuppliers(): Promise<Supplier[]> {
  const { data, error } = await supabase
    .from("suppliers")
    .select("*")
    .order("name", { ascending: true });
  if (error) throw error;
  return (data ?? []) as Supplier[];
}

export async function createSupplier(input: NewSupplierInput): Promise<Supplier> {
  const { data, error } = await supabase
    .from("suppliers")
    .insert({ ...input, is_active: input.is_active ?? true })
    .select("*")
    .single();
  if (error) throw error;
  return data as Supplier;
}

export async function updateSupplier(id: string, patch: Partial<NewSupplierInput>): Promise<Supplier> {
  const { data, error } = await supabase
    .from("suppliers")
    .update(patch)
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;
  return data as Supplier;
}

export async function setSupplierActive(id: string, is_active: boolean): Promise<void> {
  const { error } = await supabase.from("suppliers").update({ is_active }).eq("id", id);
  if (error) throw error;
}
