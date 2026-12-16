import { Button } from "@/shared/ui/button";
import { useNavigate } from "react-router-dom";

export default function ForgotPassword() {
  const navigate = useNavigate();
  return (
    <div className="relative min-h-screen flex items-center justify-center bg-background px-4">
      <div className="bg-card rounded-xl shadow-xl border p-8 md:p-12 max-w-md w-full flex flex-col items-center">
        <h2 className="text-2xl md:text-3xl font-bold mb-2 text-primary tracking-tight">Forgot Password</h2>
        <p className="text-muted-foreground mb-6 text-center text-sm md:text-base">
          For your security, staff passwords can only be reset by the cooperative
          Super Administrator. Please contact them directly to have your password reset.
        </p>
        <Button
          variant="secondary"
          className="w-full mt-2"
          onClick={() => navigate("/staff/login")}
        >
          Back to Login
        </Button>
      </div>

      {/* Copyright only — same as the login screen, and no link back into the member app. */}
      <footer className="absolute bottom-6 text-center text-xs text-muted-foreground">
        <span>© {new Date().getFullYear()} Cooperative Limited</span>
      </footer>
    </div>
  );
}
