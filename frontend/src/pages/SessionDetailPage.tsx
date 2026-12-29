import { useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Calendar, CheckCircle2, Clock, ExternalLink, Globe, Lock, ShieldCheck, Users } from "lucide-react";
import { apiFetch, ApiError } from "../api/client";
import { formatLocalDateTime, formatPrice, type BookingItem, type SessionItem } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { PaymentModal } from "../components/PaymentModal";
import { SessionCover } from "../components/SessionCover";
import { StatusBadge } from "../components/StatusBadge";
import { Button } from "../components/ui/button";
import { Skeleton } from "../components/ui/skeleton";
import { formatDuration, getInitials } from "../lib/utils";

export function SessionDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const qc = useQueryClient();

  const attemptKeyRef = useRef<string>(crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const [pendingBooking, setPendingBooking] = useState<BookingItem | null>(null);

  const { data: session, isLoading, isError } = useQuery({
    queryKey: ["session", id, user?.id ?? "anon"],
    queryFn: ({ signal }) => apiFetch<SessionItem>(`/api/sessions/${id}`, { signal }),
    enabled: Boolean(id) && !authLoading,
  });

  const { data: similar } = useQuery({
    queryKey: ["session-similar", id],
    queryFn: ({ signal }) => apiFetch<SessionItem[]>(`/api/sessions/${id}/similar`, { signal }),
    enabled: Boolean(id),
  });

  if (authLoading || isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-64 w-full rounded-2xl" />
        <div className="grid gap-6 lg:grid-cols-12">
          <Skeleton className="h-52 lg:col-span-8" />
          <Skeleton className="h-64 lg:col-span-4" />
        </div>
      </div>
    );
  }

  if (isError || !session) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-center text-sm text-rose-800">
        Session not found.{" "}
        <Link to="/" className="font-semibold underline">
          Return to Explore
        </Link>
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
    try {
      const booking = await apiFetch<BookingItem>(`/api/sessions/${session.id}/bookings`, {
        method: "POST",
        headers: { "Idempotency-Key": attemptKeyRef.current },
      });
      attemptKeyRef.current = crypto.randomUUID();
      qc.invalidateQueries({ queryKey: ["session", id] });
      qc.invalidateQueries({ queryKey: ["bookings"] });
      if (booking.status === "held" && booking.price_paise > 0) {
        setPendingBooking(booking);
        toast.info("Seat held for 3 minutes — complete payment or close to release.");
      } else {
        toast.success("Seat confirmed! Your private meeting link is now unlocked.");
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not complete booking.");
    } finally {
      setBusy(false);
    }
  };

  const handleWaitlist = async () => {
    if (!user) {
      navigate("/auth/done");
      return;
    }
    setBusy(true);
    try {
      await apiFetch(`/api/sessions/${session.id}/waitlist`, { method: "POST" });
      toast.success("You're on the waitlist! We'll keep your spot queued.");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not join waitlist.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <nav className="flex items-center gap-2 text-xs text-stone-500">
        <Link to="/" className="hover:text-sage-700">
          Explore
        </Link>
        <span>/</span>
        <span className="truncate text-charcoal">{session.title}</span>
      </nav>

      {/* Editorial Cover */}
      <SessionCover session={session} className="h-56 w-full rounded-[1.5rem] border border-sand-200 shadow-soft sm:h-72" />

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Main Editorial Content */}
        <div className="space-y-6 lg:col-span-8">
          <div>
            <div className="flex items-center gap-2.5">
              <StatusBadge status={session.status} />
              <span className="inline-flex items-center gap-1 text-xs text-stone-500">
                <Clock className="h-3.5 w-3.5" />
                {formatDuration(session.starts_at, session.ends_at)}
              </span>
            </div>
            <h1 className="mt-3 font-serif text-3xl text-charcoal sm:text-4xl">
              {session.title}
            </h1>
          </div>

          {/* Host Card */}
          <div className="flex items-center gap-3.5 rounded-2xl border border-sand-200 bg-white p-4 shadow-soft">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-sage-100 text-sm font-semibold text-sage-800">
              {getInitials(session.creator_name)}
            </span>
            <div>
              <div className="text-xs uppercase tracking-wider text-stone-500">Guided by</div>
              <div className="text-sm font-semibold text-charcoal">
                {session.creator_name || "Ahoum Guide"}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-sand-200 bg-white p-6 shadow-soft">
            <h2 className="font-serif text-xl text-charcoal">About this session</h2>
            <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-stone-700">
              {session.description || "A mindful live gathering held in a calm, welcoming space."}
            </p>
          </div>

          {/* Private Meeting Link Block */}
          {session.meeting_link ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-5">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="h-5 w-5 text-emerald-700" />
                <div>
                  <div className="text-sm font-semibold text-emerald-900">
                    Private meeting link unlocked
                  </div>
                  <div className="text-xs text-emerald-800/80">
                    Only visible to confirmed guests and the session host.
                  </div>
                </div>
              </div>
              <a
                href={session.meeting_link}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                Join session <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          ) : (
            <div className="flex items-center gap-3 rounded-2xl border border-sand-200 bg-sand-100/70 p-4 text-xs text-stone-600">
              <Lock className="h-4 w-4 shrink-0 text-stone-500" />
              Meeting link is kept private until your booking is confirmed.
            </div>
          )}
        </div>

        {/* Sticky Booking Panel */}
        <aside className="lg:col-span-4">
          <div className="sticky top-24 space-y-5 rounded-2xl border border-sand-200 bg-white p-6 shadow-lift">
            <div className="flex items-baseline justify-between">
              <div className="font-serif text-3xl text-sage-800">
                {formatPrice(session.price_paise)}
              </div>
              <span className="text-xs font-medium text-stone-500">per seat</span>
            </div>

            <div className="space-y-3 border-y border-sand-100 py-4 text-xs text-stone-700">
              <div className="flex items-start gap-2.5">
                <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-sage-600" />
                <div>
                  <div className="font-medium">{formatLocalDateTime(session.starts_at)}</div>
                  <div className="text-stone-500">Your local time</div>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <Globe className="h-4 w-4 shrink-0 text-sage-600" />
                <span>Host time zone: {session.creator_tz}</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Users className="h-4 w-4 shrink-0 text-sage-600" />
                <span>
                  <strong>{session.seats_available}</strong> of {session.capacity} seats available
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="h-4 w-4 shrink-0 text-sage-600" />
                <span>Free cancel up to {session.cancel_cutoff_hours}h before start</span>
              </div>
            </div>

            {isOwnSession ? (
              <Link to="/creator" className="block">
                <Button variant="secondary" className="w-full">
                  Manage in Creator Studio
                </Button>
              </Link>
            ) : alreadyBooked ? (
              <Link to="/dashboard" className="block">
                <Button className="w-full">
                  View Booking ({session.user_booking_status})
                </Button>
              </Link>
            ) : isFull && !isCancelled && !isPast ? (
              <Button className="w-full" size="lg" variant="secondary" disabled={busy} onClick={handleWaitlist}>
                {busy ? "Joining waitlist…" : "Session Full — Join Waitlist"}
              </Button>
            ) : (
              <Button
                className="w-full"
                size="lg"
                disabled={busy || isPast || isFull || isCancelled}
                onClick={handleBook}
              >
                {isCancelled
                  ? "Session Cancelled"
                  : isPast
                    ? "Session Has Started"
                    : isFull
                      ? "Session Full"
                      : busy
                        ? "Reserving your seat…"
                        : "Book Now"}
              </Button>
            )}
          </div>
        </aside>
      </div>

      {/* Similar Sessions */}
      {pendingBooking && (
        <PaymentModal
          booking={pendingBooking}
          onClose={() => {
            setPendingBooking(null);
            qc.invalidateQueries({ queryKey: ["session", id] });
            qc.invalidateQueries({ queryKey: ["bookings"] });
            qc.invalidateQueries({ queryKey: ["sessions"] });
          }}
          onSuccess={() => {
            setPendingBooking(null);
            qc.invalidateQueries({ queryKey: ["session", id] });
            qc.invalidateQueries({ queryKey: ["bookings"] });
            qc.invalidateQueries({ queryKey: ["notifications"] });
          }}
        />
      )}

      {similar && similar.length > 0 && (
        <section className="space-y-4 border-t border-sand-200 pt-8">
          <h2 className="font-serif text-2xl text-charcoal">Similar sessions you may enjoy</h2>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {similar.slice(0, 3).map((item) => (
              <Link
                key={item.id}
                to={`/sessions/${item.id}`}
                className="group overflow-hidden rounded-2xl border border-sand-200 bg-white shadow-soft transition-smooth hover:-translate-y-0.5 hover:border-sage-300 hover:shadow-lift"
              >
                <SessionCover session={item} className="h-32 w-full" />
                <div className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-serif text-lg leading-snug text-charcoal group-hover:text-sage-700">
                      {item.title}
                    </h3>
                    <span className="shrink-0 text-xs font-semibold text-sage-700">
                      {formatPrice(item.price_paise)}
                    </span>
                  </div>
                  <div className="mt-1.5 text-xs text-stone-500">
                    {formatLocalDateTime(item.starts_at)} · {item.seats_available} left
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
