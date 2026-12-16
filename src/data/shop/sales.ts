export type Sale = {
  id: number;
  saleId: string; // e.g. "SALE-2024-001"
  date: string; // ISO date string
  productId: number;
  productName: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  totalAmount: number;
  customerType: "member" | "direct";
  customerId?: string; // memberId if member (credit sale)
  customerName: string;
  paymentMethod: "transfer"; // Only bank transfer for direct sales
  soldBy: string;
};

export function generateNextSaleId(sales: Sale[], date: Date): string {
  const year = date.getFullYear();
  const yearSales = sales.filter((s) => s.saleId.startsWith(`SALE-${year}-`));
  
  const nums = yearSales
    .map((s) => {
      const m = s.saleId.match(/^SALE-\d{4}-(\d+)$/);
      return m ? parseInt(m[1], 10) : 0;
    })
    .filter(Boolean);
  
  const next = nums.length > 0 ? Math.max(...nums) + 1 : 1;
  return `SALE-${year}-${String(next).padStart(3, "0")}`;
}

// Date range helpers
export function getToday(): { start: Date; end: Date } {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const end = new Date(today);
  end.setHours(23, 59, 59, 999);
  return { start: today, end };
}

export function getThisWeek(): { start: Date; end: Date } {
  const today = new Date();
  const dayOfWeek = today.getDay();
  const start = new Date(today);
  start.setDate(today.getDate() - dayOfWeek);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  end.setHours(23, 59, 59, 999);
  return { start, end };
}

export function getThisMonth(): { start: Date; end: Date } {
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), 1);
  const end = new Date(today.getFullYear(), today.getMonth() + 1, 0, 23, 59, 59, 999);
  return { start, end };
}

export function getThisQuarter(): { start: Date; end: Date } {
  const today = new Date();
  const quarter = Math.floor(today.getMonth() / 3);
  const start = new Date(today.getFullYear(), quarter * 3, 1);
  const end = new Date(today.getFullYear(), (quarter + 1) * 3, 0, 23, 59, 59, 999);
  return { start, end };
}

export function getThisYear(): { start: Date; end: Date } {
  const today = new Date();
  const start = new Date(today.getFullYear(), 0, 1);
  const end = new Date(today.getFullYear(), 11, 31, 23, 59, 59, 999);
  return { start, end };
}

// Mock sales data - 30 records spanning last 3 months
export const initialSales: Sale[] = [
  // March 2026
  {
    id: 1, saleId: "SALE-2026-001", date: "2026-03-01", productId: 1,
    productName: "Premium Rice 50kg", sku: "SKU-1001", quantity: 5,
    unitPrice: 28750, totalAmount: 143750, customerType: "member",
    customerId: "CMS001", customerName: "Aisha Bello",
    paymentMethod: "transfer", soldBy: "Admin User",
  },
  {
    id: 2, saleId: "SALE-2026-002", date: "2026-03-02", productId: 2,
    productName: "Vegetable Oil 25L", sku: "SKU-1002", quantity: 3,
    unitPrice: 21600, totalAmount: 64800, customerType: "direct",
    customerName: "Ibrahim Suleiman", paymentMethod: "transfer", soldBy: "Admin User",
  },
  {
    id: 3, saleId: "SALE-2026-003", date: "2026-03-03", productId: 3,
    productName: "NPK Fertilizer 50kg", sku: "SKU-1003", quantity: 10,
    unitPrice: 17700, totalAmount: 177000, customerType: "member",
    customerId: "CMS003", customerName: "Mary Omondi",
    paymentMethod: "transfer", soldBy: "Admin User",
  },
  {
    id: 4, saleId: "SALE-2026-004", date: "2026-03-04", productId: 4,
    productName: "Office Paper A4 (Ream)", sku: "SKU-1004", quantity: 20,
    unitPrice: 4375, totalAmount: 87500, customerType: "member",
    customerId: "CMS002", customerName: "John Doe",
    paymentMethod: "transfer", soldBy: "Admin User",
  },
  {
    id: 5, saleId: "SALE-2026-005", date: "2026-03-05", productId: 7,
    productName: "Cement 50kg", sku: "SKU-1007", quantity: 25,
    unitPrice: 5040, totalAmount: 126000, customerType: "direct",
    customerName: "Chukwudi Eze", paymentMethod: "transfer", soldBy: "Admin User",
  },
  {
    id: 6, saleId: "SALE-2026-006", date: "2026-03-06", productId: 5,
    productName: "Cleaning Detergent 5L", sku: "SKU-1005", quantity: 8,
    unitPrice: 5460, totalAmount: 43680, customerType: "member",
    customerId: "CMS001", customerName: "Aisha Bello",
    paymentMethod: "transfer", soldBy: "Admin User",
  },
  {
    id: 7, saleId: "SALE-2026-007", date: "2026-03-07", productId: 8,
    productName: "Maize Seeds 10kg", sku: "SKU-1008", quantity: 6,
    unitPrice: 9760, totalAmount: 58560, customerType: "direct",
    customerName: "Fatima Hassan", paymentMethod: "transfer", soldBy: "Admin User",
  },
  {
    id: 8, saleId: "SALE-2026-008", date: "2026-03-08", productId: 1,
    productName: "Premium Rice 50kg", sku: "SKU-1001", quantity: 3,
    unitPrice: 28750, totalAmount: 86250, customerType: "member",
    customerId: "CMS003", customerName: "Mary Omondi",
    paymentMethod: "transfer", soldBy: "Admin User",
  },
  {
    id: 9, saleId: "SALE-2026-009", date: "2026-03-09", productId: 9,
    productName: "Printer Ink Cartridge (Black)", sku: "SKU-1009", quantity: 4,
    unitPrice: 16200, totalAmount: 64800, customerType: "direct",
    customerName: "Oluwaseun Adeyemi", paymentMethod: "transfer", soldBy: "Admin User",
  },
  // February 2026
  {
    id: 10, saleId: "SALE-2026-010", date: "2026-02-15", productId: 2,
    productName: "Vegetable Oil 25L", sku: "SKU-1002", quantity: 5,
    unitPrice: 21600, totalAmount: 108000, customerType: "member",
    customerId: "CMS001", customerName: "Aisha Bello",
    paymentMethod: "transfer", soldBy: "Admin User",
  },
  {
    id: 11, saleId: "SALE-2026-011", date: "2026-02-16", productId: 7,
    productName: "Cement 50kg", sku: "SKU-1007", quantity: 30,
    unitPrice: 5040, totalAmount: 151200, customerType: "direct",
    customerName: "Ahmed Musa", paymentMethod: "transfer", soldBy: "Admin User",
  },
  {
    id: 12, saleId: "SALE-2026-012", date: "2026-02-17", productId: 3,
    productName: "NPK Fertilizer 50kg", sku: "SKU-1003", quantity: 15,
    unitPrice: 17700, totalAmount: 265500, customerType: "member",
    customerId: "CMS002", customerName: "John Doe",
    paymentMethod: "transfer", soldBy: "Admin User",
  },
  {
    id: 13, saleId: "SALE-2026-013", date: "2026-02-18", productId: 4,
    productName: "Office Paper A4 (Ream)", sku: "SKU-1004", quantity: 30,
    unitPrice: 4375, totalAmount: 131250, customerType: "member",
    customerId: "CMS003", customerName: "Mary Omondi",
    paymentMethod: "transfer", soldBy: "Admin User",
  },
  {
    id: 14, saleId: "SALE-2026-014", date: "2026-02-20", productId: 10,
    productName: "Safety Helmets (Pack of 6)", sku: "SKU-1010", quantity: 2,
    unitPrice: 23040, totalAmount: 46080, customerType: "direct",
    customerName: "Ngozi Okafor", paymentMethod: "transfer", soldBy: "Admin User",
  },
  {
    id: 15, saleId: "SALE-2026-015", date: "2026-02-22", productId: 1,
    productName: "Premium Rice 50kg", sku: "SKU-1001", quantity: 7,
    unitPrice: 28750, totalAmount: 201250, customerType: "member",
    customerId: "CMS001", customerName: "Aisha Bello",
    paymentMethod: "transfer", soldBy: "Admin User",
  },
  {
    id: 16, saleId: "SALE-2026-016", date: "2026-02-25", productId: 5,
    productName: "Cleaning Detergent 5L", sku: "SKU-1005", quantity: 10,
    unitPrice: 5460, totalAmount: 54600, customerType: "direct",
    customerName: "Blessing Okoro", paymentMethod: "transfer", soldBy: "Admin User",
  },
  {
    id: 17, saleId: "SALE-2026-017", date: "2026-02-27", productId: 8,
    productName: "Maize Seeds 10kg", sku: "SKU-1008", quantity: 8,
    unitPrice: 9760, totalAmount: 78080, customerType: "member",
    customerId: "CMS003", customerName: "Mary Omondi",
    paymentMethod: "transfer", soldBy: "Admin User",
  },
  // January 2026
  {
    id: 18, saleId: "SALE-2026-018", date: "2026-01-10", productId: 1,
    productName: "Premium Rice 50kg", sku: "SKU-1001", quantity: 10,
    unitPrice: 28750, totalAmount: 287500, customerType: "member",
    customerId: "CMS002", customerName: "John Doe",
    paymentMethod: "transfer", soldBy: "Admin User",
  },
  {
    id: 19, saleId: "SALE-2026-019", date: "2026-01-12", productId: 7,
    productName: "Cement 50kg", sku: "SKU-1007", quantity: 40,
    unitPrice: 5040, totalAmount: 201600, customerType: "direct",
    customerName: "Emeka Obi", paymentMethod: "transfer", soldBy: "Admin User",
  },
  {
    id: 20, saleId: "SALE-2026-020", date: "2026-01-15", productId: 3,
    productName: "NPK Fertilizer 50kg", sku: "SKU-1003", quantity: 20,
    unitPrice: 17700, totalAmount: 354000, customerType: "member",
    customerId: "CMS001", customerName: "Aisha Bello",
    paymentMethod: "transfer", soldBy: "Admin User",
  },
  {
    id: 21, saleId: "SALE-2026-021", date: "2026-01-18", productId: 2,
    productName: "Vegetable Oil 25L", sku: "SKU-1002", quantity: 4,
    unitPrice: 21600, totalAmount: 86400, customerType: "direct",
    customerName: "Chiamaka Nwankwo", paymentMethod: "transfer", soldBy: "Admin User",
  },
  {
    id: 22, saleId: "SALE-2026-022", date: "2026-01-20", productId: 9,
    productName: "Printer Ink Cartridge (Black)", sku: "SKU-1009", quantity: 3,
    unitPrice: 16200, totalAmount: 48600, customerType: "member",
    customerId: "CMS003", customerName: "Mary Omondi",
    paymentMethod: "transfer", soldBy: "Admin User",
  },
  {
    id: 23, saleId: "SALE-2026-023", date: "2026-01-22", productId: 4,
    productName: "Office Paper A4 (Ream)", sku: "SKU-1004", quantity: 25,
    unitPrice: 4375, totalAmount: 109375, customerType: "member",
    customerId: "CMS002", customerName: "John Doe",
    paymentMethod: "transfer", soldBy: "Admin User",
  },
  {
    id: 24, saleId: "SALE-2026-024", date: "2026-01-25", productId: 10,
    productName: "Safety Helmets (Pack of 6)", sku: "SKU-1010", quantity: 3,
    unitPrice: 23040, totalAmount: 69120, customerType: "direct",
    customerName: "Tunde Adebayo", paymentMethod: "transfer", soldBy: "Admin User",
  },
  {
    id: 25, saleId: "SALE-2026-025", date: "2026-01-27", productId: 5,
    productName: "Cleaning Detergent 5L", sku: "SKU-1005", quantity: 6,
    unitPrice: 5460, totalAmount: 32760, customerType: "member",
    customerId: "CMS001", customerName: "Aisha Bello",
    paymentMethod: "transfer", soldBy: "Admin User",
  },
  {
    id: 26, saleId: "SALE-2026-026", date: "2026-01-28", productId: 8,
    productName: "Maize Seeds 10kg", sku: "SKU-1008", quantity: 5,
    unitPrice: 9760, totalAmount: 48800, customerType: "direct",
    customerName: "Grace Onyeka", paymentMethod: "transfer", soldBy: "Admin User",
  },
  {
    id: 27, saleId: "SALE-2026-027", date: "2026-01-30", productId: 1,
    productName: "Premium Rice 50kg", sku: "SKU-1001", quantity: 4,
    unitPrice: 28750, totalAmount: 115000, customerType: "member",
    customerId: "CMS003", customerName: "Mary Omondi",
    paymentMethod: "transfer", soldBy: "Admin User",
  },
  {
    id: 28, saleId: "SALE-2026-028", date: "2026-01-31", productId: 7,
    productName: "Cement 50kg", sku: "SKU-1007", quantity: 35,
    unitPrice: 5040, totalAmount: 176400, customerType: "direct",
    customerName: "Kunle Ajayi", paymentMethod: "transfer", soldBy: "Admin User",
  },
  {
    id: 29, saleId: "SALE-2026-029", date: "2026-02-05", productId: 3,
    productName: "NPK Fertilizer 50kg", sku: "SKU-1003", quantity: 12,
    unitPrice: 17700, totalAmount: 212400, customerType: "member",
    customerId: "CMS002", customerName: "John Doe",
    paymentMethod: "transfer", soldBy: "Admin User",
  },
  {
    id: 30, saleId: "SALE-2026-030", date: "2026-02-10", productId: 2,
    productName: "Vegetable Oil 25L", sku: "SKU-1002", quantity: 6,
    unitPrice: 21600, totalAmount: 129600, customerType: "direct",
    customerName: "Yusuf Mohammed", paymentMethod: "transfer", soldBy: "Admin User",
  },
];
