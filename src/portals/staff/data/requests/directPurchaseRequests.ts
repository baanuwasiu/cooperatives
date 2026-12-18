export type DirectPurchaseItem = {
  productId: number;
  productName: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  totalAmount: number;
};

export type DirectPurchaseStatus = "pending" | "approved" | "rejected" | "paid" | "fulfilled";

export type DirectPurchaseRequest = {
  id: number;
  requesterName: string;
  email: string;
  phone: string;
  requestDate: string;
  status: DirectPurchaseStatus;
  items: DirectPurchaseItem[];
  totalAmount: number;
  approvalNumber?: string;
  remarks?: string;
  paymentConfirmed: boolean;
  paymentConfirmedBy?: string;
  fulfilled: boolean;
  fulfilledBy?: string;
  fulfilledAt?: string;
};

let approvalCounter = 4; // next sequential number

export function generateApprovalNumber(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const seq = String(approvalCounter++).padStart(3, "0");
  return `APR-${y}${m}${d}-${seq}`;
}

export const initialDirectPurchaseRequests: DirectPurchaseRequest[] = [
  {
    id: 1,
    requesterName: "Emeka Okafor",
    email: "emeka.okafor@email.com",
    phone: "08012345678",
    requestDate: "2026-03-01",
    status: "fulfilled",
    items: [
      { productId: 1, productName: "Premium Rice 50kg", sku: "SKU-1001", quantity: 2, unitPrice: 28750, totalAmount: 57500 },
      { productId: 4, productName: "Office Paper A4 (Ream)", sku: "SKU-1004", quantity: 5, unitPrice: 4375, totalAmount: 21875 },
    ],
    totalAmount: 79375,
    approvalNumber: "APR-20260301-001",
    paymentConfirmed: true,
    paymentConfirmedBy: "Admin Bello",
    fulfilled: true,
    fulfilledBy: "Store Staff Adamu",
    fulfilledAt: "2026-03-02",
  },
  {
    id: 2,
    requesterName: "Grace Adeyemi",
    email: "grace.adeyemi@email.com",
    phone: "08098765432",
    requestDate: "2026-03-03",
    status: "paid",
    items: [
      { productId: 7, productName: "Cement 50kg", sku: "SKU-1007", quantity: 10, unitPrice: 5040, totalAmount: 50400 },
    ],
    totalAmount: 50400,
    approvalNumber: "APR-20260303-002",
    paymentConfirmed: true,
    paymentConfirmedBy: "Admin Bello",
    fulfilled: false,
  },
  {
    id: 3,
    requesterName: "Fatima Suleiman",
    email: "fatima.s@email.com",
    phone: "07033344455",
    requestDate: "2026-03-05",
    status: "approved",
    items: [
      { productId: 3, productName: "NPK Fertilizer 50kg", sku: "SKU-1003", quantity: 3, unitPrice: 17700, totalAmount: 53100 },
      { productId: 8, productName: "Maize Seeds 10kg", sku: "SKU-1008", quantity: 2, unitPrice: 9760, totalAmount: 19520 },
    ],
    totalAmount: 72620,
    approvalNumber: "APR-20260305-003",
    paymentConfirmed: false,
    fulfilled: false,
  },
  {
    id: 4,
    requesterName: "John Doe",
    email: "johndoe@cooperative.ng",
    phone: "09011223344",
    requestDate: "2026-03-07",
    status: "pending",
    items: [
      { productId: 5, productName: "Cleaning Detergent 5L", sku: "SKU-1005", quantity: 4, unitPrice: 5460, totalAmount: 21840 },
    ],
    totalAmount: 21840,
    paymentConfirmed: false,
    fulfilled: false,
  },
  {
    id: 5,
    requesterName: "Blessing Nwankwo",
    email: "blessing.n@email.com",
    phone: "08055667788",
    requestDate: "2026-03-08",
    status: "rejected",
    items: [
      { productId: 9, productName: "Printer Ink Cartridge (Black)", sku: "SKU-1009", quantity: 1, unitPrice: 16200, totalAmount: 16200 },
    ],
    totalAmount: 16200,
    remarks: "Item currently out of stock from supplier. Please re-submit later.",
    paymentConfirmed: false,
    fulfilled: false,
  },
];

export function getPendingDirectPurchaseCount(
  requests: DirectPurchaseRequest[] = initialDirectPurchaseRequests
): number {
  return requests.filter((r) => r.status === "pending").length;
}
