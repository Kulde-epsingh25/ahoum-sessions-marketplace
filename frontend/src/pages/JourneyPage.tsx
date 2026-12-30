import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Calendar,
  Compass,
  Feather,
  Sparkles,
  Users,
} from "lucide-react";
import { apiFetch } from "../api/client";
import { formatLocalDateTime, type BookingItem } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { EmptyState } from "../components/EmptyState";
import { ErrorState } from "../components/ErrorState";
import { StatusBadge } from "../components/StatusBadge";
import { Button } from "../components/ui/button";
import { TableRowSkeleton } from "../components/ui/skeleton";

export function JourneyPage() {
  const { user, loading: authLoading } = useAuth();

  const {
    data: activeBookings,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["bookings", "active", user?.id],
    queryFn: ({ signal }) => apiFetch<BookingItem[]>("/api/bookings?when=active", { signal }),
    enabled: Boolean(user),
  });

  if (authLoading) {
    return (
      <div className="space-y-4">
        <TableRowSkeleton />
        <TableRowSkeleton />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl py-10">
        <EmptyState
          message="Sign in to keep your upcoming consultations, practices, and reflections together in one calm space."
          action={
            <Link to="/auth/done?mode=signup">
              <Button size="md">Get started</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const firstName = (user.name || "there").split(" ")[0];
  const nextBooking = activeBookings?.find((b) => b.status === "confirmed") ?? activeBookings?.[0];

  return (
    <div className="space-y-10 pb-20 md:pb-8">
      {/* Greeting */}
      <header className="space-y-2 border-b border-linen pb-6">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-olive">
          <Feather className="h-3.5 w-3.5" aria-hidden="true" />
          Your journey
        </span>
        <h1 className="font-serif text-4xl font-medium text-ink sm:text-5xl">
          Welcome back, {firstName}.
        </h1>
        <p className="max-w-xl text-sm leading-relaxed text-stone-600 sm:text-base">
          Start with one small step today—explore a live gathering, practice quietly, reflect with
          the AI Companion, or revisit your{" "}
          <Link to="/growth" className="font-semibold text-forest underline">
            personal timeline
          </Link>
          .
        </p>
      </header>

      {/* Three Distinct Pillars */}
      <section className="space-y-4">
        <h2 className="font-serif text-2xl font-medium text-ink">Ways to move forward</h2>
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {/* Human Practitioners — LIVE */}
          <div className="flex flex-col justify-between rounded-[20px] border border-linen bg-white p-6 shadow-soft">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-ivory px-3 py-1 text-xs font-semibold text-forest">
                  <Users className="h-3.5 w-3.5" aria-hidden="true" />
                  Human-led
                </span>
                <span className="text-xs font-medium text-olive">Available now</span>
              </div>
              <h3 className="font-serif text-2xl font-medium text-ink">Live sessions & guides</h3>
              <p className="text-sm leading-relaxed text-stone-600">
                Join scheduled breathwork, meditation, sound healing, and journaling sessions led by
                real practitioners.
              </p>
            </div>
            <Link to="/practitioners" className="mt-5 inline-block">
              <Button variant="primary" size="md" rightIcon={<ArrowRight className="h-4 w-4" />}>
                View practitioners
              </Button>
            </Link>
          </div>

          {/* Guided Practices — LIVE */}
          <div className="flex flex-col justify-between rounded-[20px] border border-linen bg-white p-6 shadow-soft">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-ivory px-3 py-1 text-xs font-semibold text-olive">
                  <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                  Self-guided
                </span>
                <span className="text-xs font-medium text-olive">Available now</span>
              </div>
              <h3 className="font-serif text-2xl font-medium text-ink">Guided practices</h3>
              <p className="text-sm leading-relaxed text-stone-600">
                Interactive breathing timers and journaling prompts you can return to at your own
                pace.
              </p>
            </div>
            <Link to="/practices" className="mt-5 inline-block">
              <Button variant="outline" size="md" rightIcon={<ArrowRight className="h-4 w-4" />}>
                Open library
              </Button>
            </Link>
          </div>

          {/* AI Companion — Preview */}
          <div className="flex flex-col justify-between rounded-[20px] border border-linen bg-ivory p-6">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold text-forest">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  AI-powered
                </span>
                <span className="text-xs font-medium text-olive">Preview</span>
              </div>
              <h3 className="font-serif text-2xl font-medium text-ink">AI Companion</h3>
              <p className="text-sm leading-relaxed text-stone-600">
                A private, clearly labeled AI reflection space—separate from human practitioners—to
                help you organize thoughts between sessions.
              </p>
            </div>
            <Link to="/companion" className="mt-5 inline-block">
              <Button variant="outline" size="md" rightIcon={<ArrowRight className="h-4 w-4" />}>
                Start conversation
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Upcoming Real Bookings */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-2xl font-medium text-ink">Upcoming bookings</h2>
          <Link to="/dashboard" className="text-xs font-semibold text-forest hover:underline">
            Manage all bookings
          </Link>
        </div>

        {isLoading && (
          <div className="space-y-3">
            <TableRowSkeleton />
            <TableRowSkeleton />
          </div>
        )}

        {isError && (
          <ErrorState
            message="We couldn't load your upcoming bookings."
            onRetry={() => refetch()}
          />
        )}

        {!isLoading && !isError && !nextBooking && (
          <EmptyState
            message="No upcoming sessions yet—when you reserve a live gathering, it will appear here."
            action={
              <Link to="/explore">
                <Button size="md">Browse live sessions</Button>
              </Link>
            }
          />
        )}

        {!isLoading && !isError && activeBookings && activeBookings.length > 0 && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {activeBookings.slice(0, 4).map((b) => (
              <div
                key={b.id}
                className="flex flex-col justify-between gap-4 rounded-[20px] border border-linen bg-white p-5 shadow-soft"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <StatusBadge status={b.status} />
                    <span className="text-xs text-stone-500">
                      <Calendar className="mr-1 inline h-3.5 w-3.5 text-olive" aria-hidden="true" />
                      {formatLocalDateTime(b.session_starts_at)}
                    </span>
                  </div>
                  <h3 className="font-serif text-2xl font-medium text-ink">{b.session_title}</h3>
                </div>
                <div className="flex items-center gap-2">
                  <Link to="/dashboard">
                    <Button variant="outline" size="sm">
                      View booking
                    </Button>
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
