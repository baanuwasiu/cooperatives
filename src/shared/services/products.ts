import { uploadImage } from "./uploads";
import { supabase } from "@/shared/integrations/supabase/client";
import { apiRequest } from "@/shared/lib/api";

export type Product = {
  id: string;
  sku: string;
  name: string;
  description: string | null;
  supplier_id: string | null;
  image_url: string | null;
  unit: string;
  unit_cost: number;
  unit_price: number;
  sales_margin: number;
  stock_qty: number;
  quantity_purchased: number;
  last_restocked_at: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  /** Quantity received but not yet released by an approved journal. */
  pending_stock_qty?: number;
  /** pending | rejected | none, derived from receipt journals. */
  receipt_status?: "pending" | "rejected" | "none";
  /** True while a stock/value adjustment is awaiting journal approval. */
  pending_adjustment?: boolean;
  // Joined
  supplier_name?: string | null;
};

export type NewProductInput = {
  sku: string;
  name: string;
  supplier_id: string | null;
  image_url?: string | null;
  unit: string;
  unit_cost: number;
  sales_margin: number;
  stock_qty: number;
  quantity_purchased: number;
};

export type ReceiveGoodsInput = {
  product_id?: string;
  supplier_id?: string;
  approver_id: string;
  quantity: number;
  /** Total supplier invoice for this receipt, not the per-unit cost. */
  invoice_amount: number;
  sales_margin?: number;
  sku?: string;
  name?: string;
  unit?: string;
  image_url?: string | null;
  description?: string | null;
};

export type ReceiveGoodsResult = Product & {
  journal_entry_no: string;
  journal_entry_id: string;
  journal_status: string;
};

export async function receiveGoods(input: ReceiveGoodsInput): Promise<ReceiveGoodsResult> {
  return apiRequest<ReceiveGoodsResult>("/v1/products/receive/", {
    method: "POST",
    body: input,
  });
}

export type MatchableJournal = {
  id: string;
  entry_no: string;
  entry_date: string;
  narration: string;
  status: string;
  inventory_total: number;
  matched_amount: number;
  remaining_amount: number;
};

export type MatchStockInput = {
  journal_entry_id: string;
  product_id?: string;
  supplier_id?: string;
  quantity: number;
  /** Value being matched from the journal's Inventory debit. */
  invoice_amount: number;
  sales_margin?: number;
  sku?: string;
  name?: string;
  unit?: string;
  image_url?: string | null;
  description?: string | null;
};

export type MatchStockResult = Product & {
  journal_entry_no: string;
  journal_entry_id: string;
  journal_status: string;
  receipt_id: string;
};

export async function listMatchableJournals(): Promise<MatchableJournal[]> {
  return apiRequest<MatchableJournal[]>("/v1/products/matchable-journals/");
}

export async function matchStockToJournal(input: MatchStockInput): Promise<MatchStockResult> {
  return apiRequest<MatchStockResult>("/v1/products/match-journal/", {
    method: "POST",
    body: input,
  });
}

export type ProductAdjustmentKind = "write-off" | "stock-gain" | "revaluation";

export type ProductAdjustmentInput = {
  kind: ProductAdjustmentKind;
  reason: string;
  approver_id: string;
  quantity?: number;
  new_unit_cost?: number;
  new_unit_price?: number;
  notes?: string;
};

export type ProductAdjustmentResult = Product & {
  journal_entry_no: string;
  journal_entry_id: string;
  journal_status: string;
  adjustment_id: string;
};

export async function adjustProduct(
  productId: string,
  input: ProductAdjustmentInput,
): Promise<ProductAdjustmentResult> {
  return apiRequest<ProductAdjustmentResult>(
    `/v1/products/${encodeURIComponent(productId)}/adjust/`,
    { method: "POST", body: input },
  );
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function calcSellingPrice(cost: number, margin: number): number {
  // Keep monetary values at 2dp. JavaScript multiplication produces values such
  // as 55000.00000000001, which the Django DecimalField rejects on update.
  return roundMoney(cost * (1 + margin / 100));
}

export async function listProducts(): Promise<Product[]> {
  const [{ data: products, error: pErr }, { data: suppliers, error: sErr }] = await Promise.all([
    (supabase.from("products") as any).select("*").order("name", { ascending: true }),
    supabase.from("suppliers").select("id, name"),
  ]);
  if (pErr) throw pErr;
  if (sErr) throw sErr;
  const supMap = new Map((suppliers ?? []).map((s: any) => [s.id, s.name]));
  return (products ?? []).map((p: any) => ({
    ...p,
    supplier_name: p.supplier_id ? supMap.get(p.supplier_id) ?? null : null,
  })) as Product[];
}

export async function generateNextSku(): Promise<string> {
  const { data, error } = await (supabase.from("products") as any)
    .select("sku")
    .ilike("sku", "SKU-%");
  if (error) throw error;
  const nums = (data ?? [])
    .map((r: any) => {
      const m = r.sku?.match?.(/^SKU-(\d+)$/);
      return m ? parseInt(m[1], 10) : 0;
    })
    .filter(Boolean);
  const next = nums.length > 0 ? Math.max(...nums) + 1 : 1001;
  return `SKU-${next}`;
}

export async function createProduct(input: NewProductInput): Promise<Product> {
  const unit_cost = roundMoney(input.unit_cost);
  const unit_price = calcSellingPrice(unit_cost, input.sales_margin);
  const { data, error } = await (supabase.from("products") as any)
    .insert({ ...input, unit_cost, unit_price, is_active: true })
    .select("*")
    .single();
  if (error) throw error;
  return data as Product;
}

export async function updateProduct(id: string, patch: Partial<NewProductInput>): Promise<Product> {
  const next: any = { ...patch };
  if (patch.unit_cost !== undefined) {
    next.unit_cost = roundMoney(patch.unit_cost);
  }
  if (patch.unit_cost !== undefined && patch.sales_margin !== undefined) {
    next.unit_price = calcSellingPrice(next.unit_cost, patch.sales_margin);
  }
  // Address the row directly instead of going through the Supabase-style
  // adapter's update/select/single chain. That chain can turn field-level
  // validation errors into a bare "Request failed (400)".
  return apiRequest<Product>(`/v1/products/${encodeURIComponent(id)}/`, {
    method: "PATCH",
    body: next,
  });
}

export async function setProductActive(id: string, is_active: boolean): Promise<void> {
  const { error } = await (supabase.from("products") as any)
    .update({ is_active })
    .eq("id", id);
  if (error) throw error;
}

export async function adjustProductStock(
  items: { productId: string | null; quantity: number }[],
  direction: "decrease" | "increase",
): Promise<void> {
  const quantities = new Map<string, number>();
  for (const item of items) {
    if (!item.productId) continue;
    const quantity = Math.floor(Number(item.quantity) || 0);
    if (quantity > 0) quantities.set(item.productId, (quantities.get(item.productId) ?? 0) + quantity);
  }
  if (quantities.size === 0) return;

  const ids = Array.from(quantities.keys());
  const { data, error } = await (supabase.from("products") as any)
    .select("id, name, stock_qty")
    .in("id", ids);
  if (error) throw error;
  const products = new Map<string, { id: string; name: string; stock_qty: number }>(
    (data ?? []).map((product: any) => [product.id, product]),
  );
  for (const [id, quantity] of quantities) {
    const product = products.get(id);
    if (!product) throw new Error("A requested product is no longer available in inventory.");
    if (direction === "decrease" && Number(product.stock_qty) < quantity) {
      throw new Error(`Insufficient stock for ${product.name}: ${product.stock_qty} available, ${quantity} requested.`);
    }
  }

  const changed: { id: string; previous: number; next: number }[] = [];
  try {
    for (const [id, quantity] of quantities) {
      const product = products.get(id);
      if (!product) continue;
      const previous = Number(product.stock_qty) || 0;
      const next = direction === "decrease" ? previous - quantity : previous + quantity;
      const { data: updated, error: updateError } = await (supabase.from("products") as any)
        .update({ stock_qty: next })
        .eq("id", id)
        .eq("stock_qty", previous)
        .select("id")
        .maybeSingle();
      if (updateError) throw updateError;
      if (!updated) throw new Error("Inventory changed while this order was being processed. Refresh and try again.");
      changed.push({ id, previous, next });
    }
  } catch (error) {
    for (const change of changed.reverse()) {
      await (supabase.from("products") as any)
        .update({ stock_qty: change.previous })
        .eq("id", change.id)
        .eq("stock_qty", change.next);
    }
    throw error;
  }
}

export async function restockProduct(
  id: string,
  qtyToAdd: number,
  newCost: number,
  salesMargin: number,
  currentPurchased: number
): Promise<void> {
  const unit_price = calcSellingPrice(newCost, salesMargin);
  const { data: row, error: fErr } = await (supabase.from("products") as any)
    .select("stock_qty")
    .eq("id", id)
    .single();
  if (fErr) throw fErr;
  const { error: uErr } = await (supabase.from("products") as any)
    .update({
      stock_qty: (row?.stock_qty ?? 0) + qtyToAdd,
      quantity_purchased: currentPurchased + qtyToAdd,
      unit_cost: newCost,
      unit_price,
      last_restocked_at: new Date().toISOString(),
    })
    .eq("id", id);
  if (uErr) throw uErr;
}

// ─── Public/Member shop view ──────────────────────────────────

export type ShopProduct = {
  id: string;             // real DB uuid
  sku: string;
  name: string;
  productImage: string | null;
  sellingPrice: number;
  unit: string;
  quantityInStock: number;
  supplierName: string | null;
  status: "available" | "discontinued";
};

/** Returns active, in-stock products formatted for the public/member shop UI. */
export async function listShopProducts(): Promise<ShopProduct[]> {
  return apiRequest<ShopProduct[]>("/v1/shop/products/");
}

// ─── Product image upload ─────────────────────────────────────

const PRODUCT_IMAGE_BUCKET = "product-images";
const SIGNED_URL_TTL = 60 * 60 * 24 * 365 * 5; // 5 years

/**
 * Uploads a product image and returns a stable URL to store on the product.
 *
 * The image now lives on the Django backend rather than Supabase Storage, so the returned
 * URL does not expire and needs no renewal.
 */
export async function uploadProductImage(file: File): Promise<string> {
  const uploaded = await uploadImage("product-images", file);
  return uploaded.url;
}

/** Fallback image shown when a product has no picture. */
export const PRODUCT_PLACEHOLDER_IMAGE = "/product-placeholder.svg";
