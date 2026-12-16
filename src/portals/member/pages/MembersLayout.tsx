import { useEffect, useState } from "react";
import { Outlet, useNavigate, useLocation, Navigate } from "react-router-dom";
import { Home, Wallet, Landmark, User, LogOut, Bell, ShoppingBag, ShieldCheck, ArrowUpRight } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/shared/ui/sheet";
import { Card, CardContent } from "@/shared/ui/card";
import PageTransition from "@/shared/components/PageTransition";
import { useMemberAuth } from "@/portals/member/context/MemberAuthContext";
import { useAuth } from "@/shared/AuthContext";
import { listGuarantorRequestsForMember, type LoanRequestRow } from "@/shared/services/requests";
import { getAppSettings } from "@/shared/services/appSettings";
import FeedbackButton from "@/shared/components/FeedbackButton";
import { formatAmount } from "@/shared/utils/formatAmount";
import { cn } from "@/shared/lib/utils";
import { toast } from "sonner";

const ALL_TABS = [
  { path: "/members/dashboard", label: "Home", icon: Home, key: "home" as const },
  { path: "/members/withdrawals", label: "Withdrawals", icon: ArrowUpRight, key: "withdrawals" as const },
  { path: "/members/savings", label: "Savings", icon: Wallet, key: "savings" as const },
  { path: "/members/loans", label: "Loans", icon: Landmark, key: "loans" as const },
  { path: "/members/shopping", label: "Shopping", icon: ShoppingBag, key: "shopping" as const },
];

const MembersLayout = () => {
  const { member, loading: accountLoading, isAuthenticated, logout } = useMemberAuth();
  const { member: rawMember, loading: authLoading } = useAuth();

  const navigate = useNavigate();
  const location = useLocation();
  const [sheetOpen, setSheetOpen] = useState(false);
  // True once the stored photo URL fails to load, so the header falls back to an
  // icon instead of a broken-image glyph (the file may have been removed).
  const [photoBroken, setPhotoBroken] = useState(false);
  const [guarantorRequests, setGuarantorRequests] = useState<LoanRequestRow[]>([]);

  useEffect(() => {
    if (!rawMember?.id) return;
    let active = true;
    listGuarantorRequestsForMember(rawMember.id)
      .then((rows) => {
        if (active) setGuarantorRequests(rows);
      })
      .catch(() => {
        // The bell is a convenience; do not block the portal on it.
      });
    return () => {
      active = false;
    };
  }, [rawMember?.id, location.pathname]);

  const tabs = ALL_TABS;

  async function goToTab(path: string) {
    if (path === "/members/shopping") {
      try {
        const s = await getAppSettings();
        if (s.member_shopping_enabled === false) {
          toast.info("Shopping is currently disabled by the administrator.");
          return;
        }
      } catch {
        toast.error("Could not verify shopping availability");
        return;
      }
    }
    navigate(path);
  }


  // Authenticate on the SESSION, not on the assembled account. `member` here carries the
  // balances and is briefly empty while they load; gating on it made a correct login
  // redirect straight back to the landing page with no error at all.
  if (authLoading || accountLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="h-10 w-10 rounded-full border-4 border-muted border-t-primary animate-spin" />
      </div>
    );
  }

  if (!isAuthenticated || !rawMember) {
    return <Navigate to="/" replace />;
  }

  // Seeded returning-member: onboarding is completed through the public
  // registration flow (identity verification + profile), not the portal.
  if (rawMember?.is_seeded) {
    return <Navigate to="/members/register" replace />;
  }


  const handleLogout = () => {
    logout();
    navigate("/members");
  };

  const pendingRequests = guarantorRequests.filter(
    (r) => r.payload?.guarantor?.acceptanceStatus === "pending",
  );
  const allRequests = guarantorRequests;

  const activeTab = tabs.find((t) => location.pathname.startsWith(t.path))?.path || tabs[0].path;

  return (
    <div className="member-portal min-h-screen bg-muted/30 flex flex-col">
      {/* Top header */}
      <header className="sticky top-0 z-40 bg-nav text-nav-foreground px-4 py-3">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <button
            onClick={() => navigate("/members/profile")}
            className="app-press flex items-center gap-3 text-left"
          >
            <div className="w-9 h-9 rounded-full bg-nav-hover ring-1 ring-nav-border flex items-center justify-center overflow-hidden">
              {photoBroken ? (
                // The stored URL can point at a file that is gone (a manual clean-up, a
                // failed upload). Showing a broken-image glyph is worse than the initial,
                // so a failed load falls back to the icon.
                <User className="h-4 w-4" />
              ) : rawMember?.photo_url ? (
                <img
                  src={rawMember.photo_url}
                  alt=""
                  onError={() => setPhotoBroken(true)}
                  className="w-9 h-9 rounded-full object-cover"
                />
              ) : (
                <User className="h-4 w-4" />
              )}
            </div>
            <div>
              <p className="text-sm font-semibold leading-tight">
                Hi, {member.fullName.split(" ")[0]}
              </p>
              <p className="text-[11px] opacity-70">{member.memberId}</p>
            </div>
          </button>
          <div className="flex items-center gap-1">
            <FeedbackButton
              portal="member"
              triggerClassName="h-9 w-9 text-nav-foreground hover:bg-nav-hover hover:text-nav-foreground"
            />
            <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="relative text-nav-foreground hover:bg-nav-hover hover:text-nav-foreground">
                  <Bell className="h-5 w-5" />
                  {pendingRequests.length > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] bg-destructive text-destructive-foreground text-[10px] font-bold rounded-full flex items-center justify-center">
                      {pendingRequests.length}
                    </span>
                  )}
                </Button>
              </SheetTrigger>
              <SheetContent side="right" className="w-[340px] sm:w-[400px]">
                <SheetHeader>
                  <SheetTitle className="text-base">Notifications</SheetTitle>
                </SheetHeader>
                <div className="mt-4 space-y-3">
                  {allRequests.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-10">No notifications</p>
                  ) : (
                    allRequests.map((req) => {
                      const p = req.payload;
                      const acceptance = p?.guarantor?.acceptanceStatus ?? "pending";
                      const isPending = acceptance === "pending";
                      return (
                        <button
                          key={req.id}
                          className="w-full text-left"
                          onClick={() => {
                            setSheetOpen(false);
                            navigate("/members/guarantor-requests");
                          }}
                        >
                          <Card className={cn("transition-colors hover:bg-muted/50", isPending && "border-primary/30 bg-primary/5")}>
                            <CardContent className="p-3 flex items-center gap-3">
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                                <ShieldCheck className="h-5 w-5" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-foreground truncate">
                                  {p.fullName}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  {p.category} — ₦{formatAmount(p.amount)}
                                </p>
                              </div>
                              <Badge
                                variant={
                                  acceptance === "accepted"
                                    ? "default"
                                    : acceptance === "declined"
                                      ? "destructive"
                                      : "secondary"
                                }
                                className="text-[10px] shrink-0 capitalize"
                              >
                                {acceptance}
                              </Badge>
                            </CardContent>
                          </Card>
                        </button>
                      );
                    })
                  )}
                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={() => {
                      setSheetOpen(false);
                      navigate("/members/guarantor-requests");
                    }}
                  >
                    View all guarantor requests
                  </Button>
                </div>
              </SheetContent>
            </Sheet>
            <Button variant="ghost" size="icon" onClick={handleLogout} className="text-nav-foreground hover:bg-nav-hover hover:text-nav-foreground">
              <LogOut className="h-5 w-5" />
            </Button>
          </div>
        </div>
      </header>

      {/* Desktop sidebar + content */}
      <div className="flex-1 flex max-w-5xl mx-auto w-full">
        <nav className="hidden md:flex flex-col w-56 border-r p-4 gap-1 bg-background">
          {tabs.map((tab) => (
            <button
              key={tab.path}
              onClick={() => goToTab(tab.path)}
              className={cn(
                "app-press flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-left",
                activeTab === tab.path
                  ? "bg-primary/10 text-primary"
                  : "text-muted-foreground hover:bg-accent hover:text-foreground"
              )}
            >
              <tab.icon className="h-4.5 w-4.5" />
              {tab.label}
            </button>
          ))}
          <div className="flex-1" />
          <button
            onClick={() => navigate("/members/guarantor-requests")}
            className={cn(
              "app-press flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-left",
              location.pathname === "/members/guarantor-requests"
                ? "bg-primary/10 text-primary"
                : "text-muted-foreground hover:bg-accent hover:text-foreground"
            )}
          >
            <ShieldCheck className="h-4.5 w-4.5" />
            <span className="flex-1">Guarantor Requests</span>
            {pendingRequests.length > 0 && (
              <Badge className="text-[10px]">{pendingRequests.length}</Badge>
            )}
          </button>
        </nav>

        <main className="flex-1 pb-28 md:pb-6 overflow-auto">
          <PageTransition>
            <Outlet />
          </PageTransition>
        </main>
      </div>

      {/* Mobile bottom nav — floating pill */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-50 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 bg-gradient-to-t from-background via-background/85 to-transparent">
        <div className="mx-auto max-w-md flex justify-between items-center rounded-full bg-nav text-nav-foreground shadow-xl shadow-foreground/20 px-2 py-1.5">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.path;
            return (
              <button
                key={tab.path}
                onClick={() => goToTab(tab.path)}
                aria-label={tab.label}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "app-press relative flex items-center gap-1.5 rounded-full px-3 py-2 transition-colors",
                  isActive ? "bg-indicator text-indicator-foreground" : "opacity-70"
                )}
              >
                <tab.icon className={cn("h-5 w-5", isActive && "stroke-[2.4]")} />
                {isActive && (
                  <span className="app-nav-dot text-[11px] font-semibold">{tab.label}</span>
                )}
              </button>
            );
          })}
        </div>
      </nav>


    </div>
  );
};

export default MembersLayout;
