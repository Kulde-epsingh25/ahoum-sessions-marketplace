import { useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Calendar, Clock, ExternalLink, Lock, Users } from "lucide-react";
import { apiFetch, ApiError } from "../api/client";
import { formatLocalDateTime, formatPrice, type BookingItem, type SessionItem } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { StatusBadge } from "../components/StatusBadge";

export function SessionDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const qc = useQueryClient();

  // One UUID per booking attempt for safe double-click/network retries (P2)
  const attemptKeyRef = useRef<string>(crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "err"; msg: string } | null>(null);

  const { data: session, isLoading, isError } = useQuery({
    queryKey: ["session", id],
    queryFn: ({ signal }) => apiFetch<SessionItem>(`/api/sessions/${id}`, { signal }),
    enabled: Boolean(id),
  });

  if (isLoading) {
    return <div className="h-64 animate-pulse rounded-2xl bg-white" />;
  }
  if (isError || !session) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800">
        Session not found. <Link to="/" className="underline">Back to catalog</Link>
      </div>
    );
  }

  const isOwnSession = Boolean(user && session.creator_id === user.id);
  const isPast = new Date(session.starts_at) <= new Date();
  const isFull = session.seats_available <= 0;
  const isCancelled = session.status === "cancelled";
  const alreadyBooked = Boolean(session.user_booking_id);

  const handleBook = async () => {
    if (!user) {
      navigate("/auth/done");
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const booking = await apiFetch<BookingItem>(`/api/sessions/${session.id}/bookings`, {
        method: "POST",
        headers: { "Idempotency-Key": attemptKeyRef.current },
      });
      attemptKeyRef.current = crypto.randomUUID();
      qc.invalidateQueries({ queryKey: ["session", id] });
      qc.invalidateQueries({ queryKey: ["bookings"] });
      setFeedback({
        kind: "ok",
        msg:
          booking.status === "confirmed"
            ? "Seat confirmed! Your meeting link is now unlocked below and in your dashboard."
            : "Seat held for 10 minutes awaiting payment. Complete checkout in your Bookings dashboard.",
      });
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Booking failed.";
      setFeedback({ kind: "err", msg });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link to="/" className="text-xs font-medium text-stone-500 hover:text-stone-800">
        ← Back to catalog
      </Link>

      <div className="rounded-2xl border border-sand-200 bg-white p-6 sm:p-8 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <StatusBadge status={session.status} />
              <span className="text-xs text-stone-500">with {session.creator_name || "Ahoum Guide"}</span>
            </div>
            <h1 className="mt-2 text-2xl font-semibold text-stone-900">{session.title}</h1>
          </div>
          <div className="text-right">
            <div className="text-2xl font-bold text-sage-800">{formatPrice(session.price_paise)}</div>
            <div className="text-[11px] text-stone-500">
              Free cancel up to {session.cancel_cutoff_hours}h before
            </div>
          </div>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-stone-700">{session.description}</p>

        <div className="mt-6 grid grid-cols-1 gap-3 rounded-xl bg-sand-50 p-4 text-xs sm:grid-cols-3">
          <div className="flex items-center gap-2 text-stone-700">
            <Calendar className="h-4 w-4 text-sage-700" />
            <span>{formatLocalDateTime(session.starts_at)}</span>
          </div>
          <div className="flex items-center gap-2 text-stone-700">
            <Clock className="h-4 w-4 text-sage-700" />
            <span>Host TZ: {session.creator_tz}</span>
          </div>
          <div className="flex items-center gap-2 text-stone-700">
            <Users className="h-4 w-4 text-sage-700" />
            <span>
              {session.seats_available} / {session.capacity} seats available
            </span>
          </div>
        </div>

        {session.meeting_link ? (
          <div className="mt-5 flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
            <span className="font-medium">Private meeting link unlocked</span>
            <a
              href={session.meeting_link}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-semibold underline"
            >
              Join session <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        ) : (
          <div className="mt-5 flex items-center gap-2 rounded-xl border border-sand-200 bg-sand-50 px-4 py-3 text-xs text-stone-500">
            <Lock className="h-3.5 w-3.5" />
            Meeting link is private and revealed only to confirmed attendees and the host.
          </div>
        )}

        {feedback && (
          <div
            className={`mt-5 rounded-xl border px-4 py-3 text-sm ${
              feedback.kind === "ok"
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : "border-rose-200 bg-rose-50 text-rose-800"
            }`}
          >
            {feedback.msg}
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-3">
          {isOwnSession ? (
            <Link
              to="/creator"
              className="rounded-lg bg-stone-800 px-5 py-2.5 text-sm font-semibold text-white"
            >
              Manage in Creator Studio
            </Link>
          ) : alreadyBooked ? (
            <Link
              to="/dashboard"
              className="rounded-lg bg-sage-700 px-5 py-2.5 text-sm font-semibold text-white"
            >
              View Booking ({session.user_booking_status})
            </Link>
          ) : (
            <button
              disabled={busy || isPast || isFull || isCancelled}
              onClick={handleBook}
              className="rounded-lg bg-sage-700 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-sage-800 disabled:opacity-50"
            >
              {isCancelled
                ? "Cancelled"
                : isPast
                  ? "Session Started"
                  : isFull
                    ? "Session Full"
                    : busy
                      ? "Reserving…"
                      : "Book Now"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
