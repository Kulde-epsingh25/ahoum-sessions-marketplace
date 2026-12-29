import { useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Calendar, ExternalLink } from "lucide-react";
import { apiFetch, ApiError } from "../api/client";
import { formatLocalDateTime, formatPrice, type BookingItem, type UserProfile } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { StatusBadge } from "../components/StatusBadge";

export function UserDashboardPage() {
  const { user, loading, setSession, refreshProfile } = useAuth();
  const qc = useQueryClient();
  const [tab, setTab] = useState<"active" | "past">("active");
  const [name, setName] = useState(user?.name || "");
  const [msg, setMsg] = useState<string | null>(null);

  const { data: bookings, isLoading } = useQuery({
    queryKey: ["bookings", tab],
    queryFn: ({ signal }) => apiFetch<BookingItem[]>(`/api/bookings?when=${tab}`, { signal }),
    enabled: Boolean(user),
  });

  if (loading) return <div className="p-8 text-sm text-stone-500">Loading…</div>;
  if (!user) return <Navigate to="/auth/done" replace />;

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    await apiFetch<UserProfile>("/api/me", {
      method: "PATCH",
      body: JSON.stringify({ name }),
    });
    await refreshProfile();
    setMsg("Profile updated.");
  };

  const becomeCreator = async () => {
    const res = await apiFetch<{ access: string; user: UserProfile }>("/api/me/become-creator", {
      method: "POST",
    });
    setSession(res.access, res.user);
    setMsg("Creator role enabled! Open Creator Studio to publish sessions.");
  };

  const cancelBooking = async (id: string) => {
    try {
      await apiFetch(`/api/bookings/${id}/cancel`, { method: "POST" });
      qc.invalidateQueries({ queryKey: ["bookings"] });
    } catch (err) {
      setMsg(err instanceof ApiError ? err.message : "Cancellation failed.");
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-8">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-semibold text-stone-900">Your Bookings</h1>
          <div className="flex rounded-lg bg-sand-100 p-1 text-xs font-medium">
            {(["active", "past"] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`rounded-md px-3 py-1 capitalize transition ${
                  tab === t ? "bg-white text-sage-800 shadow-sm" : "text-stone-600"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        {isLoading ? (
          <div className="h-32 animate-pulse rounded-xl bg-white" />
        ) : !bookings?.length ? (
          <div className="rounded-xl border border-sand-200 bg-white p-8 text-center text-sm text-stone-500">
            No {tab} bookings yet.{" "}
            <Link to="/" className="font-medium text-sage-700 underline">
              Explore sessions
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {bookings.map((b) => (
              <div
                key={b.id}
                className="rounded-xl border border-sand-200 bg-white p-4 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <Link
                      to={`/sessions/${b.session_id}`}
                      className="text-sm font-semibold text-stone-900 hover:text-sage-800"
                    >
                      {b.session_title}
                    </Link>
                    <div className="mt-1 flex items-center gap-1.5 text-xs text-stone-500">
                      <Calendar className="h-3.5 w-3.5" />
                      {formatLocalDateTime(b.session_starts_at)} · {formatPrice(b.price_paise)}
                    </div>
                  </div>
                  <StatusBadge status={b.status} />
                </div>

                {b.schedule_changed && (
                  <p className="mt-2 rounded bg-amber-50 px-2.5 py-1 text-[11px] text-amber-800">
                    The host rescheduled this session. You may cancel for a full refund.
                  </p>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
                  {b.meeting_link && (
                    <a
                      href={b.meeting_link}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-sage-700 underline"
                    >
                      Join Link <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  {(b.status === "held" || b.status === "confirmed") && (
                    <button
                      onClick={() => cancelBooking(b.id)}
                      className="font-medium text-rose-700 hover:underline"
                    >
                      Cancel booking
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <aside className="space-y-4 lg:col-span-4">
        <div className="rounded-2xl border border-sand-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-stone-900">Profile</h2>
          <p className="mt-0.5 text-xs text-stone-500">
            {user.email} · Role: <strong className="capitalize">{user.role}</strong>
          </p>
          <form onSubmit={saveProfile} className="mt-4 space-y-3">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Display name"
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-sage-600"
            />
            <button className="w-full rounded-lg bg-sage-700 px-4 py-2 text-xs font-semibold text-white hover:bg-sage-800">
              Save profile
            </button>
          </form>

          {user.role !== "creator" && (
            <button
              onClick={becomeCreator}
              className="mt-3 w-full rounded-lg border border-sage-600 px-4 py-2 text-xs font-semibold text-sage-800 hover:bg-sage-50"
            >
              Become a Creator
            </button>
          )}

          {msg && <p className="mt-3 text-xs text-emerald-700">{msg}</p>}
        </div>
      </aside>
    </div>
  );
}
