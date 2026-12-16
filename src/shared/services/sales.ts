import { supabase } from "@/shared/integrations/supabase/client";

export type SaleRecord = {
  id: string;
  sale_no: string;
  sale_date: string;
  customer_type: "member" | "direct";
  member_id: string | null;
  customer_name: string | null;
  payment_method: string;
  total_amount: number;
  notes: string | null;
  sold_by_name: string | null;
  created_at: string;
  // First-line convenience fields (single-line sales)
  product_id?: string;
  product_name?: string;
  sku?: string;
  quantity?: number;
  unit_price?: number;
  unit_cost?: number;
};

export type NewSaleInput = {
  sale_date: string; // yyyy-mm-dd
  product_id: string;
  product_name: string;
  sku: string;
  quantity: number;
  unit_price: number;
  unit_cost: number;
  customer_type: "member" | "direct";
  member_id: string | null;
  customer_name: string;
  sold_by_name?: string | null;
  notes?: string | null;
};

async function generateNextSaleNo(date: Date): Promise<string> {
  const year = date.getFullYear();
  const { data, error } = await supabase
    .from("sales")
    .select("sale_no")
    .ilike("sale_no", `SALE-${year}-%`);
  if (error) throw error;
  const nums = (data ?? [])
    .map((r) => {
      const m = r.sale_no?.match?.(/^SALE-\d{4}-(\d+)$/);
      return m ? parseInt(m[1], 10) : 0;
    })
    .filter(Boolean);
  const next = nums.length > 0 ? Math.max(...nums) + 1 : 1;
  return `SALE-${year}-${String(next).padStart(3, "0")}`;
}

export async function listSales(): Promise<SaleRecord[]> {
  const [salesRes, itemsRes, productsRes] = await Promise.all([
    supabase.from("sales").select("*").order("sale_date", { ascending: false }),
    supabase.from("sale_items").select("*"),
    (supabase.from("products") as any).select("id, name, sku"),
  ]);
  if (salesRes.error) throw salesRes.error;
  if (itemsRes.error) throw itemsRes.error;
  if (productsRes.error) throw productsRes.error;
  const productMap = new Map((productsRes.data ?? []).map((p: any) => [p.id, p]));
  const itemsBySale = new Map<string, any[]>();
  for (const item of itemsRes.data ?? []) {
    const arr = itemsBySale.get(item.sale_id) ?? [];
    arr.push(item);
    itemsBySale.set(item.sale_id, arr);
  }
  return (salesRes.data ?? []).map((s: any) => {
    const items = itemsBySale.get(s.id) ?? [];
    const first = items[0];
    const prod = first ? productMap.get(first.product_id) : null;
    return {
      ...s,
      customer_type: s.customer_type as "member" | "direct",
      product_id: first?.product_id,
      product_name: (prod as any)?.name,
      sku: (prod as any)?.sku,
      quantity: first?.qty,
      unit_price: first ? Number(first.unit_price) : undefined,
      unit_cost: first ? Number(first.unit_cost) : undefined,
    } as SaleRecord;
  });
}

export async function createSale(input: NewSaleInput): Promise<SaleRecord> {
  const sale_no = await generateNextSaleNo(new Date(input.sale_date));
  const lineTotal = input.quantity * input.unit_price;

  const { data: sale, error: sErr } = await supabase
    .from("sales")
    .insert({
      sale_no,
      sale_date: input.sale_date,
      customer_type: input.customer_type,
      member_id: input.member_id,
      customer_name: input.customer_name,
      payment_method: "Bank Transfer",
      total_amount: lineTotal,
      notes: input.notes ?? null,
      sold_by_name: input.sold_by_name ?? null,
    } as any)
    .select("*")
    .single();
  if (sErr) throw sErr;

  const { error: iErr } = await supabase.from("sale_items").insert({
    sale_id: sale.id,
    product_id: input.product_id,
    qty: input.quantity,
    unit_price: input.unit_price,
    unit_cost: input.unit_cost,
    line_total: lineTotal,
  });
  if (iErr) throw iErr;

  // Decrement stock
  const { data: prod, error: pErr } = await (supabase.from("products") as any)
    .select("stock_qty")
    .eq("id", input.product_id)
    .single();
  if (pErr) throw pErr;
  await (supabase.from("products") as any)
    .update({ stock_qty: Math.max(0, (prod?.stock_qty ?? 0) - input.quantity) })
    .eq("id", input.product_id);

  return {
    ...(sale as any),
    product_id: input.product_id,
    product_name: input.product_name,
    sku: input.sku,
    quantity: input.quantity,
    unit_price: input.unit_price,
    unit_cost: input.unit_cost,
  } as SaleRecord;
}

export async function deleteSale(saleId: string): Promise<void> {
  // Restore stock
  const { data: items } = await supabase.from("sale_items").select("*").eq("sale_id", saleId);
  for (const it of items ?? []) {
    const { data: prod } = await (supabase.from("products") as any)
      .select("stock_qty")
      .eq("id", it.product_id)
      .single();
    await (supabase.from("products") as any)
      .update({ stock_qty: (prod?.stock_qty ?? 0) + it.qty })
      .eq("id", it.product_id);
  }
  await supabase.from("sale_items").delete().eq("sale_id", saleId);
  const { error } = await supabase.from("sales").delete().eq("id", saleId);
  if (error) throw error;
}
