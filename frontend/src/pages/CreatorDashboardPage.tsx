import { useState } from "react";
import { Navigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, ApiError } from "../api/client";
import {
  formatLocalDateTime,
  formatPrice,
  type CreatorBookingRow,
  type SessionItem,
} from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { StatusBadge } from "../components/StatusBadge";

export function CreatorDashboardPage() {
  const { user, loading } = useAuth();
  const qc = useQueryClient();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [capacity, setCapacity] = useState(12);
  const [priceRupees, setPriceRupees] = useState(0);
  const [meetingLink, setMeetingLink] = useState("https://meet.jit.si/ahoum-session");
  const [msg, setMsg] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const { data: sessions } = useQuery({
    queryKey: ["creator-sessions"],
    queryFn: ({ signal }) => apiFetch<SessionItem[]>("/api/creator/sessions", { signal }),
    enabled: Boolean(user && user.role === "creator"),
  });

  const { data: attendees } = useQuery({
    queryKey: ["creator-bookings", selectedId],
    queryFn: ({ signal }) =>
      apiFetch<CreatorBookingRow[]>(`/api/creator/sessions/${selectedId}/bookings`, { signal }),
    enabled: Boolean(selectedId),
  });

  if (loading) return <div className="p-8 text-sm text-stone-500">Loading…</div>;
  if (!user) return <Navigate to="/auth/done" replace />;
  if (user.role !== "creator") return <Navigate to="/dashboard" replace />;

  const createDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      await apiFetch("/api/creator/sessions", {
        method: "POST",
        body: JSON.stringify({
          title,
          description,
          starts_at: new Date(startsAt).toISOString(),
          ends_at: new Date(endsAt).toISOString(),
          capacity: Number(capacity),
          price_paise: Math.round(Number(priceRupees) * 100),
          meeting_link: meetingLink,
        }),
      });
      setTitle("");
      setDescription("");
      qc.invalidateQueries({ queryKey: ["creator-sessions"] });
      setMsg("Draft session created.");
    } catch (err) {
      setMsg(err instanceof ApiError ? err.message : "Could not create session.");
    }
  };

  const act = async (id: string, action: "publish" | "cancel") => {
    setMsg(null);
    try {
      await apiFetch(`/api/creator/sessions/${id}/${action}`, { method: "POST" });
      qc.invalidateQueries({ queryKey: ["creator-sessions"] });
      qc.invalidateQueries({ queryKey: ["sessions"] });
    } catch (err) {
      setMsg(err instanceof ApiError ? err.message : `Could not ${action} session.`);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <section className="space-y-4 lg:col-span-7">
        <h1 className="text-xl font-semibold text-stone-900">Creator Studio</h1>
        {msg && (
          <div className="rounded-lg border border-sand-200 bg-white px-3.5 py-2 text-xs text-stone-800">
            {msg}
          </div>
        )}

        <div className="space-y-3">
          {sessions?.map((s) => (
            <div key={s.id} className="rounded-xl border border-sand-200 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold text-stone-900">{s.title}</div>
                  <div className="mt-0.5 text-xs text-stone-500">
                    {formatLocalDateTime(s.starts_at)} · {formatPrice(s.price_paise)} ·{" "}
                    {s.seats_taken}/{s.capacity} booked
                  </div>
                </div>
                <StatusBadge status={s.status} />
              </div>

              <div className="mt-3 flex flex-wrap gap-3 text-xs font-medium">
                {s.status === "draft" && (
                  <button
                    onClick={() => act(s.id, "publish")}
                    className="text-emerald-700 hover:underline"
                  >
                    Publish
                  </button>
                )}
                {s.status !== "cancelled" && (
                  <button
                    onClick={() => act(s.id, "cancel")}
                    className="text-rose-700 hover:underline"
                  >
                    Cancel session
                  </button>
                )}
                <button
                  onClick={() => setSelectedId(s.id === selectedId ? null : s.id)}
                  className="text-sage-700 hover:underline"
                >
                  {selectedId === s.id ? "Hide bookings" : "View bookings"}
                </button>
              </div>

              {selectedId === s.id && (
                <div className="mt-3 rounded-lg bg-sand-50 p-3 text-xs">
                  {!attendees?.length ? (
                    <span className="text-stone-500">No bookings yet.</span>
                  ) : (
                    <ul className="space-y-1.5">
                      {attendees.map((a) => (
                        <li key={a.id} className="flex items-center justify-between">
                          <span>
                            {a.user_name || a.user_email} ({a.user_email})
                          </span>
                          <StatusBadge status={a.status} />
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      <aside className="lg:col-span-5">
        <form
          onSubmit={createDraft}
          className="space-y-3 rounded-2xl border border-sand-200 bg-white p-5 shadow-sm"
        >
          <h2 className="text-sm font-semibold text-stone-900">Create Draft Session</h2>
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Session title"
            className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-sage-600"
          />
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Description"
            className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-sage-600"
          />
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <label className="text-[11px] text-stone-500">
              Starts (local time)
              <input
                type="datetime-local"
                required
                value={startsAt}
                onChange={(e) => setStartsAt(e.target.value)}
                className="mt-1 w-full rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs"
              />
            </label>
            <label className="text-[11px] text-stone-500">
              Ends (local time)
              <input
                type="datetime-local"
                required
                value={endsAt}
                onChange={(e) => setEndsAt(e.target.value)}
                className="mt-1 w-full rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs"
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-[11px] text-stone-500">
              Capacity
              <input
                type="number"
                min={1}
                value={capacity}
                onChange={(e) => setCapacity(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs"
              />
            </label>
            <label className="text-[11px] text-stone-500">
              Price (₹, 0 = Free)
              <input
                type="number"
                min={0}
                value={priceRupees}
                onChange={(e) => setPriceRupees(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs"
              />
            </label>
          </div>
          <input
            type="url"
            value={meetingLink}
            onChange={(e) => setMeetingLink(e.target.value)}
            placeholder="Private meeting link"
            className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-sage-600"
          />
          <button className="w-full rounded-lg bg-sage-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sage-800">
            Save Draft
          </button>
        </form>
      </aside>
    </div>
  );
}
