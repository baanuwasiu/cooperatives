
import { LogOut } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { useLoading } from "@/shared/components/LoadingProvider";

const LogoutButton = () => {
  const { loadingNavigate } = useLoading();
  const handleLogout = () => {
    // Add any session clearing logic here if needed
    loadingNavigate("/login");
  };

  return (
    <Button
      variant="outline"
      className="flex items-center gap-1 border-primary hover:bg-primary/10 text-primary px-3 py-2"
      onClick={handleLogout}
      aria-label="Log out"
      title="Log out"
    >
      <LogOut size={18} className="mr-1" />
      <span className="hidden sm:inline">Log out</span>
    </Button>
  );
};

export default LogoutButton;
