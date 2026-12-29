import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { CheckCircle2, Eye, EyeOff, Lock, Sparkles } from "lucide-react";
import { apiFetch, ApiError, refreshAccessToken } from "../api/client";
import type { UserProfile } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { Button } from "../components/ui/button";
import { cn } from "../lib/utils";

const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

const registerSchema = z.object({
  name: z.string().trim().min(2, "Enter your full name"),
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

type LoginForm = z.infer<typeof loginSchema>;
type RegisterForm = z.infer<typeof registerSchema>;

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

function GitHubIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 fill-current" aria-hidden="true">
      <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2z" />
    </svg>
  );
}

export function AuthDonePage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { user, setSession } = useAuth();

  const [mode, setMode] = useState<"login" | "register">(
    params.get("mode") === "signup" ? "register" : "login"
  );
  const [showPw, setShowPw] = useState(false);
  const [devOpen, setDevOpen] = useState(false);
  const [devEmail, setDevEmail] = useState("seeker@ahoum.demo");
  const [devName, setDevName] = useState("Aarav Mehta");
  const [error, setError] = useState<string | null>(params.get("error"));
  const [devBusy, setDevBusy] = useState(false);

  const loginForm = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const registerForm = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: "", email: "", password: "" },
  });

  useEffect(() => {
    if (params.get("ok") === "1") {
      refreshAccessToken().then((ok) => {
        if (ok) {
          toast.success("Welcome to Ahoum.");
          navigate("/dashboard", { replace: true });
        }
      });
    }
  }, [params, navigate]);

  useEffect(() => {
    if (user && !params.get("error")) {
      navigate("/dashboard", { replace: true });
    }
  }, [user, params, navigate]);

  const onLogin = async (values: LoginForm) => {
    setError(null);
    try {
      const data = await apiFetch<{ access: string; user: UserProfile }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify(values),
        retryOn401: false,
      });
      setSession(data.access, data.user);
      toast.success(`Welcome back, ${data.user.name || data.user.email}`);
      navigate("/dashboard", { replace: true });
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Could not sign in.";
      setError(msg);
    }
  };

  const onRegister = async (values: RegisterForm) => {
    setError(null);
    try {
      const data = await apiFetch<{ access: string; user: UserProfile }>("/api/auth/register", {
        method: "POST",
        body: JSON.stringify(values),
        retryOn401: false,
      });
      setSession(data.access, data.user);
      toast.success("Account created! Welcome to Ahoum.");
      navigate("/dashboard", { replace: true });
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Could not create account.";
      setError(msg);
    }
  };

  const handleDevLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setDevBusy(true);
    setError(null);
    try {
      const data = await apiFetch<{ access: string; user: UserProfile }>("/api/auth/dev-login", {
        method: "POST",
        body: JSON.stringify({ email: devEmail, name: devName }),
        retryOn401: false,
      });
      setSession(data.access, data.user);
      toast.success(`Signed in as ${data.user.name || data.user.email}`);
      navigate("/dashboard", { replace: true });
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Sign-in failed.";
      setError(msg);
    } finally {
      setDevBusy(false);
    }
  };

  return (
    <div className="mx-auto my-4 grid max-w-4xl overflow-hidden rounded-[1.75rem] border border-sand-200 bg-white shadow-lift lg:grid-cols-12">
      {/* Editorial Left Panel */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-sage-800 via-sage-700 to-sage-900 p-10 text-ivory lg:col-span-5 lg:flex">
        <svg
          viewBox="0 0 240 240"
          className="pointer-events-none absolute -bottom-16 -right-16 h-72 w-72 opacity-15"
          aria-hidden="true"
        >
          <circle cx="120" cy="120" r="95" fill="none" stroke="currentColor" strokeWidth="1" />
          <circle cx="120" cy="120" r="65" fill="none" stroke="currentColor" strokeWidth="1" />
          <circle cx="120" cy="120" r="35" fill="none" stroke="currentColor" strokeWidth="1" />
          <path d="M120 15v210M15 120h210" stroke="currentColor" strokeWidth="0.7" />
        </svg>

        <div className="relative">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-[11px] font-medium tracking-wider uppercase">
            <Sparkles className="h-3.5 w-3.5" />
            Ahoum Sessions
          </div>
          <h2 className="mt-6 font-serif text-3xl leading-tight">
            A calm space for live mindfulness and guided practice.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-sage-100/90">
            Reserve small-group sessions in breathwork, meditation, sound healing, and journaling.
          </p>
        </div>

        <ul className="relative space-y-3 text-xs text-sage-100">
          {[
            "Atomic seat reservations — never oversold",
            "Private meeting links unlocked after confirmation",
            "HttpOnly refresh cookies & memory-only JWTs",
          ].map((line) => (
            <li key={line} className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-sage-200" />
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </aside>

      {/* Right Auth Panel */}
      <div className="p-7 sm:p-10 lg:col-span-7">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="font-serif text-2xl text-charcoal sm:text-3xl">
              {mode === "login" ? "Welcome back" : "Create your account"}
            </h1>
            <p className="mt-1 text-xs text-stone-500">
              {mode === "login"
                ? "Sign in to manage your bookings and live sessions."
                : "Join Ahoum to book or host mindful gatherings."}
            </p>
          </div>
        </div>

        {/* Mode Switcher */}
        <div className="mt-6 grid grid-cols-2 rounded-full bg-sand-100 p-1 text-xs font-medium">
          {(["login", "register"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                setMode(m);
                setError(null);
              }}
              className={cn(
                "rounded-full py-2 transition-smooth",
                mode === m ? "bg-white text-sage-800 shadow-sm" : "text-stone-600 hover:text-charcoal"
              )}
            >
              {m === "login" ? "Sign in" : "Create account"}
            </button>
          ))}
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
            {error}
          </div>
        )}

        {/* OAuth Providers */}
        <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <a
            href="/api/auth/google/start"
            className="flex h-10 items-center justify-center gap-2 rounded-full border border-sand-300 bg-white px-4 text-xs font-medium text-charcoal shadow-sm transition-smooth hover:border-sage-400 hover:bg-sand-50"
          >
            <GoogleIcon />
            Google
          </a>
          <a
            href="/api/auth/github/start"
            className="flex h-10 items-center justify-center gap-2 rounded-full border border-sand-300 bg-charcoal px-4 text-xs font-medium text-white shadow-sm transition-smooth hover:bg-stone-800"
          >
            <GitHubIcon />
            GitHub
          </a>
        </div>

        <div className="my-5 flex items-center gap-3 text-[11px] uppercase tracking-[0.14em] text-stone-400">
          <span className="h-px flex-1 bg-sand-200" />
          or continue with email
          <span className="h-px flex-1 bg-sand-200" />
        </div>

        {/* Email / Password Forms */}
        {mode === "login" ? (
          <form onSubmit={loginForm.handleSubmit(onLogin)} className="space-y-3.5">
            <div>
              <label htmlFor="login-email" className="mb-1 block text-xs font-medium text-stone-600">
                Email address
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                {...loginForm.register("email")}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-sand-300 px-3.5 py-2.5 text-sm outline-none focus:border-sage-600"
              />
              {loginForm.formState.errors.email && (
                <p className="mt-1 text-xs text-rose-600">
                  {loginForm.formState.errors.email.message}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="login-password" className="mb-1 block text-xs font-medium text-stone-600">
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPw ? "text" : "password"}
                  autoComplete="current-password"
                  {...loginForm.register("password")}
                  placeholder="Enter your password"
                  className="w-full rounded-xl border border-sand-300 px-3.5 py-2.5 pr-10 text-sm outline-none focus:border-sage-600"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  aria-label={showPw ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-charcoal"
                >
                  {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {loginForm.formState.errors.password && (
                <p className="mt-1 text-xs text-rose-600">
                  {loginForm.formState.errors.password.message}
                </p>
              )}
            </div>

            <Button
              type="submit"
              disabled={loginForm.formState.isSubmitting}
              className="mt-1 w-full"
              size="lg"
            >
              {loginForm.formState.isSubmitting ? "Signing in…" : "Sign in with email"}
            </Button>
          </form>
        ) : (
          <form onSubmit={registerForm.handleSubmit(onRegister)} className="space-y-3.5">
            <div>
              <label htmlFor="reg-name" className="mb-1 block text-xs font-medium text-stone-600">
                Full name
              </label>
              <input
                id="reg-name"
                type="text"
                autoComplete="name"
                {...registerForm.register("name")}
                placeholder="Aarav Mehta"
                className="w-full rounded-xl border border-sand-300 px-3.5 py-2.5 text-sm outline-none focus:border-sage-600"
              />
              {registerForm.formState.errors.name && (
                <p className="mt-1 text-xs text-rose-600">
                  {registerForm.formState.errors.name.message}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="reg-email" className="mb-1 block text-xs font-medium text-stone-600">
                Email address
              </label>
              <input
                id="reg-email"
                type="email"
                autoComplete="email"
                {...registerForm.register("email")}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-sand-300 px-3.5 py-2.5 text-sm outline-none focus:border-sage-600"
              />
              {registerForm.formState.errors.email && (
                <p className="mt-1 text-xs text-rose-600">
                  {registerForm.formState.errors.email.message}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="reg-password" className="mb-1 block text-xs font-medium text-stone-600">
                Password (min 8 characters)
              </label>
              <div className="relative">
                <input
                  id="reg-password"
                  type={showPw ? "text" : "password"}
                  autoComplete="new-password"
                  {...registerForm.register("password")}
                  placeholder="Create a strong password"
                  className="w-full rounded-xl border border-sand-300 px-3.5 py-2.5 pr-10 text-sm outline-none focus:border-sage-600"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  aria-label={showPw ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-charcoal"
                >
                  {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {registerForm.formState.errors.password && (
                <p className="mt-1 text-xs text-rose-600">
                  {registerForm.formState.errors.password.message}
                </p>
              )}
            </div>

            <Button
              type="submit"
              disabled={registerForm.formState.isSubmitting}
              className="mt-1 w-full"
              size="lg"
            >
              {registerForm.formState.isSubmitting ? "Creating account…" : "Create account"}
            </Button>
          </form>
        )}

        {/* Security Note & Discreet Local Dev Shortcut */}
        <div className="mt-6 flex items-center justify-between border-t border-sand-100 pt-4 text-[11px] text-stone-500">
          <span className="inline-flex items-center gap-1">
            <Lock className="h-3 w-3 text-sage-600" />
            Protected by HttpOnly JWT rotation
          </span>
          <button
            type="button"
            onClick={() => setDevOpen((o) => !o)}
            className="font-medium text-sage-700 hover:underline"
          >
            {devOpen ? "Hide dev shortcut" : "Dev shortcut"}
          </button>
        </div>

        {devOpen && (
          <form
            onSubmit={handleDevLogin}
            className="mt-3 space-y-2.5 rounded-xl border border-sand-200 bg-sand-50 p-3.5"
          >
            <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-stone-500">
              Local Dev Mode Only
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input
                type="email"
                required
                value={devEmail}
                onChange={(e) => setDevEmail(e.target.value)}
                placeholder="seeker@ahoum.demo"
                className="rounded-lg border border-sand-300 bg-white px-3 py-1.5 text-xs outline-none focus:border-sage-600"
              />
              <input
                type="text"
                required
                value={devName}
                onChange={(e) => setDevName(e.target.value)}
                placeholder="Aarav Mehta"
                className="rounded-lg border border-sand-300 bg-white px-3 py-1.5 text-xs outline-none focus:border-sage-600"
              />
            </div>
            <Button type="submit" disabled={devBusy} variant="secondary" size="sm" className="w-full">
              {devBusy ? "Signing in…" : "Continue (Dev Mode)"}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
