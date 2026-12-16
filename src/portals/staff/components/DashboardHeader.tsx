import { useState, useMemo } from "react";
import { Bell, User, KeyRound, LogOut, X, RefreshCw, PanelLeft } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { Button } from "@/shared/ui/button";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/shared/ui/breadcrumb";
import { buildNavItems, filterNavigation, type NavigationItem } from "@/shared/types/navigation";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/shared/ui/popover";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";
import { useLoading } from "@/shared/components/LoadingProvider";
import ChangePasswordDialog from "@/shared/components/ChangePasswordDialog";
import { useAuth } from "@/shared/AuthContext";
import ReportingPeriodControl from "@/portals/staff/components/ReportingPeriodControl";
import GlobalSearch from "@/portals/staff/components/GlobalSearch";
import FeedbackButton from "@/shared/components/FeedbackButton";
import { useDataRefresh } from "@/portals/staff/context/DataRefreshContext";
import { useSidebar } from "@/shared/ui/sidebar";
import { useLedgerConfig } from "@/portals/staff/context/LedgerConfigContext";

const initialNotifications = [
  { id: 1, title: "3 Registration Approvals pending", time: "2 min ago", read: false },
  { id: 2, title: "2 Regular Loan Requests awaiting review", time: "15 min ago", read: false },
  { id: 3, title: "1 Special Loan Request submitted", time: "1 hr ago", read: false },
  { id: 4, title: "4 Payments pending authorization", time: "2 hr ago", read: false },
  { id: 5, title: "1 Journal Entry needs approval", time: "3 hr ago", read: true },
  { id: 6, title: "2 Withdrawal Requests submitted", time: "5 hr ago", read: true },
];

type Crumb = { label: string; path?: string };

function findTrail(items: NavigationItem[], pathname: string, trail: Crumb[] = []): Crumb[] | null {
  for (const item of items) {
    const next = [...trail, { label: item.title, path: item.path }];
    if (item.path && item.path === pathname) return next;
    if (item.children) {
      const found = findTrail(item.children, pathname, next);
      if (found) return found;
    }
  }
  return null;
}

function prettify(segment: string) {
  return segment
    .split(/[-_]+/)
    .filter(Boolean)
    .map((w) => {
      const lower = w.toLowerCase();
      if (lower === "ram") return "RAM";
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(" ");
}

function useBreadcrumbs(navItems: NavigationItem[]): Crumb[] {
  const { pathname, state } = useLocation();
  const memberName = (state as { memberName?: string } | null)?.memberName;
  return useMemo(() => {
    const base: Crumb[] = [{ label: "Dashboard", path: "/staff" }];
    if (pathname === "/staff" || pathname === "/staff/") return base;

    const trail = findTrail(navItems, pathname);
    if (trail?.length) {
      const cleaned = trail.filter((c) => c.label !== "Dashboard");
      return [...base, ...cleaned];
    }

    const segments = pathname.replace(/^\/staff\/?/, "").split("/").filter(Boolean);
    let acc = "/staff";
    return [
      ...base,
      ...segments.map((s) => {
        acc += `/${s}`;
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
        return {
          label: isUuid ? (memberName || "Member Profile") : prettify(s),
          path: acc,
        };
      }),
    ];
  }, [navItems, pathname, memberName]);
}

export default function DashboardHeader() {
  const [notifications, setNotifications] = useState(initialNotifications);
  const unreadCount = notifications.filter((n) => !n.read).length;
  const { loadingNavigate } = useLoading();
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const { user, member, roles, isAuditor, signOut } = useAuth();
  const { refreshPageData } = useDataRefresh();
  const { toggle } = useSidebar();
  const { config: ledgerConfig } = useLedgerConfig();
  const effectiveRoles = useMemo(() => {
    const effective = new Set<string>(roles);
    if ((user as any)?.is_superuser) effective.add("super_admin");
    return Array.from(effective);
  }, [roles, user]);
  const navItems = useMemo(
    () => filterNavigation(buildNavItems(ledgerConfig), effectiveRoles),
    [ledgerConfig, effectiveRoles],
  );
  const crumbs = useBreadcrumbs(navItems);


  /**
   * Who is signed in.
   *
   * The name used to be the literal string "Baanu Wasiu", which was wrong for every user
   * but one. It comes from `/auth/me/` now, staff ID first — the same convention as the
   * journal attribution, so a person is identifiable by ID and not only by name.
   *
   * Staff without a member record (the super administrator, for instance) fall back to
   * their login name.
   */
  const displayName = (() => {
    if (member) {
      const fullName = `${member.other_names ?? ""} ${member.surname ?? ""}`.trim();
      return [member.staff_id, fullName].filter(Boolean).join(" · ");
    }
    return user?.username || user?.email || "Signed in";
  })();

  const ROLE_TEXT: Record<string, string> = {
    super_admin: "Super Administrator",
    admin: "Administrator",
    accountant: "Accountant",
    auditor: "Auditor (Internal)",
    external_auditor: "External Auditor",
    store_keeper: "Store Keeper",
    member: "Member",
  };

  // Everyone holds `member`; showing "Member · Accountant" would bury the role that
  // actually matters. Staff roles win, and `member` is shown only when it is all there is.
  const staffRoles = roles.filter((r) => r !== "member");
  const shownRoles = staffRoles.length ? staffRoles : roles;
  const roleText = isAuditor
    ? "Read-only access"
    : shownRoles.length
      ? shownRoles.map((r) => ROLE_TEXT[r] ?? r).join(" · ")
      : "Administrator";

  const handleLogout = async () => {
    await signOut();
    loadingNavigate("/login");
  };

  const handleMarkRead = (id: number) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
  };

  const handleDelete = (id: number) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  };

  return (
    <>
      <header className="sticky top-0 z-10 border-b border-border bg-card text-foreground">
        <div className="h-1 gov-rule" />
        <div className="flex items-center justify-between gap-4 px-4 py-3 md:px-6">
        <div className="flex min-w-0 items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 shrink-0 text-muted-foreground hover:bg-muted hover:text-foreground"
            title="Toggle sidebar"
            aria-label="Toggle sidebar"
            onClick={toggle}
          >
            <PanelLeft className="h-4 w-4" />
          </Button>
        <Breadcrumb className="min-w-0">
          <BreadcrumbList className="text-muted-foreground text-xs sm:text-sm flex-nowrap">
            {crumbs.map((crumb, i) => {
              const isLast = i === crumbs.length - 1;
              return (
                <BreadcrumbItem key={`${crumb.label}-${i}`} className="min-w-0">
                  {isLast || !crumb.path ? (
                    <BreadcrumbPage className="text-foreground font-medium truncate">
                      {crumb.label}
                    </BreadcrumbPage>
                  ) : (
                    <>
                      <BreadcrumbLink asChild>
                        <Link
                          to={crumb.path}
                          className="text-muted-foreground hover:text-foreground transition-colors truncate"
                        >
                          {crumb.label}
                        </Link>
                      </BreadcrumbLink>
                      <BreadcrumbSeparator className="text-muted-foreground/60" />
                    </>
                  )}
                </BreadcrumbItem>
              );
            })}
          </BreadcrumbList>
        </Breadcrumb>
        </div>

        <div className="flex items-center gap-2">
          <GlobalSearch />
          <ReportingPeriodControl />
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9 text-muted-foreground hover:bg-muted hover:text-foreground"
            title="Refresh page data"
            aria-label="Refresh page data"
            onClick={refreshPageData}
          >
            <RefreshCw className="h-4 w-4" />
          </Button>
          <FeedbackButton
            portal="staff"
            triggerClassName="h-9 w-9 text-muted-foreground hover:bg-muted hover:text-foreground"
          />
          {/* Notifications */}
          {!isAuditor && (
          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="relative text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <Bell className="h-5 w-5" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-indicator text-[10px] font-bold text-indicator-foreground">
                    {unreadCount}
                  </span>
                )}
              </Button>

            </PopoverTrigger>
            <PopoverContent align="end" className="w-80 p-0">

              <div className="px-4 py-3 border-b border-border">
                <h3 className="text-sm font-semibold text-foreground">Notifications</h3>
                <p className="text-xs text-muted-foreground">{unreadCount} unread</p>
              </div>
              <div className="max-h-72 overflow-y-auto">
                {notifications.length === 0 && (
                  <p className="px-4 py-6 text-sm text-muted-foreground text-center">No notifications</p>
                )}
                {notifications.map((n) => (
                  <div
                    key={n.id}
                    onClick={() => handleMarkRead(n.id)}
                    className={`px-4 py-3 border-b border-border last:border-0 transition-colors cursor-pointer flex items-start gap-2 group ${
                      n.read ? "bg-transparent" : "bg-primary/5"
                    }`}
                  >
                    <div className="flex-1 min-w-0">
                      <p className={`text-sm ${n.read ? "text-muted-foreground" : "text-foreground font-medium"}`}>
                        {n.title}
                      </p>
                      <p className="text-xs text-muted-foreground mt-0.5">{n.time}</p>
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete(n.id);
                      }}
                      className="opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive shrink-0 mt-0.5"
                      aria-label="Delete notification"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </PopoverContent>
          </Popover>
          )}

          {/* User Menu */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="rounded-full text-foreground hover:bg-muted"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 overflow-hidden">
                  {member?.photo_url ? (
                    <img src={member.photo_url} alt="" className="h-8 w-8 rounded-full object-cover" />
                  ) : (
                    <User className="h-4 w-4 text-primary" />
                  )}
                </div>
              </Button>

            </DropdownMenuTrigger>

            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuLabel className="font-normal">
                <p className="text-sm font-medium text-foreground">{displayName}</p>
                <p className="text-xs text-muted-foreground">{roleText}</p>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              {!isAuditor && (
                <>
                  <DropdownMenuItem className="cursor-pointer gap-2" onClick={() => setChangePasswordOpen(true)}>
                    <KeyRound className="h-4 w-4" />
                    Change Password
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                </>
              )}
              <DropdownMenuItem
                className="cursor-pointer gap-2 text-destructive focus:text-destructive"
                onClick={handleLogout}
              >
                <LogOut className="h-4 w-4" />
                Logout
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        </div>
      </header>

      <ChangePasswordDialog open={changePasswordOpen} onOpenChange={setChangePasswordOpen} onLogout={handleLogout} />
    </>
  );
}
