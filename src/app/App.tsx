// App.tsx
import { Toaster } from "@/shared/ui/toaster";
import { Toaster as Sonner } from "@/shared/ui/sonner";
import { TooltipProvider } from "@/shared/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter } from "react-router-dom";
import { SidebarProvider } from "@/shared/ui/sidebar";
import { LoadingProvider } from "@/shared/components/LoadingProvider";
import { LedgerConfigProvider } from "@/portals/staff/context/LedgerConfigContext";
import { AccountsProvider } from "@/portals/staff/context/AccountsContext";
import MainLayout from "@/portals/staff/layouts/MainLayout";
import AppRoutes from "@/app/routes/AppRoutes";
import { MemberAuthProvider } from "@/portals/member/context/MemberAuthContext";
import { AuthProvider } from "@/shared/AuthContext";
import { ActivityProvider } from "@/portals/staff/context/ActivityContext";

const queryClient = new QueryClient();

const App = () => (
  <ActivityProvider>
    <BrowserRouter>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <SidebarProvider>
            <AuthProvider>
              <LedgerConfigProvider>
                <AccountsProvider>
                  <LoadingProvider>
                    <MemberAuthProvider>
                      <Toaster />
                      <Sonner />
                      <MainLayout>
                        <AppRoutes />
                      </MainLayout>
                    </MemberAuthProvider>
                  </LoadingProvider>
                </AccountsProvider>
              </LedgerConfigProvider>
            </AuthProvider>
          </SidebarProvider>
        </TooltipProvider>
      </QueryClientProvider>
    </BrowserRouter>
  </ActivityProvider>
);

export default App;
