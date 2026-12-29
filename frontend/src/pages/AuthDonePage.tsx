import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Sparkles } from "lucide-react";
import { apiFetch, ApiError, refreshAccessToken } from "../api/client";
import type { UserProfile } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { Button } from "../components/ui/button";

export function AuthDonePage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { user, setSession } = useAuth();

  const [email, setEmail] = useState("seeker@ahoum.demo");
  const [name, setName] = useState("Aarav Mehta");
  const [error, setError] = useState<string | null>(params.get("error"));
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (params.get("ok") === "1") {
      refreshAccessToken().then((ok) => {
        if (ok) {
          toast.success("Welcome back to Ahoum.");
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

  const handleDevLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const data = await apiFetch<{ access: string; user: UserProfile }>("/api/auth/dev-login", {
        method: "POST",
        body: JSON.stringify({ email, name }),
        retryOn401: false,
      });
      setSession(data.access, data.user);
      toast.success(`Signed in as ${data.user.name || data.user.email}`);
      navigate("/dashboard", { replace: true });
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Sign-in failed.";
      setError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto my-6 max-w-md rounded-[1.5rem] border border-sand-200 bg-white p-8 shadow-lift">
      <div className="flex flex-col items-center text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-sage-600 text-white shadow-sm">
          <Sparkles className="h-5 w-5" />
        </span>
        <h1 className="mt-4 font-serif text-2xl text-charcoal">Welcome to Ahoum</h1>
        <p className="mt-1.5 text-xs text-stone-500">
          Your access token stays in memory only; refresh tokens live in HttpOnly cookies.
        </p>
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
          {error}
        </div>
      )}

      <a
        href="/api/auth/google/start"
        className="mt-6 flex h-11 w-full items-center justify-center rounded-full border border-sand-300 bg-white px-4 text-sm font-medium text-charcoal shadow-sm transition-smooth hover:bg-sand-50"
      >
        Continue with Google
      </a>

      <div className="my-5 flex items-center gap-3 text-[11px] uppercase tracking-[0.14em] text-stone-400">
        <span className="h-px flex-1 bg-sand-200" />
        Local dev shortcut
        <span className="h-px flex-1 bg-sand-200" />
      </div>

      <form onSubmit={handleDevLogin} className="space-y-3">
        <div>
          <label htmlFor="dev-email" className="mb-1 block text-xs font-medium text-stone-600">
            Email address
          </label>
          <input
            id="dev-email"
            name="email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full rounded-xl border border-sand-300 px-3.5 py-2 text-sm outline-none focus:border-sage-600"
          />
        </div>
        <div>
          <label htmlFor="dev-name" className="mb-1 block text-xs font-medium text-stone-600">
            Display name
          </label>
          <input
            id="dev-name"
            name="name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your name"
            className="w-full rounded-xl border border-sand-300 px-3.5 py-2 text-sm outline-none focus:border-sage-600"
          />
        </div>
        <Button type="submit" disabled={busy} className="mt-1 w-full" size="lg">
          {busy ? "Signing in…" : "Continue (Dev Mode)"}
        </Button>
      </form>
    </div>
  );
}
