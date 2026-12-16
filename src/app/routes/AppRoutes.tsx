import { Routes, Route } from "react-router-dom";
import JournalEntries from "@/portals/staff/pages/journal/JournalEntries";
import Index from "@/portals/staff/pages/Index";
import MemberProfile from "@/portals/staff/pages/MemberProfile";
import NotFound from "@/pages/NotFound";
import Login from "@/portals/staff/pages/auth/Login";
import ForgotPassword from "@/portals/staff/pages/auth/ForgotPassword";
import LedgersMembers from "@/portals/staff/pages/ledgers/LedgersMembers";
import MemberLedgerProfile from "@/portals/staff/pages/ledgers/MemberLedgerProfile";
import Placeholder from "@/portals/staff/layouts/Placeholder";
import TrialBalance from "@/portals/staff/pages/reports/TrialBalance";
import IncomeStatement from "@/portals/staff/pages/reports/IncomeStatement";
import FinancialPosition from "@/portals/staff/pages/reports/FinancialPosition";
import Recoveries from "@/portals/staff/pages/journal/Recoveries";
import Reconciliation from "@/portals/staff/pages/journal/Reconciliation";
import LandingPage from "@/pages/LandingPage";

import StorePortal from "@/pages/store/StorePortal";
import ShopPortal from "@/pages/shop/ShopPortal";
import DynamicLedgerList from "@/portals/staff/pages/ledgers/DynamicLedgerList";
import DynamicLedgerStatement from "@/portals/staff/pages/ledgers/DynamicLedgerStatement";
import Settings from "@/portals/staff/pages/Settings";
import LoanRequests from "@/portals/staff/pages/loans/LoanRequests";
import CreditSalesRequests from "@/portals/staff/pages/credit-sales/CreditSalesRequests";
import RegistrationRequests from "@/portals/staff/pages/requests/RegistrationRequests";
import SavingsRecoveryRequests from "@/portals/staff/pages/requests/SavingsRecoveryRequests";
import OffsetRequests from "@/portals/staff/pages/requests/OffsetRequests";
import WithdrawalRequests from "@/portals/staff/pages/requests/WithdrawalRequests";
import DirectDepositRequests from "@/portals/staff/pages/requests/DirectDepositRequests";
import Suppliers from "@/portals/staff/pages/Suppliers";
import Products from "@/portals/staff/pages/stockroom/Products";
import Sales from "@/portals/staff/pages/stockroom/Sales";
import DirectPurchaseRequests from "@/portals/staff/pages/requests/DirectPurchaseRequests";
import JournalRequests from "@/portals/staff/pages/requests/JournalRequests";
import PaymentApprovalRequests from "@/portals/staff/pages/requests/PaymentApprovalRequests";
import MembershipExitRequests from "@/portals/staff/pages/requests/MembershipExitRequests";
import DividendProcess from "@/portals/staff/pages/journal/DividendProcess";
import PasswordResetRequests from "@/portals/staff/pages/requests/PasswordResetRequests";
import DirectSales from "@/portals/staff/pages/stockroom/DirectSales";
import Payments from "@/portals/staff/pages/payments/Payments";
import ChartOfAccounts from "@/portals/staff/pages/accounts/ChartOfAccounts";
import { AccountsProvider } from "@/portals/staff/context/AccountsContext";
import UserProfiles from "@/portals/staff/pages/users/UserProfiles";
import AssistMember from "@/portals/staff/pages/assist/AssistMember";
import SoftwareLicensing from "@/portals/staff/pages/software/SoftwareLicensing";
import SoftwareBilling from "@/portals/staff/pages/software/SoftwareBilling";
import FeedbackInbox from "@/portals/staff/pages/feedback/FeedbackInbox";

import { Navigate, useLocation } from "react-router-dom";
import StaffGuard from "./StaffGuard";
import MemberPortalRoutes from "@/portals/member/MemberPortal";
import { useAuth } from "@/shared/AuthContext";

const BlockAuditor = ({ children }: { children: JSX.Element }) => {
  const { isAuditor } = useAuth();
  return isAuditor ? <Navigate to="/staff" replace /> : children;
};

const RequireRoles = ({
  allow,
  children,
}: {
  allow: string[];
  children: JSX.Element;
}) => {
  const { user, roles } = useAuth();
  const effective = new Set<string>(roles);
  if ((user as any)?.is_superuser) effective.add("super_admin");
  return allow.some((role) => effective.has(role))
    ? children
    : <Navigate to="/staff" replace />;
};



/**
 * Old bookmarks point at /dashboard/*. Rewrite them to /staff/* rather than showing the
 * catch-all, so a saved link keeps working after the admin area moved.
 */
const LegacyDashboardRedirect = () => {
  const location = useLocation();
  const target = location.pathname.replace(/^\/dashboard/, "/staff");
  return <Navigate to={`${target}${location.search}`} replace />;
};

const AppRoutes = () => (
  <Routes>
    {/* Landing Page */}
    <Route path="/" element={<LandingPage />} />

    {/*
      Staff entry point â€” the only way into administration.
      `/admin` is unavailable: cPanel serves Django's admin there. `/staff` is short,
      memorable enough to bookmark, and says nothing to anyone who guesses it.
      Nothing member-facing links here; see the footer of LandingPage.

      `/staff` itself is the dashboard, declared below. It must NOT be redirected to the
      login screen here: React Router takes the first matching declaration, so a redirect
      at this position would shadow the dashboard and make it unreachable.
    */}
    {/* Old admin URLs. Kept so a bookmark or an emailed link does not 404. */}
    <Route path="/dashboard" element={<Navigate to="/staff" replace />} />
    <Route path="/dashboard/*" element={<LegacyDashboardRedirect />} />

    <Route path="/staff/login" element={<Login />} />
    <Route path="/staff/forgot-password" element={<ForgotPassword />} />

    {/* Legacy URLs -> the staff login. Public, so they must sit outside the guard. */}
    <Route path="/login" element={<Navigate to="/staff/login" replace />} />
    <Route path="/forgot-password" element={<Navigate to="/staff/forgot-password" replace />} />

    {/* Everything under /staff requires a staff login. One layout route guards them
        all, so a page added later cannot be left exposed by omission. */}
    <Route element={<StaffGuard />}>
    <Route path="/staff" element={<Index />} />
    <Route path="/staff/members" element={<Navigate to="/staff/ledgers/members" replace />} />
    <Route path="/staff/add-member" element={<Navigate to="/staff/ledgers/members" replace />} />
    <Route path="/staff/member/:id" element={<MemberProfile />} />
    <Route path="/staff/assist" element={<AssistMember />} />

    {/* Members Ledger & Profile */}
    <Route path="/staff/ledgers/members" element={<LedgersMembers />} />
    <Route path="/staff/ledgers/members/:id" element={<MemberLedgerProfile />} />

    {/* Dynamic Ledger Routes */}
    <Route path="/staff/ledgers/:category/:type" element={<DynamicLedgerList />} />
    <Route path="/staff/ledgers/:category/:type/:id" element={<DynamicLedgerStatement />} />

    {/* Loan Requests */}
    <Route path="/staff/loans/:type" element={<LoanRequests />} />

    {/* Credit Sales Requests */}
    <Route path="/staff/credit-services/:type" element={<CreditSalesRequests />} />

    {/* Settings */}
    <Route path="/staff/settings" element={<BlockAuditor><Settings /></BlockAuditor>} />
    <Route path="/staff/settings/ledgers" element={<BlockAuditor><Settings /></BlockAuditor>} />

    {/* Software licensing: administrators see expenses and raise payments; only
        the developer/Super Admin can change the billing configuration. */}
    <Route
      path="/staff/software-licensing"
      element={
        <RequireRoles allow={["super_admin", "admin", "accountant"]}>
          <SoftwareLicensing />
        </RequireRoles>
      }
    />
    <Route
      path="/staff/software-billing"
      element={
        <RequireRoles allow={["super_admin"]}>
          <SoftwareBilling />
        </RequireRoles>
      }
    />
    <Route
      path="/staff/feedback"
      element={
        <RequireRoles allow={["super_admin"]}>
          <FeedbackInbox />
        </RequireRoles>
      }
    />

    {/* Suppliers & Vendors */}
    <Route path="/staff/suppliers" element={<Suppliers />} />

    {/* Stockroom */}
    <Route path="/staff/stockroom/products" element={<Products />} />
    <Route path="/staff/stockroom/sales" element={<Sales />} />
    <Route path="/staff/stockroom/direct-sales" element={<DirectSales />} />

    {/* Accounts */}
    <Route path="/staff/accounts" element={<AccountsProvider><ChartOfAccounts /></AccountsProvider>} />

    {/* Other Requests */}
    <Route path="/staff/requests/registration" element={<RegistrationRequests />} />
    <Route path="/staff/requests/savings-recovery" element={<SavingsRecoveryRequests />} />
    <Route path="/staff/requests/offsets" element={<OffsetRequests />} />
    <Route path="/staff/requests/withdrawals" element={<WithdrawalRequests />} />
    <Route path="/staff/requests/direct-deposits" element={<DirectDepositRequests />} />
    <Route path="/staff/requests/direct-purchases" element={<DirectPurchaseRequests />} />
    <Route path="/staff/requests/journal" element={<JournalRequests />} />
    <Route path="/staff/requests/payments" element={<PaymentApprovalRequests />} />
    <Route path="/staff/requests/membership-exits" element={<MembershipExitRequests />} />
    <Route path="/staff/requests/password-resets" element={<PasswordResetRequests />} />

    {/* Payments â€” unified page */}
    <Route path="/staff/payments" element={<Payments />} />

    {/* Journal */}
    <Route path="/staff/journal/entries" element={<JournalEntries />} />
    <Route path="/staff/journal/dividend" element={<DividendProcess />} />
    <Route path="/staff/journal/recoveries" element={<Recoveries />} />
    <Route path="/staff/journal/reconciliation" element={<Reconciliation />} />

    {/* Users */}
    <Route path="/staff/users/profiles" element={<BlockAuditor><UserProfiles /></BlockAuditor>} />

    {/* Reports */}
    <Route path="/staff/reports/trial-balance" element={<TrialBalance />} />
    <Route path="/staff/reports/income-statement" element={<IncomeStatement />} />
    <Route path="/staff/reports/financial-position" element={<FinancialPosition />} />

    {/* Retired Activity Log bookmark */}
    <Route path="/staff/activity-log" element={<Navigate to="/staff" replace />} />

    </Route>

    {/* Members Portal */}
    <Route path="/members/*" element={<MemberPortalRoutes />} />
    <Route path="/store/*" element={<StorePortal />} />
    <Route path="/shop/*" element={<ShopPortal />} />

    {/* `/login` and `/forgot-password` are declared once, above, as redirects to
        `/staff/*`. Duplicating them here would leave React Router matching whichever
        came first and silently ignoring the other. */}

    {/* Catch-all */}
    <Route path="*" element={<NotFound />} />
  </Routes>
);

export default AppRoutes;
