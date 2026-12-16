import { ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { cn } from "@/shared/lib/utils";

interface PageTransitionProps {
  children: ReactNode;
  className?: string;
}

/**
 * Re-mounts its children on every route change so the CSS entrance
 * animation replays — gives the portal a native app "push" feel.
 */
const PageTransition = ({ children, className }: PageTransitionProps) => {
  const location = useLocation();
  return (
    <div key={location.pathname} className={cn("app-page", className)}>
      {children}
    </div>
  );
};

export default PageTransition;
