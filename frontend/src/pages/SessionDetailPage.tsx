import { useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  Globe,
  Lock,
  ShieldCheck,
  Video,
} from "lucide-react";
import { apiFetch, ApiError } from "../api/client";
import { formatLocalDateTime, formatPrice, type BookingItem, type SessionItem } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { inferSessionCategory } from "../lib/media";
import { ErrorState } from "../components/ErrorState";
import { PaymentModal } from "../components/PaymentModal";
import { SeatMeter } from "../components/SeatMeter";
import { SessionCover } from "../components/SessionCover";
import { StatusBadge } from "../components/StatusBadge";
import { Button } from "../components/ui/button";
import { SessionDetailSkeleton } from "../components/ui/skeleton";
import { formatDuration, getInitials } from "../lib/utils";

const PREP_ITEMS: Record<string, string[]> = {
  Breathwork: [
    "A quiet space where you can sit upright comfortably",
    "A glass of water nearby",
    "Light, comfortable clothing",
  ],
  "Sound Healing": [
    "Headphones or a good speaker for clear sound",
    "A blanket, pillow, or mat to lie down comfortably",
    "Dim lighting to support rest",
  ],
  Journaling: [
    "A notebook and a pen you enjoy writing with",
    "A warm cup of tea or water",
    "A few quiet minutes without distractions",
  ],
  Meditation: [
    "A calm corner with a cushion or supportive chair",
    "Notifications silenced during the session",
    "A willingness to begin exactly where you are",
  ],
};

export function SessionDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const qc = useQueryClient();

  const attemptKeyRef = useRef<string>(crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const [pendingBooking, setPendingBooking] = useState<BookingItem | null>(null);

  const { data: session, isLoading, isError, refetch } = useQuery({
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
    return <SessionDetailSkeleton />;
  }

  if (isError || !session) {
    return (
      <div className="space-y-4">
        <ErrorState
          message="We couldn't find that session."
          onRetry={() => refetch()}
        />
        <Link to="/explore" className="inline-block">
          <Button variant="outline" size="sm">
            Return to Explore
          </Button>
        </Link>
      </div>
    );
  }

  const category = inferSessionCategory(session);
  const prepList = PREP_ITEMS[category] || PREP_ITEMS.Meditation;
  const isOwnSession = Boolean(user && session.creator_id === user.id);
  const isPast = new Date(session.starts_at) <= new Date();
  const isFull = session.seats_available <= 0;
  const isCancelled = session.status === "cancelled";
  const alreadyBooked = Boolean(session.user_booking_id);
  const formatLabel = (session.session_format || "remote").replace("_", " ");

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

  const renderPrimaryAction = (fullWidth = true) => {
    const cls = fullWidth ? "w-full" : "shrink-0";
    if (isOwnSession) {
      return (
        <Link to="/creator" className={fullWidth ? "block" : "inline-block"}>
          <Button variant="secondary" size={fullWidth ? "lg" : "md"} className={cls}>
            Manage session
          </Button>
        </Link>
      );
    }
    if (alreadyBooked) {
      return (
        <Link to="/dashboard" className={fullWidth ? "block" : "inline-block"}>
          <Button size={fullWidth ? "lg" : "md"} className={cls}>
            View booking
          </Button>
        </Link>
      );
    }
    if (isCancelled) {
      return (
        <Button size={fullWidth ? "lg" : "md"} disabled className={cls}>
          Cancelled
        </Button>
      );
    }
    if (isPast) {
      return (
        <Button size={fullWidth ? "lg" : "md"} disabled className={cls}>
          Session ended
        </Button>
      );
    }
    if (isFull) {
      return (
        <Button
          variant="secondary"
          size={fullWidth ? "lg" : "md"}
          loading={busy}
          onClick={handleWaitlist}
          className={cls}
        >
          Join waitlist
        </Button>
      );
    }
    return (
      <Button
        size={fullWidth ? "lg" : "md"}
        loading={busy}
        onClick={handleBook}
        className={cls}
      >
        Book Now
      </Button>
    );
  };

  return (
    <div className="space-y-8 pb-24 lg:pb-8">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-stone-500">
        <Link to="/explore" className="hover:text-forest">
          Explore
        </Link>
        <span aria-hidden="true">/</span>
        <span className="truncate text-ink">{session.title}</span>
      </nav>

      {/* 1. Gallery */}
      <SessionCover
        session={session}
        className="h-60 w-full rounded-[20px] border border-linen shadow-soft sm:h-80"
      />

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Main Editorial Column */}
        <div className="space-y-8 lg:col-span-8">
          {/* 2. Title & Host */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <StatusBadge status={session.status} />
              <span className="text-xs font-medium capitalize text-olive">{formatLabel}</span>
            </div>
            <h1 className="font-serif text-3xl font-medium leading-tight text-ink sm:text-5xl">
              {session.title}
            </h1>
            <div className="flex items-center gap-2.5 text-sm text-stone-600">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ivory text-xs font-semibold text-forest">
                {getInitials(session.creator_name)}
              </span>
              <span>
                Guided by <strong className="font-semibold text-ink">{session.creator_name || "Ahoum Guide"}</strong>
              </span>
            </div>
          </div>

          {/* 3. Facts Row */}
          <div className="grid grid-cols-2 gap-3 rounded-[20px] border border-linen bg-ivory p-4 text-xs sm:grid-cols-4 sm:p-5">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-stone-500">
                <Calendar className="h-3.5 w-3.5 text-olive" aria-hidden="true" />
                <span>When</span>
              </div>
              <div className="font-medium text-ink">{formatLocalDateTime(session.starts_at)}</div>
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-stone-500">
                <Clock className="h-3.5 w-3.5 text-olive" aria-hidden="true" />
                <span>Duration</span>
              </div>
              <div className="font-medium text-ink">{formatDuration(session.starts_at, session.ends_at)}</div>
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-stone-500">
                <Video className="h-3.5 w-3.5 text-olive" aria-hidden="true" />
                <span>Format</span>
              </div>
              <div className="font-medium capitalize text-ink">{formatLabel}</div>
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-stone-500">
                <Globe className="h-3.5 w-3.5 text-olive" aria-hidden="true" />
                <span>Host zone</span>
              </div>
              <div className="font-medium text-ink">{session.creator_tz}</div>
            </div>
          </div>

          {/* 4. About */}
          <section className="space-y-2.5 border-b border-linen pb-6">
            <h2 className="font-serif text-2xl font-medium text-ink">About this session</h2>
            <p className="whitespace-pre-line text-sm leading-relaxed text-stone-700 sm:text-base">
              {session.description || "A mindful live gathering held in a calm, welcoming space."}
            </p>
          </section>

          {/* 5. What to bring */}
          <section className="space-y-3 border-b border-linen pb-6">
            <h2 className="font-serif text-2xl font-medium text-ink">What to bring</h2>
            <ul className="space-y-2 text-sm text-stone-700">
              {prepList.map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-olive"
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>

          {/* 6. Cancellation policy */}
          <section className="space-y-2 border-b border-linen pb-6">
            <h2 className="font-serif text-2xl font-medium text-ink">Cancellation policy</h2>
            <div className="flex items-start gap-2.5 text-sm leading-relaxed text-stone-700">
              <ShieldCheck
                className="mt-0.5 h-4 w-4 shrink-0 text-forest"
                aria-hidden="true"
              />
              <span>
                Cancel up to <strong>{session.cancel_cutoff_hours} hours</strong> before the session
                starts for a full refund on paid bookings. If the host cancels or reschedules, you
                are automatically eligible for a full refund.
              </span>
            </div>
          </section>

          {/* 7. Host Card */}
          <section className="space-y-3">
            <h2 className="font-serif text-2xl font-medium text-ink">Your guide</h2>
            <div className="flex items-center gap-4 rounded-[20px] border border-linen bg-white p-5 shadow-soft">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-forest text-base font-semibold text-cream">
                {getInitials(session.creator_name)}
              </span>
              <div className="min-w-0">
                <div className="font-serif text-xl font-medium text-ink">
                  {session.creator_name || "Ahoum Guide"}
                </div>
                <p className="mt-0.5 text-sm text-stone-600">
                  Hosting live {category.toLowerCase()} gatherings in {session.creator_tz}.
                </p>
              </div>
            </div>
          </section>
        </div>

        {/* Desktop Sticky Booking Card */}
        <aside className="hidden lg:col-span-4 lg:block">
          <div className="sticky top-24 space-y-5 rounded-[20px] border border-linen bg-white p-6 shadow-lift">
            <div className="flex items-baseline justify-between">
              <div className="font-serif text-3xl font-semibold text-forest">
                {formatPrice(session.price_paise)}
              </div>
              <span className="text-xs font-medium text-stone-500">per seat</span>
            </div>

            <div className="space-y-4 border-y border-ivory py-4">
              <SeatMeter capacity={session.capacity} seatsTaken={session.seats_taken} />
              <div className="text-xs text-stone-600">
                Free cancel up to {session.cancel_cutoff_hours}h before start
              </div>
            </div>

            {/* Meeting link area stays locked until confirmed */}
            {session.meeting_link ? (
              <div className="space-y-2.5 rounded-[14px] border border-emerald-200 bg-emerald-50 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                  <span>Meeting link unlocked</span>
                </div>
                <a
                  href={session.meeting_link}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full bg-emerald-700 px-4 text-xs font-semibold text-white transition-smooth hover:bg-emerald-800"
                >
                  Join session <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
            ) : (
              <div className="flex items-start gap-2.5 rounded-[14px] border border-linen bg-ivory p-3.5 text-xs text-stone-600">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-stone-500" aria-hidden="true" />
                <span>Private meeting link stays locked until your booking is confirmed.</span>
              </div>
            )}

            {renderPrimaryAction(true)}
          </div>
        </aside>
      </div>

      {/* 8. Similar Sessions */}
      {similar && similar.length > 0 && (
        <section className="space-y-5 border-t border-linen pt-8">
          <h2 className="font-serif text-3xl font-medium text-ink">Similar sessions</h2>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {similar.slice(0, 3).map((item) => (
              <Link
                key={item.id}
                to={`/sessions/${item.id}`}
                className="group overflow-hidden rounded-[20px] border border-linen bg-white shadow-soft transition-smooth hover:-translate-y-0.5 hover:border-olive hover:shadow-lift"
              >
                <SessionCover session={item} className="h-36 w-full" />
                <div className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-serif text-xl font-medium leading-snug text-ink group-hover:text-forest">
                      {item.title}
                    </h3>
                    <span className="shrink-0 text-xs font-semibold text-forest">
                      {formatPrice(item.price_paise)}
                    </span>
                  </div>
                  <div className="mt-1.5 text-xs text-stone-500">
                    {formatLocalDateTime(item.starts_at)} ·{" "}
                    {item.seats_available > 0 ? `${item.seats_available} left` : "Full"}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Mobile Fixed Bottom Booking Bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-4 border-t border-linen bg-white px-4 py-3 shadow-lift lg:hidden">
        <div>
          <div className="font-serif text-2xl font-semibold leading-none text-forest">
            {formatPrice(session.price_paise)}
          </div>
          <div className="mt-1 text-xs text-stone-500">
            {isFull ? "Full" : `${session.seats_available} left`}
          </div>
        </div>
        {renderPrimaryAction(false)}
      </div>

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
    </div>
  );
}
