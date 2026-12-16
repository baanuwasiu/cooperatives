import React from "react";
import { useLocation } from "react-router-dom";
import { AppSidebar } from "@/portals/staff/components/app-sidebar";

import DashboardHeader from "@/portals/staff/components/DashboardHeader";
import { ReportingPeriodProvider } from "@/portals/staff/context/ReportingPeriodContext";
import { DataRefreshProvider, useDataRefresh } from "@/portals/staff/context/DataRefreshContext";

function useIsPublicRoute() {
  const location = useLocation();
  
  // Define public routes (no sidebar/header)
  const publicRoutes = [
    "/",
    "/login",

    "/staff/login",
    "/staff/forgot-password",
    "/store",
    "/shop",
  ];
  
  // Define route prefixes that are public
  const publicPrefixes = [
    "/store/",
    "/shop/",
  ];
  
  // Check if current path matches any public route or prefix
  const isPublic = publicRoutes.includes(location.pathname) ||
    publicPrefixes.some(prefix => location.pathname.startsWith(prefix));
  
  // Also treat any non-existent route that doesn't match admin patterns as public
  const isAdminRoute = location.pathname.startsWith("/staff/") ||
    location.pathname === "/staff";
  
  // If it's not an admin route and not explicitly public, treat as 404 (public)
  if (!isAdminRoute && !isPublic) {
    return true; // 404 page - treat as public
  }
  
  return isPublic;
}

function DataRefreshBoundary({ children }: { children: React.ReactNode }) {
  const { refreshKey } = useDataRefresh();
  return <div key={refreshKey}>{children}</div>;
}

const MainLayout = ({ children }: { children: React.ReactNode }) => {
  const isPublic = useIsPublicRoute();


  // For public routes (including 404), render without sidebar
  if (isPublic) {
    return <div className="min-h-screen w-full">{children}</div>;
  }

  // For admin routes, render with sidebar
  return (
    <div className="flex min-h-screen w-full bg-muted/30">
      <AppSidebar />
      <main className="admin-shell flex-1 min-h-screen overflow-auto">
        <DataRefreshProvider>
          <ReportingPeriodProvider>
            <DashboardHeader />

            <DataRefreshBoundary>
              <div className="mx-auto w-full max-w-[1600px] px-4 py-6 md:px-6">
                {children}
              </div>
            </DataRefreshBoundary>
          </ReportingPeriodProvider>
        </DataRefreshProvider>
      </main>
    </div>
  );
};


export default MainLayout;