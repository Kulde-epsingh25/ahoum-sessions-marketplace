import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { apiFetch, ApiError, refreshAccessToken } from "../api/client";
import type { UserProfile } from "../api/types";
import { useAuth } from "../auth/AuthContext";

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
        if (ok) navigate("/dashboard", { replace: true });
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
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Sign-in failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-md rounded-2xl border border-sand-200 bg-white p-7 shadow-sm">
      <h1 className="text-xl font-semibold text-stone-900">Sign in to Ahoum</h1>
      <p className="mt-1 text-xs text-stone-500">
        Access tokens are kept in memory only; refresh tokens stay in HttpOnly cookies.
      </p>

      {error && (
        <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
          {error}
        </div>
      )}

      <a
        href="/api/auth/google/start"
        className="mt-5 flex w-full items-center justify-center rounded-lg border border-stone-300 bg-white px-4 py-2.5 text-sm font-medium text-stone-800 hover:bg-stone-50"
      >
        Continue with Google
      </a>

      <div className="my-5 flex items-center gap-3 text-[11px] uppercase tracking-wider text-stone-400">
        <span className="h-px flex-1 bg-sand-200" />
        Local dev shortcut
        <span className="h-px flex-1 bg-sand-200" />
      </div>

      <form onSubmit={handleDevLogin} className="space-y-3">
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Email"
          className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-sage-600"
        />
        <input
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Display name"
          className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-sage-600"
        />
        <button
          disabled={busy}
          className="w-full rounded-lg bg-sage-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sage-800 disabled:opacity-50"
        >
          {busy ? "Signing in…" : "Continue (Dev Mode)"}
        </button>
      </form>
    </div>
  );
}
