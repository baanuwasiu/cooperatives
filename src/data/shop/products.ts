export type Product = {
  id: number;
  sku: string;
  name: string;
  supplierId: number;
  supplierName: string;
  productImage?: string;
  costPrice: number;
  unit: string;
  salesMargin: number;
  sellingPrice: number;
  quantityPurchased: number;
  quantityInStock: number;
  totalAmount: number;
  status: "available" | "discontinued";
  createdAt: string;
  lastRestockedAt?: string;
};

export function generateNextSku(products: Product[]): string {
  const nums = products
    .map((p) => {
      const m = p.sku.match(/^SKU-(\d+)$/);
      return m ? parseInt(m[1], 10) : 0;
    })
    .filter(Boolean);
  const next = nums.length > 0 ? Math.max(...nums) + 1 : 1001;
  return `SKU-${next}`;
}

export function calculateSellingPrice(cost: number, margin: number): number {
  return cost * (1 + margin / 100);
}

export function calculateTotalAmount(cost: number, quantity: number): number {
  return cost * quantity;
}

export const initialProducts: Product[] = [
  {
    id: 1,
    sku: "SKU-1001",
    name: "Premium Rice 50kg",
    supplierId: 3,
    supplierName: "AgriFresh Distributors",
    productImage: "https://images.unsplash.com/photo-1586201375761-83865001e31c?w=800&h=800&fit=crop",
    costPrice: 25000,
    unit: "bag",
    salesMargin: 15,
    sellingPrice: 28750,
    quantityPurchased: 100,
    quantityInStock: 85,
    totalAmount: 2500000,
    status: "available",
    createdAt: "2024-01-15",
    lastRestockedAt: "2024-02-20",
  },
  {
    id: 2,
    sku: "SKU-1002",
    name: "Vegetable Oil 25L",
    supplierId: 3,
    supplierName: "AgriFresh Distributors",
    productImage: "https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?w=800&h=800&fit=crop",
    costPrice: 18000,
    unit: "carton",
    salesMargin: 20,
    sellingPrice: 21600,
    quantityPurchased: 50,
    quantityInStock: 32,
    totalAmount: 900000,
    status: "available",
    createdAt: "2024-01-20",
    lastRestockedAt: "2024-03-01",
  },
  {
    id: 3,
    sku: "SKU-1003",
    name: "NPK Fertilizer 50kg",
    supplierId: 3,
    supplierName: "AgriFresh Distributors",
    productImage: "https://images.unsplash.com/photo-1625246333195-78d9c38ad449?w=800&h=800&fit=crop",
    costPrice: 15000,
    unit: "bag",
    salesMargin: 18,
    sellingPrice: 17700,
    quantityPurchased: 200,
    quantityInStock: 145,
    totalAmount: 3000000,
    status: "available",
    createdAt: "2023-12-10",
    lastRestockedAt: "2024-02-15",
  },
  {
    id: 4,
    sku: "SKU-1004",
    name: "Office Paper A4 (Ream)",
    supplierId: 1,
    supplierName: "Global Supplies Ltd.",
    productImage: "https://images.unsplash.com/photo-1586075010923-2dd4570fb338?w=800&h=800&fit=crop",
    costPrice: 3500,
    unit: "ream",
    salesMargin: 25,
    sellingPrice: 4375,
    quantityPurchased: 300,
    quantityInStock: 180,
    totalAmount: 1050000,
    status: "available",
    createdAt: "2024-02-01",
    lastRestockedAt: "2024-03-05",
  },
  {
    id: 5,
    sku: "SKU-1005",
    name: "Cleaning Detergent 5L",
    supplierId: 1,
    supplierName: "Global Supplies Ltd.",
    productImage: "https://images.unsplash.com/photo-1585421514738-01798e348b17?w=800&h=800&fit=crop",
    costPrice: 4200,
    unit: "gallon",
    salesMargin: 30,
    sellingPrice: 5460,
    quantityPurchased: 80,
    quantityInStock: 55,
    totalAmount: 336000,
    status: "available",
    createdAt: "2024-01-25",
    lastRestockedAt: "2024-02-28",
  },
  {
    id: 6,
    sku: "SKU-1006",
    name: "Hand Sanitizer 500ml",
    supplierId: 1,
    supplierName: "Global Supplies Ltd.",
    productImage: "https://images.unsplash.com/photo-1584744982493-05b0656b0a1f?w=800&h=800&fit=crop",
    costPrice: 1500,
    unit: "bottle",
    salesMargin: 40,
    sellingPrice: 2100,
    quantityPurchased: 150,
    quantityInStock: 0,
    totalAmount: 225000,
    status: "discontinued",
    createdAt: "2023-10-15",
    lastRestockedAt: "2023-12-10",
  },
  {
    id: 7,
    sku: "SKU-1007",
    name: "Cement 50kg",
    supplierId: 2,
    supplierName: "Prime Equipment Co.",
    productImage: "https://images.unsplash.com/photo-1589939705384-5185137a7f0f?w=800&h=800&fit=crop",
    costPrice: 4500,
    unit: "bag",
    salesMargin: 12,
    sellingPrice: 5040,
    quantityPurchased: 500,
    quantityInStock: 320,
    totalAmount: 2250000,
    status: "available",
    createdAt: "2024-01-05",
    lastRestockedAt: "2024-03-10",
  },
  {
    id: 8,
    sku: "SKU-1008",
    name: "Maize Seeds 10kg",
    supplierId: 3,
    supplierName: "AgriFresh Distributors",
    productImage: "https://images.unsplash.com/photo-1574943320219-553eb213f72d?w=800&h=800&fit=crop",
    costPrice: 8000,
    unit: "bag",
    salesMargin: 22,
    sellingPrice: 9760,
    quantityPurchased: 120,
    quantityInStock: 95,
    totalAmount: 960000,
    status: "available",
    createdAt: "2023-11-20",
    lastRestockedAt: "2024-01-30",
  },
  {
    id: 9,
    sku: "SKU-1009",
    name: "Printer Ink Cartridge (Black)",
    supplierId: 5,
    supplierName: "TechPoint Solutions",
    productImage: "https://images.unsplash.com/photo-1612815154858-60aa4c59eaa6?w=800&h=800&fit=crop",
    costPrice: 12000,
    unit: "piece",
    salesMargin: 35,
    sellingPrice: 16200,
    quantityPurchased: 40,
    quantityInStock: 28,
    totalAmount: 480000,
    status: "available",
    createdAt: "2024-02-10",
    lastRestockedAt: "2024-03-01",
  },
  {
    id: 10,
    sku: "SKU-1010",
    name: "Safety Helmets (Pack of 6)",
    supplierId: 2,
    supplierName: "Prime Equipment Co.",
    productImage: "https://images.unsplash.com/photo-1589939705384-5185137a7f0f?w=800&h=800&fit=crop",
    costPrice: 18000,
    unit: "pack",
    salesMargin: 28,
    sellingPrice: 23040,
    quantityPurchased: 25,
    quantityInStock: 12,
    totalAmount: 450000,
    status: "available",
    createdAt: "2024-01-18",
  },
];
