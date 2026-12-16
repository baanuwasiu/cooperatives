import { useState } from "react";

import { Link } from "react-router-dom";

import { Eye, EyeOff, LogIn, ArrowRight } from "lucide-react";

import { Button } from "@/shared/ui/button";

import { Input } from "@/shared/ui/input";

import { useLoading } from "@/shared/components/LoadingProvider";

import { useAuth } from "@/shared/AuthContext";

import { supabase } from "@/shared/integrations/supabase/client";

import logo from "@/shared/assets/images/cmsmcs_logo.png";



export default function Login() {

  const [code, setCode] = useState("");

  const [password, setPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);

  const [error, setError] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);

  const { loadingNavigate } = useLoading();

  const { signInWithStaffId, signOut } = useAuth();



  const handleCodeChange = (e: React.ChangeEvent<HTMLInputElement>) => {

    const raw = e.target.value;

    // If input looks like an email, keep verbatim; else restrict to 4 digits (Staff ID).

    if (/[@a-zA-Z._-]/.test(raw)) {

      setCode(raw.trim());

    } else {

      setCode(raw.replace(/\D/g, "").slice(0, 4));

    }

    setError(null);

  };



  const handleSubmit = async (e: React.FormEvent) => {

    e.preventDefault();

    setError(null);

    const identifier = code.trim();

    if (!identifier) return setError("Enter your Staff ID or email");

    if (!password) return setError("Enter your password");



    setSubmitting(true);

    const isEmail = identifier.includes("@");

    if (isEmail) {

      const { error: signInErr } = await supabase.auth.signInWithPassword({

        email: identifier.toLowerCase(),

        password,

      });

      if (signInErr) {

        setSubmitting(false);

        return setError("Invalid email or password.");

      }

    } else {

      const res = await signInWithStaffId(identifier, password);

      if (!res.success) {

        setSubmitting(false);

        return setError(res.error || "Sign-in failed");

      }

    }

    // Ask the server who this is, rather than reading `user_roles` here.

    //

    // `user_roles` is the legacy table; the permission classes read Django *groups*,

    // which `apps.members.signals` mirrors from it. Reading the table directly meant a

    // valid administrator whose access came from a group — with no `user_roles` row —

    // was refused at the login screen, while an account with a stale row got in with no

    // permissions. `/auth/me/` reports exactly the roles the API enforces.

    const { data: me, error: meErr } = await supabase.auth.getMe();

    if (meErr || !me?.user) {

      await signOut();

      setSubmitting(false);

      return setError("Sign-in succeeded but the session could not be verified.");

    }



    const staff = (me.roles ?? []).some((r) =>

      ["super_admin", "admin", "accountant", "auditor", "store_keeper", "external_auditor"].includes(r),

    );

    if (!staff) {

      await signOut();

      setSubmitting(false);

      return setError("This account does not have admin access.");

    }

    setSubmitting(false);

    loadingNavigate("/staff");

  };



  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-black px-5 py-10">
      <picture>
        <source media="(min-width: 768px)" srcSet="/landing-desktop.jpg" />
        <img src="/landing-mobile.jpg" alt="" className="absolute inset-0 h-full w-full object-cover" />
      </picture>
      <div className="absolute inset-0 bg-black/45" />
      <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/65 to-black/45" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-black/40" />

      <main className="relative z-10 w-full max-w-md">
        <div className="mb-5 flex items-center gap-3 text-white">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-[1.5px] border-white/80 bg-white/5 p-1 shadow-lg shadow-black/30 backdrop-blur-sm">
            <img src={logo} alt="Cooperative Limited" className="h-full w-full object-contain" />
          </div>
          <div>
            <p className="text-lg font-bold tracking-tight">Cooperative Limited</p>
            <p className="text-[11px] text-white/65">Staff Portal</p>
          </div>
        </div>

        <div className="auth-dark rounded-3xl border border-white/15 bg-black/55 p-6 shadow-[0_30px_90px_-20px_rgba(0,0,0,0.9)] backdrop-blur-xl sm:p-7">
          <h1 className="text-2xl font-bold tracking-tight text-white">Staff Login</h1>
          <p className="mt-1 text-xs leading-5 text-white/60">Cooperative Management System</p>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground">Staff ID or Email</label>
              <Input
                placeholder="Enter your Staff ID or email"
                value={code}
                onChange={handleCodeChange}
                inputMode={code.includes("@") ? "email" : "text"}
                className="h-12 rounded-lg bg-background"
                autoFocus
                autoComplete="username"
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
                    setError(null);
                  }}
                  className="h-12 rounded-lg bg-background pr-11"
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-lg border border-red-400/40 bg-red-500/15 px-3 py-2 text-center text-sm text-red-100">
                {error}
              </div>
            )}

            <Button type="submit" className="h-12 w-full rounded-lg text-base font-semibold" disabled={submitting}>
              {submitting ? (
                <span className="flex items-center gap-2">
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground/30 border-t-primary-foreground" />
                  Signing In…
                </span>
              ) : (
                <span>Sign In</span>
              )}
            </Button>

            <p className="pt-1 text-center text-sm text-muted-foreground">
              <Link to="/staff/forgot-password" className="font-semibold text-primary hover:underline">Forgot Password?</Link>
            </p>
          </form>
        </div>

        <footer className="mt-5 text-center text-[11px] text-white/50">
          © {new Date().getFullYear()} Cooperative Limited
        </footer>
      </main>
    </div>
  );
}
