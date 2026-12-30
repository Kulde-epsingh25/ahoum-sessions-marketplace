import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { BadgeCheck, Calendar, Clock, Globe, Users } from "lucide-react";
import { apiFetch } from "../api/client";
import { formatLocalDateTime, formatPrice, type PractitionerDetail } from "../api/types";
import { EmptyState } from "../components/EmptyState";
import { ErrorState } from "../components/ErrorState";
import { SessionCover } from "../components/SessionCover";
import { Button } from "../components/ui/button";
import { SessionCardSkeleton, Skeleton } from "../components/ui/skeleton";
import { formatDuration, getInitials } from "../lib/utils";

export function PractitionerDetailPage() {
  const { id } = useParams();

  const { data: practitioner, isLoading, isError, refetch } = useQuery({
    queryKey: ["practitioner", id],
    queryFn: ({ signal }) => apiFetch<PractitionerDetail>(`/api/practitioners/${id}`, { signal }),
    enabled: Boolean(id),
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Skeleton className="h-20 w-20 rounded-full" />
          <div className="space-y-2">
            <Skeleton className="h-7 w-48" />
            <Skeleton className="h-4 w-64" />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <SessionCardSkeleton />
          <SessionCardSkeleton />
        </div>
      </div>
    );
  }

  if (isError || !practitioner) {
    return (
      <div className="space-y-4">
        <ErrorState
          message="We couldn't find that practitioner."
          onRetry={() => refetch()}
        />
        <Link to="/practitioners" className="inline-block">
          <Button variant="outline" size="sm">
            Back to Practitioners
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-10 pb-20 md:pb-8">
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-stone-500">
        <Link to="/practitioners" className="hover:text-forest">
          Practitioners
        </Link>
        <span aria-hidden="true">/</span>
        <span className="truncate text-ink">{practitioner.name}</span>
      </nav>

      {/* Profile Header */}
      <header className="flex flex-col gap-5 rounded-[20px] border border-linen bg-white p-6 shadow-soft sm:flex-row sm:items-start sm:p-8">
        {practitioner.avatar_url ? (
          <img
            src={practitioner.avatar_url}
            alt={practitioner.name}
            className="h-20 w-20 shrink-0 rounded-full object-cover"
          />
        ) : (
          <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-forest text-xl font-semibold text-cream">
            {getInitials(practitioner.name)}
          </span>
        )}

        <div className="min-w-0 flex-1 space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-ivory px-3 py-1 text-xs font-semibold text-forest">
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              Human practitioner
            </span>
            {practitioner.is_verified && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
                <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Verified
              </span>
            )}
          </div>

          <div>
            <h1 className="font-serif text-4xl font-medium text-ink">{practitioner.name}</h1>
            {practitioner.headline && (
              <p className="mt-1 text-sm font-medium text-olive">{practitioner.headline}</p>
            )}
          </div>

          {practitioner.bio && (
            <p className="max-w-2xl whitespace-pre-line text-sm leading-relaxed text-stone-700 sm:text-base">
              {practitioner.bio}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-stone-600">
            {practitioner.languages.length > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <Globe className="h-3.5 w-3.5 text-olive" aria-hidden="true" />
                {practitioner.languages.join(", ")}
              </span>
            )}
            {practitioner.years_experience != null && (
              <span>{practitioner.years_experience} years experience</span>
            )}
          </div>

          {practitioner.modalities.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {practitioner.modalities.map((m) => (
                <span
                  key={m}
                  className="rounded-full border border-linen bg-ivory px-3 py-1 text-xs font-medium text-forest"
                >
                  {m}
                </span>
              ))}
            </div>
          )}
        </div>
      </header>

      {/* Upcoming Sessions */}
      <section className="space-y-5">
        <h2 className="font-serif text-3xl font-medium text-ink">Upcoming sessions</h2>

        {practitioner.upcoming_sessions.length === 0 ? (
          <EmptyState
            message="No upcoming live sessions are scheduled right now."
            action={
              <Link to="/explore">
                <Button variant="outline">Explore all sessions</Button>
              </Link>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {practitioner.upcoming_sessions.map((s) => (
              <Link
                key={s.id}
                to={`/sessions/${s.id}`}
                className="group flex flex-col overflow-hidden rounded-[20px] border border-linen bg-white shadow-soft transition-smooth hover:-translate-y-0.5 hover:border-olive hover:shadow-lift"
              >
                <SessionCover session={s} className="h-40 w-full" />
                <div className="flex flex-1 flex-col p-5">
                  <h3 className="font-serif text-2xl font-medium leading-snug text-ink group-hover:text-forest">
                    {s.title}
                  </h3>
                  <div className="mt-1.5 flex items-center gap-2 text-xs text-stone-500">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      {formatDuration(s.starts_at, s.ends_at)}
                    </span>
                    <span>·</span>
                    <span className="capitalize">
                      {(s.session_format || "remote").replace("_", " ")}
                    </span>
                  </div>
                  <div className="mt-auto flex items-center justify-between border-t border-ivory pt-4">
                    <div>
                      <div className="font-serif text-xl font-semibold text-forest">
                        {formatPrice(s.price_paise)}
                      </div>
                      <div className="text-xs text-stone-500">
                        <Calendar className="mr-1 inline h-3.5 w-3.5 text-olive" aria-hidden="true" />
                        {formatLocalDateTime(s.starts_at)}
                      </div>
                    </div>
                    <span className="inline-flex min-h-[36px] items-center rounded-full bg-forest px-4 text-xs font-semibold text-cream">
                      {s.seats_available > 0 ? "Book" : "Waitlist"}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
