export type Supplier = {
  id: number;
  vendorId: string;
  companyName: string;
  servicesOffered: string;
  contactPerson: string;
  contactPhone: string;
  contactEmail: string;
  address: string;
  bankName: string;
  bankAccountName: string;
  bankAccountNumber: string;
  balance: number;
  status: "active" | "inactive";
  createdAt: string;
};

export function generateNextVendorId(suppliers: Supplier[]): string {
  const nums = suppliers
    .map((s) => {
      const m = s.vendorId.match(/^V-(\d+)$/);
      return m ? parseInt(m[1], 10) : 0;
    })
    .filter(Boolean);
  const next = nums.length > 0 ? Math.max(...nums) + 1 : 1001;
  return `V-${next}`;
}

export const initialSuppliers: Supplier[] = [
  {
    id: 1,
    vendorId: "V-1003",
    companyName: "Global Supplies Ltd.",
    servicesOffered: "Office supplies, cleaning materials",
    contactPerson: "James Okonkwo",
    contactPhone: "08012345678",
    contactEmail: "james@globalsupplies.com",
    address: "12 Marina Rd, Lagos",
    bankName: "First Bank",
    bankAccountName: "Global Supplies Ltd.",
    bankAccountNumber: "2011234567",
    balance: 15000,
    status: "active",
    createdAt: "2023-06-15",
  },
  {
    id: 2,
    vendorId: "V-1010",
    companyName: "Prime Equipment Co.",
    servicesOffered: "Heavy equipment rental, maintenance",
    contactPerson: "Amina Bello",
    contactPhone: "08098765432",
    contactEmail: "amina@primeequip.com",
    address: "45 Industrial Ave, Abuja",
    bankName: "Zenith Bank",
    bankAccountName: "Prime Equipment Co.",
    bankAccountNumber: "1014567890",
    balance: 25000,
    status: "active",
    createdAt: "2023-08-20",
  },
  {
    id: 3,
    vendorId: "V-1015",
    companyName: "AgriFresh Distributors",
    servicesOffered: "Fertilizer, seeds, farm inputs",
    contactPerson: "Chidi Eze",
    contactPhone: "07055544433",
    contactEmail: "chidi@agrifresh.ng",
    address: "8 Market St, Enugu",
    bankName: "UBA",
    bankAccountName: "AgriFresh Distributors",
    bankAccountNumber: "1032345678",
    balance: 27000,
    status: "active",
    createdAt: "2023-04-10",
  },
  {
    id: 4,
    vendorId: "V-1022",
    companyName: "Citywide Logistics Ltd.",
    servicesOffered: "Transport, warehousing",
    contactPerson: "Fatima Yusuf",
    contactPhone: "09011223344",
    contactEmail: "fatima@citywide.com",
    address: "22 Express Way, Kano",
    bankName: "GTBank",
    bankAccountName: "Citywide Logistics Ltd.",
    bankAccountNumber: "0123456789",
    balance: 0,
    status: "active",
    createdAt: "2024-01-05",
  },
  {
    id: 5,
    vendorId: "V-1028",
    companyName: "TechPoint Solutions",
    servicesOffered: "Software licensing, IT support",
    contactPerson: "David Adeyemi",
    contactPhone: "08133445566",
    contactEmail: "david@techpoint.io",
    address: "15 Tech Hub, Victoria Island",
    bankName: "Access Bank",
    bankAccountName: "TechPoint Solutions Ltd.",
    bankAccountNumber: "0098765432",
    balance: 40000,
    status: "active",
    createdAt: "2023-11-18",
  },
  {
    id: 6,
    vendorId: "V-1034",
    companyName: "Sunrise Stationery & Print",
    servicesOffered: "Printing, stationery, branding",
    contactPerson: "Grace Nwosu",
    contactPhone: "07066778899",
    contactEmail: "grace@sunriseprint.com",
    address: "3 Paper Lane, Ibadan",
    bankName: "Stanbic IBTC",
    bankAccountName: "Sunrise Stationery & Print",
    bankAccountNumber: "0045678901",
    balance: 6000,
    status: "inactive",
    createdAt: "2022-09-01",
  },
  {
    id: 7,
    vendorId: "V-1040",
    companyName: "Guardian Security Services",
    servicesOffered: "Security guards, surveillance systems",
    contactPerson: "Musa Ibrahim",
    contactPhone: "08077889900",
    contactEmail: "musa@guardian.ng",
    address: "7 Secure Blvd, Port Harcourt",
    bankName: "Fidelity Bank",
    bankAccountName: "Guardian Security Services",
    bankAccountNumber: "5012345678",
    balance: 12000,
    status: "active",
    createdAt: "2023-03-22",
  },
];
