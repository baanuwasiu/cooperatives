import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Apple, ArrowRight, Download, Eye, EyeOff, ShoppingBag, X } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/shared/ui/dialog";
import { Label } from "@/shared/ui/label";
import { toast } from "sonner";
import { supabase } from "@/shared/integrations/supabase/client";
import { useMemberAuth } from "@/portals/member/context/MemberAuthContext";
import { useLoading } from "@/shared/components/LoadingProvider";
import { getAppSettings } from "@/shared/services/appSettings";
import logo from "@/shared/assets/images/cmsmcs_logo.png";

const LandingInner = () => {
  const [staffId, setStaffId] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [checkingShopping, setCheckingShopping] = useState(false);
  const [shoppingNotice, setShoppingNotice] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [signInOpen, setSignInOpen] = useState(false);
  const [downloadOpen, setDownloadOpen] = useState(false);
  const [supportEmail, setSupportEmail] = useState("");
  const { login } = useMemberAuth();
  const { loadingNavigate } = useLoading();

  useEffect(() => {
    getAppSettings()
      .then((settings) => {
        setSupportEmail(settings.admin_email || "");
      })
      .catch(() => {});
  }, []);

  async function handleShoppingTab() {
    setError("");
    setCheckingShopping(true);
    try {
      const s = await getAppSettings();
      if (s.public_shopping_enabled === false) {
        setShoppingNotice(true);
        return;
      }
      loadingNavigate("/shop");
    } catch {
      setShoppingNotice(true);
    } finally {
      setCheckingShopping(false);
    }
  }

  const handleStaffIdChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setStaffId(e.target.value.replace(/\D/g, "").slice(0, 4));
    setError("");
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (staffId.length < 1 || staffId.length > 4) {
      setError("Enter your 4-digit Staff ID");
      return;
    }
    if (!password.trim()) {
      setError("Enter your password");
      return;
    }

    setLoading(true);
    try {
      const loginResult = await login(staffId, password);
      if (loginResult.success) {
        setLoading(false);
        loadingNavigate("/members/dashboard");
      } else {
        setError(
          loginResult.error ||
            "Login failed. Please check your credentials and try again.",
        );
        setLoading(false);
      }
    } catch (err) {
      console.error("Login error:", err);
      setError("An unexpected error occurred. Please try again later.");
      setLoading(false);
    }
  };

  const shoppingNoticeBanner = shoppingNotice ? (
    <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-amber-900">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">Online shopping is currently unavailable</p>
        <p className="mt-0.5 text-xs text-amber-800">Public shopping has been disabled by the cooperative. Please check back later.</p>
      </div>
      <button type="button" aria-label="Dismiss shopping notice" onClick={() => setShoppingNotice(false)} className="rounded-full p-1 text-amber-700 hover:bg-amber-100">
        <X className="h-4 w-4" />
      </button>
    </div>
  ) : null;

  const signInForm = (
            <form onSubmit={handleSignIn} className="mt-5 space-y-4">
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-foreground">Staff ID</label>
                <Input
                  placeholder="Enter your Staff ID"
                  value={staffId}
                  onChange={handleStaffIdChange}
                  inputMode="numeric"
                  maxLength={4}
                  className="h-12 rounded-lg bg-background"
                  disabled={loading}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-foreground">Password</label>
                <div className="relative">
                  <Input
                    type={showPassword ? "text" : "password"}
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setError("");
                    }}
                    className="h-12 rounded-lg bg-background pr-11"
                    disabled={loading}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    disabled={loading}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="rounded-lg bg-destructive/10 px-3 py-2 text-center text-sm text-destructive animate-in fade-in slide-in-from-top-1 duration-200">
                  {error}
                </div>
              )}

              <Button type="submit" className="h-12 w-full rounded-lg text-base font-semibold" disabled={loading}>
                {loading ? (
                  <span className="flex items-center justify-center gap-2">
                    <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                    Signing in…
                  </span>
                ) : (
                  <span>Sign In</span>
                )}
              </Button>

              <div className="flex items-center justify-between pt-1 text-sm">
                <button type="button" onClick={() => setForgotOpen(true)} className="text-muted-foreground hover:text-foreground hover:underline">
                  Forgot Password?
                </button>
                <span className="text-muted-foreground">
                  No account? <Link to="/members/register" className="font-semibold text-primary hover:underline">Sign Up</Link>
                </span>
              </div>
              <div className="border-t pt-2 text-center text-xs text-muted-foreground">
                Returning from the previous platform?{" "}
                <Link to="/members/register" className="font-semibold text-primary hover:underline">Verify Your Identity</Link>{" "}
                to activate your account.
              </div>
            </form>
  );

  return (
    <div className="relative flex h-[100svh] w-full flex-col overflow-hidden bg-black">
      <picture>
        <source media="(min-width: 768px)" srcSet="/landing-desktop.jpg" />
        <img src="/landing-mobile.jpg" alt="" className="absolute inset-0 h-full w-full object-cover" />
      </picture>
      <div className="absolute inset-0 bg-black/45" />
      <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/65 to-black/45" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-black/35" />

      <main className="relative z-10 flex min-h-0 flex-1 items-center px-5 py-8 sm:px-8 sm:py-10">
        <div className="mx-auto grid w-full max-w-6xl items-center gap-12 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-16">
          <section className="max-w-xl text-white">
            <div className="flex items-center gap-3">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-[1.5px] border-white/80 bg-white/5 p-1 shadow-lg shadow-black/30 backdrop-blur-sm">
                <img src={logo} alt="Cooperative Limited" className="h-full w-full object-contain" />
              </div>
              <div>
                <p className="text-xl font-bold tracking-tight">Cooperative Limited</p>
                <p className="text-xs text-white/65">Cooperative Management System</p>
              </div>
            </div>

            <h1 className="mt-10 text-5xl font-bold leading-[0.98] tracking-tight sm:text-6xl lg:text-7xl">
              Welcome<br />Back
            </h1>
            <p className="mt-5 max-w-md text-sm leading-6 text-white/70 sm:text-base">
              Save, borrow, and grow together.
            </p>

            <div className="mt-6 hidden lg:flex">
              <Button
                variant="outline"
                className="h-11 gap-2 rounded-xl border-white/30 bg-white/10 px-5 text-white hover:bg-white/20 hover:text-white"
                onClick={handleShoppingTab}
                disabled={checkingShopping}
              >
                <ShoppingBag className="h-4 w-4" />
                {checkingShopping ? "Checking…" : "Visit Store"}
              </Button>
            </div>

            <div className="mt-7 grid gap-2 lg:hidden">
              <Button className="h-12 w-full rounded-xl text-base font-semibold" onClick={() => setSignInOpen(true)}>
                Member Sign In <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                className="h-12 w-full gap-2 rounded-xl border-white/30 bg-white/10 text-white hover:bg-white/20 hover:text-white"
                onClick={handleShoppingTab}
                disabled={checkingShopping}
              >
                <ShoppingBag className="h-4 w-4" /> {checkingShopping ? "Checking…" : "Visit Store"}
              </Button>
              <div className="flex flex-col items-center gap-1 pt-1 text-xs">
                <Link to="/members/register" className="font-medium text-white/80 underline-offset-4 hover:text-white hover:underline">
                  New member? Sign Up
                </Link>
                <Link to="/members/register" className="font-medium text-white/80 underline-offset-4 hover:text-white hover:underline">
                  Returning user? Activate Your Account
                </Link>
              </div>
            </div>

            <div className="mt-5 flex justify-center lg:justify-start">
              <button
                type="button"
                onClick={() => setDownloadOpen(true)}
                className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-xs font-semibold text-white shadow-sm backdrop-blur-sm transition hover:bg-white/20"
              >
                <Download className="h-3.5 w-3.5" /> Download the Mobile App
              </button>
            </div>

            <div className="mt-4 max-w-md">{shoppingNoticeBanner}</div>
          </section>

          <aside className="hidden lg:block">
            <div className="auth-dark rounded-2xl border border-white/15 bg-black/55 p-7 shadow-2xl shadow-black/60 backdrop-blur-md">
              <h2 className="text-3xl font-bold tracking-tight text-white">Sign In</h2>
              <p className="mt-1 text-sm text-white/60">Use your Staff ID and password to continue.</p>
              <div className="mt-4">{signInForm}</div>
            </div>
          </aside>
        </div>
      </main>

      <footer className="relative z-10 min-h-8 shrink-0 px-5 pb-4">
        <p className="mx-auto max-w-full overflow-hidden text-ellipsis whitespace-nowrap text-center text-[11px] text-white/50">
          © {new Date().getFullYear()} Cooperative Limited
          {supportEmail && (
            <>
              {" · "}
              <a href={`mailto:${supportEmail}`} className="hover:text-white/80">{supportEmail}</a>
            </>
          )}
        </p>
      </footer>

      <Dialog open={signInOpen} onOpenChange={setSignInOpen}>
        <DialogContent overlayClassName="bg-black/70 backdrop-blur-[2px]" className="w-[calc(100vw-2.5rem)] max-w-sm overflow-hidden rounded-3xl border border-white/20 bg-black/55 p-5 text-white shadow-[0_35px_100px_-10px_rgba(0,0,0,0.95)] backdrop-blur-xl [&>button]:right-4 [&>button]:top-4 [&>button]:text-white">
          <DialogHeader className="text-left">
            <DialogTitle className="text-2xl font-bold tracking-tight text-white">Sign In</DialogTitle>
            <DialogDescription className="text-xs text-white/60">
              Use your Staff ID and password to continue.
            </DialogDescription>
          </DialogHeader>
          <div className="auth-dark">{signInForm}</div>
        </DialogContent>
      </Dialog>

      <Dialog open={downloadOpen} onOpenChange={setDownloadOpen}>
        <DialogContent className="w-[calc(100vw-2rem)] max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle>Download the Mobile App</DialogTitle>
            <DialogDescription>Choose your device. The download links will be available at launch.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              className="flex h-12 items-center justify-center gap-2 rounded-xl bg-[#3DDC84] px-3 text-sm font-bold text-[#073042] transition hover:brightness-105"
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
                <path d="M17.6 9.48l1.84-3.18a.55.55 0 0 0-.22-.75.55.55 0 0 0-.75.22l-1.86 3.22A11.42 11.42 0 0 0 12 8.2c-1.68 0-3.27.3-4.74.84L5.4 5.72a.55.55 0 0 0-.75-.22.55.55 0 0 0-.22.75l1.84 3.18A10.19 10.19 0 0 0 2 18h20a10.19 10.19 0 0 0-4.4-8.52zM7 15.25a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5zm10 0a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5z" />
              </svg>
              Android
            </button>
            <button
              type="button"
              className="flex h-12 items-center justify-center gap-2 rounded-xl bg-black px-3 text-sm font-bold text-white transition hover:bg-black/90"
            >
              <Apple className="h-5 w-5" /> iOS
            </button>
          </div>
        </DialogContent>
      </Dialog>

      <ForgotPasswordDialog open={forgotOpen} onOpenChange={setForgotOpen} initialStaffId={staffId} />
    </div>
  );
};

function ForgotPasswordDialog({
  open,
  onOpenChange,
  initialStaffId,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  initialStaffId: string;
}) {
  const [staffId, setStaffId] = useState(initialStaffId);
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) setStaffId(initialStaffId);
  }, [open, initialStaffId]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (staffId.replace(/\D/g, "").length < 1)
      return toast.error("Enter your Staff ID");
    if (phone.replace(/\D/g, "").length !== 11)
      return toast.error("Enter your 11-digit telephone");
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke(
        "member-password-reset",
        {
          body: { mode: "self", staffId, telephone: phone },
        },
      );
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      if ((data as any)?.duplicate) {
        toast.success("A reset request is already pending", {
          description:
            "The administrator will contact you shortly with a new password.",
        });
      } else {
        toast.success("Reset request submitted", {
          description:
            "The administrator will set a new password and communicate it to you.",
        });
      }
      setPhone("");
      onOpenChange(false);
    } catch (e) {
      toast.error("Request failed", { description: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Request Password Reset</DialogTitle>
          <DialogDescription>
            For your security, passwords can only be changed by an
            administrator. Verify your identity with your Staff ID and
            registered telephone, and we'll notify the admin team to reset your
            password.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <div className="space-y-1.5">
            <Label>Staff ID</Label>
            <Input
              inputMode="numeric"
              maxLength={4}
              value={staffId}
              onChange={(e) =>
                setStaffId(e.target.value.replace(/\D/g, "").slice(0, 4))
              }
              placeholder="Enter your Staff ID"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Telephone (11 digits)</Label>
            <Input
              inputMode="numeric"
              maxLength={11}
              value={phone}
              onChange={(e) =>
                setPhone(e.target.value.replace(/\D/g, "").slice(0, 11))
              }
              placeholder="08012345678"
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={busy}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Submitting…" : "Send Request"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const LandingPage = () => <LandingInner />;

export default LandingPage;
