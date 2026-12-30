import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, BadgeCheck, Search, Users } from "lucide-react";
import { apiFetch } from "../api/client";
import type { PractitionerItem } from "../api/types";
import { EmptyState } from "../components/EmptyState";
import { ErrorState } from "../components/ErrorState";
import { Button } from "../components/ui/button";
import { Skeleton } from "../components/ui/skeleton";
import { getInitials } from "../lib/utils";

export function PractitionersPage() {
  const [search, setSearch] = useState("");
  const [modality, setModality] = useState("");

  const { data: practitioners, isLoading, isError, refetch } = useQuery({
    queryKey: ["practitioners"],
    queryFn: ({ signal }) => apiFetch<PractitionerItem[]>("/api/practitioners", { signal }),
  });

  const allModalities = useMemo(() => {
    const set = new Set<string>();
    (practitioners || []).forEach((p) => p.modalities.forEach((m) => set.add(m)));
    return Array.from(set).sort();
  }, [practitioners]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (practitioners || []).filter((p) => {
      if (modality && !p.modalities.some((m) => m.toLowerCase() === modality.toLowerCase())) {
        return false;
      }
      if (!q) return true;
      return [p.name, p.headline, p.bio, ...p.modalities, ...p.languages]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [practitioners, search, modality]);

  return (
    <div className="space-y-8 pb-20 md:pb-8">
      <header className="space-y-2 border-b border-linen pb-6">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-ivory px-3 py-1 text-xs font-semibold text-forest">
          <Users className="h-3.5 w-3.5" aria-hidden="true" />
          Human-led guidance
        </span>
        <h1 className="font-serif text-4xl font-medium text-ink sm:text-5xl">
          Human Practitioners
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-stone-600 sm:text-base">
          Connect with real facilitators hosting live sessions. Every profile here belongs to a
          person—distinct from self-guided practices and future AI tools.
        </p>
      </header>

      {/* Search & modality filter */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search practitioners"
            placeholder="Search by name, modality, or language…"
            className="min-h-[44px] w-full rounded-full border border-linen bg-white pl-10 pr-4 text-sm text-ink outline-none placeholder:text-stone-400 focus:border-forest"
          />
        </div>

        {allModalities.length > 0 && (
          <select
            value={modality}
            onChange={(e) => setModality(e.target.value)}
            aria-label="Filter by modality"
            className="min-h-[44px] rounded-full border border-linen bg-white px-4 text-sm text-ink outline-none focus:border-forest"
          >
            <option value="">All modalities</option>
            {allModalities.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        )}
      </div>

      {isLoading && (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="space-y-4 rounded-[20px] border border-linen bg-white p-6">
              <div className="flex items-center gap-3">
                <Skeleton className="h-14 w-14 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-5 w-2/3" />
                  <Skeleton className="h-3.5 w-1/2" />
                </div>
              </div>
              <Skeleton className="h-12 w-full" />
            </div>
          ))}
        </div>
      )}

      {isError && (
        <ErrorState
          message="We couldn't load practitioners right now."
          onRetry={() => refetch()}
        />
      )}

      {!isLoading && !isError && visible.length === 0 && (
        <EmptyState
          message="No practitioners match your search right now."
          action={
            <Button
              variant="outline"
              onClick={() => {
                setSearch("");
                setModality("");
              }}
            >
              Reset filters
            </Button>
          }
        />
      )}

      {!isLoading && !isError && visible.length > 0 && (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {visible.map((p) => (
            <Link
              key={p.id}
              to={`/practitioners/${p.id}`}
              className="group flex flex-col justify-between rounded-[20px] border border-linen bg-white p-6 shadow-soft transition-smooth hover:-translate-y-0.5 hover:border-olive hover:shadow-lift"
            >
              <div className="space-y-4">
                <div className="flex items-center gap-3.5">
                  {p.avatar_url ? (
                    <img
                      src={p.avatar_url}
                      alt={p.name}
                      className="h-14 w-14 shrink-0 rounded-full object-cover"
                    />
                  ) : (
                    <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-forest text-base font-semibold text-cream">
                      {getInitials(p.name)}
                    </span>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h2 className="truncate font-serif text-2xl font-medium text-ink group-hover:text-forest">
                        {p.name}
                      </h2>
                      {p.is_verified && (
                        <BadgeCheck
                          className="h-4 w-4 shrink-0 text-forest"
                          aria-label="Verified practitioner"
                        />
                      )}
                    </div>
                    {p.headline && (
                      <p className="truncate text-xs text-stone-600">{p.headline}</p>
                    )}
                  </div>
                </div>

                {p.bio && (
                  <p className="line-clamp-3 text-sm leading-relaxed text-stone-600">{p.bio}</p>
                )}

                {p.modalities.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {p.modalities.slice(0, 3).map((m) => (
                      <span
                        key={m}
                        className="rounded-full border border-linen bg-ivory px-2.5 py-0.5 text-xs font-medium text-forest"
                      >
                        {m}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-ivory pt-4 text-xs">
                <span className="font-medium text-stone-600">
                  {p.upcoming_sessions_count === 0
                    ? "No upcoming sessions"
                    : `${p.upcoming_sessions_count} upcoming session${
                        p.upcoming_sessions_count === 1 ? "" : "s"
                      }`}
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-forest">
                  View practitioner <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
