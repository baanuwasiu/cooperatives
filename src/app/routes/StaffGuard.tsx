import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "@/shared/AuthContext";

/**
 * Gate for everything under /staff.
 *
 * WHAT IT ENFORCES
 *   1. Not signed in          -> /staff/login, remembering where they were going.
 *   2. Signed in, member only -> /members/dashboard. They are a legitimate user of the
 *                                member portal, so they are sent home rather than shown
 *                                an error, and the two portals stay separate.
 *   3. Any non-member role    -> allowed. That is deliberately "anything but member",
 *                                not `isStaff`: an external auditor is not in STAFF_ROLES
 *                                and would otherwise be locked out of the read-only view
 *                                they exist to use. A member who also holds a staff role
 *                                passes too, which is what the Ledger audience model
 *                                already assumes.
 *
 * WHAT IT IS NOT
 *   This is a usability boundary, not a security one. The real boundary is the API, which
 *   rejects unauthenticated and unauthorised calls regardless of what the client renders.
 *   A guard only stops the shell from appearing to someone who should not see it.
 *
 * LOADING
 *   While the session is being restored the guard shows a spinner instead of redirecting.
 *   Without that, a refresh would bounce a signed-in administrator to the login screen
 *   before their token was read.
 */
export default function StaffGuard() {
  const { user, roles, isExternalAuditor, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <span
          className="h-6 w-6 border-2 border-muted-foreground/30 border-t-muted-foreground rounded-full animate-spin"
          aria-label="Checking your session"
        />
      </div>
    );
  }

  if (!user) {
    return (
      <Navigate
        to="/staff/login"
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    );
  }

  const holdsStaffRole = roles.some((role) => role !== "member");
  if (!holdsStaffRole) {
    return <Navigate to="/members/dashboard" replace />;
  }

  // External auditors do not get the Dashboard. Their fixed landing page is
  // Member Ledgers, the first business area in their read-only scope.
  if (isExternalAuditor && (location.pathname === "/staff" || location.pathname === "/staff/")) {
    return <Navigate to="/staff/ledgers/members" replace />;
  }

  return <Outlet />;
}
