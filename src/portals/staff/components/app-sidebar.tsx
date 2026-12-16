// components/app-sidebar.tsx
"use client";

import { useCallback, useEffect, useState, useMemo } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { buildNavItems, filterNavigation, NavigationItem } from "@/shared/types/navigation";
import { useLedgerConfig } from "@/portals/staff/context/LedgerConfigContext";
import {
  pendingRegistrationCount,
  pendingWithdrawalCount,
  pendingDirectDepositCount,
  pendingSavingsRecoveryCount,
  pendingLoanCountsBySlug,
  pendingCreditSalesCountsBySlug,
  pendingDirectPurchaseCount,
  pendingPaymentRequestCount,
  pendingPasswordResetCount,
  pendingMembershipExitCount,
} from "@/shared/services/requests";
import { getPendingJournalCount } from "@/shared/services/staffUsers";
import { useAuth } from "@/shared/AuthContext";
import { getAppSettings } from "@/shared/services/appSettings";
import logo from "@/shared/assets/images/cmsmcs_logo.png";
import { cn } from "@/shared/lib/utils";

import { useSidebar } from "@/shared/ui/sidebar";
import { motion, AnimatePresence } from "framer-motion";

import { useActivity } from "@/portals/staff/context/ActivityContext";
import { onRequestsChanged } from "@/shared/lib/events";
import { pendingPaymentCount } from "@/shared/services/payments";
import { pendingOffsetCount } from "@/shared/services/offsetRequests";

export function AppSidebar() {
  const { activityTimestamp } = useActivity();
  const { isOpen } = useSidebar();
  const location = useLocation();
  const { config } = useLedgerConfig();
  const { user, roles } = useAuth();

  const effectiveRoles = useMemo(() => {
    const effective = new Set<string>(roles);
    if ((user as any)?.is_superuser) effective.add("super_admin");
    return Array.from(effective);
  }, [roles, user]);

  const navItems = useMemo(
    () => filterNavigation(buildNavItems(config), effectiveRoles),
    [config, effectiveRoles],
  );
  const [journalPending, setJournalPending] = useState(0);
  const [registrationPending, setRegistrationPending] = useState(0);
  const [withdrawalPending, setWithdrawalPending] = useState(0);
  const [directDepositPending, setDirectDepositPending] = useState(0);
  const [savingsRecoveryPending, setSavingsRecoveryPending] = useState(0);
  const [offsetPending, setOffsetPending] = useState(0);
  const [loanPendingBySlug, setLoanPendingBySlug] = useState<Record<string, number>>({});
  const [creditPendingBySlug, setCreditPendingBySlug] = useState<Record<string, number>>({});
  const [directPurchasePending, setDirectPurchasePending] = useState(0);
  const [paymentPending, setPaymentPending] = useState(0);
  const [membershipExitPending, setMembershipExitPending] = useState(0);
  // `/staff/payments` and `/staff/requests/payments` share the slug "payments" but are
  // different queues; the page gets its own key.
  const [paymentPagePending, setPaymentPagePending] = useState(0);
  const [passwordResetPending, setPasswordResetPending] = useState(0);
  const [orgLogo, setOrgLogo] = useState<string | null>(null);
  const [orgName, setOrgName] = useState<string>("Cooperative Limited");
  const [openTopTitle, setOpenTopTitle] = useState<string | null>(null);

  useEffect(() => {
    getAppSettings()
      .then((s) => {
        setOrgLogo(s.logo_url || null);
        setOrgName(s.organisation_full_name || s.organisation_name || "Cooperative Limited");
      })
      .catch(() => setOrgLogo(null));
  }, []);


  /**
   * Read every badge count.
   *
   * One function for all the triggers — mount, navigation, window focus and any successful
   * write — so a counter cannot be refreshed in one path and forgotten in another. Each
   * query is individually caught: one failure leaves its own badge at 0 rather than
   * blanking every number in the sidebar.
   */
  const refreshCounts = useCallback(() => {
    pendingRegistrationCount().then(setRegistrationPending).catch(() => {});
    pendingWithdrawalCount().then(setWithdrawalPending).catch(() => {});
    pendingDirectDepositCount().then(setDirectDepositPending).catch(() => {});
    pendingSavingsRecoveryCount().then(setSavingsRecoveryPending).catch(() => {});
    pendingOffsetCount().then(setOffsetPending).catch(() => {});
    pendingLoanCountsBySlug().then(setLoanPendingBySlug).catch(() => {});
    pendingCreditSalesCountsBySlug().then(setCreditPendingBySlug).catch(() => {});
    pendingDirectPurchaseCount().then(setDirectPurchasePending).catch(() => {});
    pendingPasswordResetCount().then(setPasswordResetPending).catch(() => {});
    pendingPaymentCount().then(setPaymentPagePending).catch(() => {});

    if (user?.id) {
      getPendingJournalCount(user.id).then(setJournalPending).catch(() => {});
      pendingPaymentRequestCount(user.id).then(setPaymentPending).catch(() => {});
      pendingMembershipExitCount(user.id).then(setMembershipExitPending).catch(() => {});
    } else {
      setJournalPending(0);
      setPaymentPending(0);
    }
  }, [user?.id]);

  // Mount, navigation and the shared activity tick.
  useEffect(() => {
    refreshCounts();
  }, [refreshCounts, activityTimestamp, location.pathname]);

  // Any successful write anywhere in the app — raising a request, approving one, posting a
  // journal — re-reads the counters immediately, so a badge never waits for a navigation.
  useEffect(() => onRequestsChanged(refreshCounts), [refreshCounts]);

  // Coming back to the tab catches changes made elsewhere.
  useEffect(() => {
    window.addEventListener("focus", refreshCounts);
    return () => window.removeEventListener("focus", refreshCounts);
  }, [refreshCounts]);

  const pendingCounts = useMemo(() => ({
    ...loanPendingBySlug,
    ...creditPendingBySlug,
    registration: registrationPending,
    "savings-recovery": savingsRecoveryPending,
    offsets: offsetPending,
    withdrawals: withdrawalPending,
    "direct-deposits": directDepositPending,
    "direct-purchases": directPurchasePending,
    journal: journalPending,
    payments: paymentPending,
    "membership-exits": membershipExitPending,
    paymentsPage: paymentPagePending,
    "password-resets": passwordResetPending,
  }), [journalPending, registrationPending, withdrawalPending, directDepositPending, savingsRecoveryPending, offsetPending, loanPendingBySlug, creditPendingBySlug, directPurchasePending, paymentPending, paymentPagePending, passwordResetPending]);

  return (
    <aside
      className={cn(
        "h-screen sticky top-0 flex flex-col border-r border-nav-border bg-nav text-nav-foreground transition-all duration-300 ease-in-out",
        isOpen ? "w-64" : "w-16"
      )}
    >
      {/* Brand block */}
      <div className={cn(
        "flex items-center gap-3 border-b border-nav-border px-4 py-3 min-h-16",
        !isOpen && "justify-center px-2"
      )}>
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-nav-active p-1.5 overflow-hidden">
          <img src={orgLogo || logo} alt="Organisation Logo" className="h-full w-full object-contain" />
        </div>
        {isOpen && (
          <div className="min-w-0 leading-tight">
            <p className="truncate font-display text-sm font-bold text-nav-foreground">{orgName}</p>
            <p className="truncate text-[10px] uppercase tracking-[0.14em] text-nav-foreground/55">
              Cooperative Management System
            </p>
          </div>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto p-2">
        {isOpen && (
          <p className="px-3 pb-1 pt-2 text-[10px] font-medium uppercase tracking-[0.18em] text-nav-foreground/50">
            Modules
          </p>
        )}
        <ul className="space-y-1">
          {navItems.map((item) => (
            <SidebarItem
              key={item.title}
              item={item}
              isOpen={isOpen}
              currentPath={location.pathname}
              depth={0}
              pendingCounts={pendingCounts}
              openTopTitle={openTopTitle}
              setOpenTopTitle={setOpenTopTitle}
            />
          ))}
        </ul>
      </nav>

      {/* Footer */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="border-t border-nav-border px-4 py-3 text-center text-[11px] text-nav-foreground/55"
          >
            © {new Date().getFullYear()} Cooperative Limited
          </motion.div>
        )}
      </AnimatePresence>
    </aside>
  );
}



function pathMatches(path: string | undefined, currentPath: string) {
  if (!path) return false;
  if (path === "/staff") return currentPath === "/staff" || currentPath === "/staff/";
  return currentPath === path || currentPath.startsWith(`${path}/`);
}

function navigationItemActive(item: NavigationItem, currentPath: string): boolean {
  return pathMatches(item.path, currentPath)
    || (item.children?.some((child) => navigationItemActive(child, currentPath)) ?? false);
}


interface SidebarItemProps {
  item: NavigationItem;
  isOpen: boolean;
  currentPath: string;
  depth: number;
  pendingCounts?: Record<string, number>;
  openTopTitle?: string | null;
  setOpenTopTitle?: (title: string | null) => void;
}

function SidebarItem({ item, isOpen, currentPath, depth, pendingCounts = {}, openTopTitle, setOpenTopTitle }: SidebarItemProps) {
  const isTop = depth === 0;
  const [localExpanded, setLocalExpanded] = useState(false);
  const expanded = isTop ? openTopTitle === item.title : localExpanded;
  const setExpanded = (v: boolean) => {
    if (isTop) {
      setOpenTopTitle?.(v ? item.title : null);
    } else {
      setLocalExpanded(v);
    }
  };
  const hasChildren = item.children && item.children.length > 0;
  const isActive = navigationItemActive(item, currentPath);

  // A boolean indicator is enough: the exact queue totals are shown on the pages.
  const hasPending = useMemo(() => {
    const isRequestRoute = (path?: string) =>
      path?.startsWith("/staff/loans/") ||
      path?.startsWith("/staff/credit-services/") ||
      path?.startsWith("/staff/requests/") ||
      path === "/staff/payments";

    /**
     * The key a count is stored under.
     *
     * Usually the last path segment. `/staff/payments` is the exception: its last segment
     * collides with `/staff/requests/payments`, and the two are different queues — the
     * payment requests awaiting verification versus the payments page. Without this they
     * shared one counter and one of them always showed the wrong number.
     */
    const keyFor = (path?: string) => {
      if (!path) return "";
      if (path === "/staff/payments") return "paymentsPage";
      return path.split("/").pop() ?? "";
    };

    if (item.path && isRequestRoute(item.path)) {
      return (pendingCounts[keyFor(item.path)] || 0) > 0;
    }
    if (item.children) {
      return item.children.some(
        (child) => isRequestRoute(child.path) && (pendingCounts[keyFor(child.path)] || 0) > 0,
      );
    }
    return false;
  }, [item, pendingCounts]);

  useEffect(() => {
    if (
      hasChildren &&
      item.children?.some((child) => navigationItemActive(child, currentPath))
    ) {
      setExpanded(true);
    }
  }, [currentPath, hasChildren, item.children]);

  const isLogout = item.title === "Logout";
  const BadgeEl = hasPending ? (
    <span
      className="h-2 w-2 shrink-0 rounded-full bg-yellow-400"
      aria-label="Pending items"
      title="Pending items"
    />
  ) : null;

  return (
    <li className="min-h-10">
      {item.path ? (
          <Link
          to={item.path}
          onClick={() => {
            // Single-open accordion: clicking a top-level Link (no children)
            // should collapse any previously opened top-level group.
            if (isTop && !hasChildren) setOpenTopTitle?.(null);
          }}
          className={cn(
            "group relative flex items-center gap-3 rounded-sm text-nav-foreground transition-colors duration-150 ease-out",
            depth > 0 ? "min-h-8 px-2 py-1" : "min-h-10 px-3 py-2",
            isLogout
              ? "bg-destructive text-destructive-foreground hover:bg-destructive/90 font-normal"
              : "hover:bg-nav-hover hover:text-nav-active-foreground",
            isActive && !isLogout &&
              "bg-nav-active text-nav-active-foreground font-medium hover:bg-nav-active",
            !isOpen && "justify-center px-2"
          )}
          style={isOpen && depth > 0 ? { paddingLeft: `${12 + depth * 12}px` } : undefined}
        >
          {depth > 0 ? (
            <ChevronRight
              size={13}
              className={cn("flex-shrink-0", isActive ? "text-indicator" : "opacity-60")}
            />
          ) : (
            <item.icon
              size={18}
              className={cn(
                "flex-shrink-0",
                isLogout
                  ? "text-destructive-foreground"
                  : isActive
                    ? "text-indicator"
                    : "text-nav-foreground group-hover:text-nav-active-foreground"
              )}
            />
          )}
          {!isOpen && hasPending && (
            <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-yellow-400" />
          )}
          {isOpen && (
            <span className="flex min-w-0 flex-1 items-center gap-1.5 text-left">
              <span className={cn("truncate font-normal", depth > 0 ? "text-[12px]" : "text-[13px]")}>{item.title}</span>
              {BadgeEl}
            </span>
          )}
        </Link>
      ) : (
        <button
          onClick={() => setExpanded(!expanded)}
          className={cn(
            "group relative flex items-center gap-3 w-full rounded-sm px-3 py-2 min-h-10 text-left text-nav-foreground transition-colors duration-150 ease-out hover:bg-nav-hover hover:text-nav-active-foreground",
            isActive &&
              "bg-nav-active text-nav-active-foreground font-medium hover:bg-nav-active",
            !isOpen && "justify-center px-2"
          )}
          style={isOpen && depth > 0 ? { paddingLeft: `${12 + depth * 12}px` } : undefined}
        >
          <item.icon
            size={18}
            className={cn("flex-shrink-0", isActive ? "text-indicator" : "text-nav-foreground group-hover:text-nav-active-foreground")}
          />
          {!isOpen && hasPending && (
            <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-yellow-400" />
          )}
          {isOpen && (
            <>
              <span className="flex min-w-0 flex-1 items-center gap-1.5">
                <span className={cn("truncate font-normal", depth > 0 ? "text-[12px]" : "text-[13px]")}>{item.title}</span>
                {BadgeEl}
              </span>
              {hasChildren && (
                <span className="transition-transform duration-200">
                  <ChevronDown
                    size={16}
                    className={cn(
                      "transform transition-transform duration-200",
                      expanded ? "rotate-0" : "-rotate-90"
                    )}
                  />
                </span>
              )}
            </>
          )}
        </button>
      )}


      {hasChildren && isOpen && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{
            height: expanded ? "auto" : 0,
            opacity: expanded ? 1 : 0,
          }}
          transition={{ duration: 0.2 }}
          className="overflow-hidden"
        >
          <ul className="ml-3 mt-1 space-y-1 border-l border-nav-border/60 pl-2">
            {item.children?.map((child) => (
              <SidebarItem
                key={child.title}
                item={child}
                isOpen={isOpen}
                currentPath={currentPath}
                depth={depth + 1}
                pendingCounts={pendingCounts}
              />
            ))}
          </ul>
        </motion.div>
      )}
    </li>
  );
}
