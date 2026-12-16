// types/navigation.ts
import { LucideIcon } from "lucide-react";
import {
  LayoutDashboard,
  BookText,
  Users,
  ShoppingCart,
  Landmark,
  ClipboardList,
  CreditCard,
  BookOpenText,
  FileText,
  Box,
  Warehouse,
  Wallet,
  ListChecks,
  CircleDollarSign,
  NotebookPen,
  ScrollText,
  UserCog,
  FileSearch,
  BarChart3,
  PieChart,
  LogOut,
  Settings,
  UserPlus,
  ArrowDownUp,
  Banknote,
  PackageCheck,
  HandHelping,
  KeyRound,
  MessageSquare,
} from "lucide-react";
import type { LedgerConfig } from "@/portals/staff/context/LedgerConfigContext";
import type { AppRole } from "@/shared/AuthContext";

export type NavigationItem = {
  title: string;
  icon: LucideIcon;
  path?: string;
  children?: NavigationItem[];
  /** Roles that may see this item. Omitted means every staff role. */
  roles?: AppRole[];
};

/**
 * External auditors use the fixed External Auditor role map defined by these
 * arrays: Dashboard, Members (Member Ledgers), Ledgers, Loan Requests, Credit
 * Sales Requests, Stockroom, Suppliers, Chart of Accounts, the read-only
 * Journal pages and Reports. There is no per-account module selection, so a
 * permitted page never loses a dependency another page needs.
 */
const ALL_STAFF: AppRole[] = [
  "super_admin", "admin", "accountant", "auditor", "external_auditor", "store_keeper",
];
const DASHBOARD_ROLES: AppRole[] = [
  "super_admin", "admin", "accountant", "auditor", "store_keeper",
];
const FINANCE: AppRole[] = ["super_admin", "admin", "accountant"];
const FINANCE_AUDIT: AppRole[] = [
  "super_admin", "admin", "accountant", "auditor", "external_auditor",
];
const ADMIN: AppRole[] = ["super_admin", "admin"];
const SUPER_ADMIN: AppRole[] = ["super_admin"];

// Icon map for dynamically created types - falls back to FileText
const CATEGORY_ICONS: Record<string, LucideIcon> = {
  savings: Wallet,
  loans: Landmark,
  "credit-sales": ShoppingCart,
  payables: CreditCard,
};

const TYPE_ICONS: Record<string, LucideIcon> = {
  regular: ClipboardList,
  special: FileText,
  ram: BookOpenText,
  administrator: BarChart3,
  monthly: Wallet,
  target: PieChart,
};

function buildLedgerNav(config: LedgerConfig): NavigationItem[] {
  const children: NavigationItem[] = [];

  for (const category of config.categories) {
    const catIcon = CATEGORY_ICONS[category.slug] || FileText;

    if (category.types.length === 1 && category.types[0].slug === "default") {
      // Single-type categories render as direct links
      children.push({
        title: category.label,
        icon: catIcon,
        path: `/staff/ledgers/${category.slug}/default`,
        roles: ALL_STAFF,
      });
    } else {
      // Multi-type categories render as expandable groups
      children.push({
        title: category.label,
        icon: catIcon,
        roles: ALL_STAFF,
        children: category.types.map((type) => ({
          title: type.label,
          icon: TYPE_ICONS[type.slug] || FileText,
          path: `/staff/ledgers/${category.slug}/${type.slug}`,
          roles: ALL_STAFF,
        })),
      });
    }
  }

  return children;
}

function buildLoanServicesNav(config: LedgerConfig): NavigationItem[] {
  const loansCategory = config.categories.find((c) => c.slug === "loans");
  if (!loansCategory) return [];
  return loansCategory.types.map((type) => ({
    title: type.label,
    icon: TYPE_ICONS[type.slug] || FileText,
    path: `/staff/loans/${type.slug}`,
    roles: FINANCE_AUDIT,
  }));
}

function buildCreditServicesNav(config: LedgerConfig): NavigationItem[] {
  // The seeded ledger group is slugged "purchases" but presented to staff as
  // Credit Services. Some installations may already use "credit-sales"; accept
  // both so the group never renders empty.
  const creditCategory = config.categories.find(
    (c) => c.slug === "credit-sales" || c.slug === "purchases",
  );
  if (!creditCategory) {
    return [{
      title: "Credit Sales",
      icon: ShoppingCart,
      path: "/staff/credit-services/credit-sales",
      roles: ALL_STAFF,
    }];
  }
  return creditCategory.types.map((type) => ({
    title: type.label,
    icon: TYPE_ICONS[type.slug] || ShoppingCart,
    path: `/staff/credit-services/${type.slug}`,
    roles: ALL_STAFF,
  }));
}

export function buildNavItems(config: LedgerConfig): NavigationItem[] {
  return [
    {
      title: "Dashboard",
      icon: LayoutDashboard,
      path: "/staff",
      roles: DASHBOARD_ROLES,
    },
    {
      title: "Members",
      icon: Users,
      roles: ALL_STAFF,
      children: [
        { title: "Member Ledgers", icon: BookText, path: "/staff/ledgers/members", roles: ALL_STAFF },
        { title: "Assist Member", icon: HandHelping, path: "/staff/assist", roles: ALL_STAFF },
      ],
    },
    {
      title: "Ledgers",
      icon: BookText,
      roles: ALL_STAFF,
      children: buildLedgerNav(config),
    },
    {
      title: "Loan Requests",
      icon: Landmark,
      roles: FINANCE_AUDIT,
      children: buildLoanServicesNav(config),
    },
    {
      title: "Credit Sales Requests",
      icon: ShoppingCart,
      roles: ALL_STAFF,
      children: buildCreditServicesNav(config),
    },
    {
      title: "Stockroom",
      icon: Box,
      roles: ALL_STAFF,
      children: [
        { title: "Products", icon: Box, path: "/staff/stockroom/products", roles: ALL_STAFF },
        { title: "Credit Sales Orders", icon: ShoppingCart, path: "/staff/stockroom/sales", roles: ALL_STAFF },
        { title: "Direct Sales", icon: PackageCheck, path: "/staff/stockroom/direct-sales", roles: ALL_STAFF },
      ],
    },
    {
      title: "Suppliers & Vendors",
      icon: Warehouse,
      path: "/staff/suppliers",
      roles: ALL_STAFF,
    },
    {
      title: "Chart of Accounts",
      icon: CircleDollarSign,
      path: "/staff/accounts",
      roles: FINANCE_AUDIT,
    },
    {
      title: "Member Requests",
      icon: ListChecks,
      roles: ALL_STAFF,
      children: [
        { title: "Registration", icon: UserPlus, path: "/staff/requests/registration", roles: ALL_STAFF },
        { title: "Savings Recovery Changes", icon: ArrowDownUp, path: "/staff/requests/savings-recovery", roles: ALL_STAFF },
        { title: "Balance Offsets", icon: ArrowDownUp, path: "/staff/requests/offsets", roles: ALL_STAFF },
        { title: "Withdrawals", icon: Banknote, path: "/staff/requests/withdrawals", roles: ALL_STAFF },
        { title: "Direct Deposits", icon: Wallet, path: "/staff/requests/direct-deposits", roles: ALL_STAFF },
        { title: "Direct Purchases", icon: PackageCheck, path: "/staff/requests/direct-purchases", roles: ALL_STAFF },
        { title: "Membership Exits", icon: LogOut, path: "/staff/requests/membership-exits", roles: ALL_STAFF },
        { title: "Password Resets", icon: KeyRound, path: "/staff/requests/password-resets", roles: ALL_STAFF },
      ],
    },
    {
      title: "Payments",
      icon: NotebookPen,
      roles: ALL_STAFF,
      children: [
        { title: "Payment Register", icon: NotebookPen, path: "/staff/payments", roles: ALL_STAFF },
        { title: "Payment Approvals", icon: CreditCard, path: "/staff/requests/payments", roles: ALL_STAFF },
      ],
    },
    {
      title: "Journal",
      icon: ScrollText,
      roles: FINANCE_AUDIT,
      children: [
        { title: "Journal Entries", icon: FileText, path: "/staff/journal/entries", roles: FINANCE_AUDIT },
        { title: "Journal Approvals", icon: ScrollText, path: "/staff/requests/journal", roles: ALL_STAFF },
        { title: "Dividend Process", icon: FileText, path: "/staff/journal/dividend", roles: ALL_STAFF },
        { title: "Recoveries", icon: FileText, path: "/staff/journal/recoveries", roles: FINANCE_AUDIT },
        { title: "Reconciliation", icon: Landmark, path: "/staff/journal/reconciliation", roles: FINANCE_AUDIT },
      ],
    },
    {
      title: "Reports",
      icon: FileSearch,
      roles: FINANCE_AUDIT,
      children: [
        { title: "Trial Balance", icon: FileText, path: "/staff/reports/trial-balance", roles: FINANCE_AUDIT },
        { title: "Income Statement", icon: FileText, path: "/staff/reports/income-statement", roles: FINANCE_AUDIT },
        { title: "Financial Position", icon: FileText, path: "/staff/reports/financial-position", roles: FINANCE_AUDIT },
      ],
    },
    {
      title: "Administration",
      icon: Settings,
      roles: FINANCE,
      children: [
        { title: "Users & Roles", icon: UserCog, path: "/staff/users/profiles", roles: ADMIN },
        { title: "Software Licensing", icon: Wallet, path: "/staff/software-licensing", roles: FINANCE },
        { title: "Software Billing", icon: CreditCard, path: "/staff/software-billing", roles: SUPER_ADMIN },
        { title: "Feedback & Insights", icon: MessageSquare, path: "/staff/feedback", roles: SUPER_ADMIN },
        { title: "Settings", icon: Settings, path: "/staff/settings", roles: FINANCE },
      ],
    },
  ];
}

/**
 * Remove navigation entries the signed-in roles may not see.
 *
 * Group entries survive only while at least one child survives. This keeps the
 * menu aligned with route guards and avoids empty accordion headers.
 */
export function filterNavigation(items: NavigationItem[], roles: string[]): NavigationItem[] {
  const allowed = new Set(roles);
  const result: NavigationItem[] = [];

  for (const item of items) {
    if (item.roles?.length && !item.roles.some((role) => allowed.has(role))) {
      continue;
    }
    if (item.children?.length) {
      const children = filterNavigation(item.children, roles);
      if (children.length === 0) continue;
      result.push({ ...item, children });
    } else if (item.path) {
      result.push(item);
    }
  }

  return result;
}

// Keep NAV_ITEMS as a static fallback (won't be used by sidebar anymore)
export const NAV_ITEMS: NavigationItem[] = buildNavItems({
  categories: [
    { slug: "savings", label: "Savings", types: [{ slug: "monthly", label: "Monthly Savings" }, { slug: "target", label: "Target Savings" }] },
    { slug: "loans", label: "Loans", types: [{ slug: "regular", label: "Regular Loans" }, { slug: "special", label: "Special Loans" }, { slug: "ram", label: "Ram Loans" }, { slug: "administrator", label: "Administrator Loans" }] },
    { slug: "credit-sales", label: "Credit Sales", types: [{ slug: "default", label: "Credit Sales" }] },
    { slug: "payables", label: "Account Payables", types: [{ slug: "default", label: "Account Payables" }] },
  ],
});
