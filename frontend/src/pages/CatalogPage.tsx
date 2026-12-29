import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Calendar, Clock, Search, SlidersHorizontal, Users } from "lucide-react";
import { apiFetch } from "../api/client";
import { formatLocalDateTime, formatPrice, type Paginated, type SessionItem } from "../api/types";
import { CATEGORY_OPTIONS, inferSessionCategory, type CategoryFilter } from "../lib/media";
import { cn, formatDuration, getInitials } from "../lib/utils";
import { SessionCover } from "../components/SessionCover";
import { Skeleton } from "../components/ui/skeleton";
import { Button } from "../components/ui/button";

type SortKey = "soonest" | "price_asc" | "seats_desc";

export function CatalogPage() {
  const [params, setParams] = useSearchParams();
  const initialQ = params.get("q") || "";
  const initialCat = (params.get("category") as CategoryFilter) || "All";
  const initialPage = Number(params.get("page") || "1") || 1;

  const [rawSearch, setRawSearch] = useState(initialQ);
  const [debouncedSearch, setDebouncedSearch] = useState(initialQ);
  const [category, setCategory] = useState<CategoryFilter>(
    CATEGORY_OPTIONS.includes(initialCat) ? initialCat : "All"
  );
  const [sortBy, setSortBy] = useState<SortKey>("soonest");
  const [page, setPage] = useState(initialPage);

  // Debounce search input (250ms) and sync filters to URL
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(rawSearch.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [rawSearch]);

  useEffect(() => {
    const next = new URLSearchParams();
    if (debouncedSearch) next.set("q", debouncedSearch);
    if (category !== "All") next.set("category", category);
    if (page > 1) next.set("page", String(page));
    setParams(next, { replace: true });
  }, [debouncedSearch, category, page, setParams]);

  const { data, isLoading, isFetching, isError, refetch } = useQuery({
    queryKey: ["sessions", debouncedSearch, page],
    queryFn: ({ signal }) => {
      const qs = new URLSearchParams({ page: String(page) });
      if (debouncedSearch) qs.set("q", debouncedSearch);
      return apiFetch<Paginated<SessionItem>>(`/api/sessions?${qs.toString()}`, { signal });
    },
    placeholderData: keepPreviousData,
  });

  const visibleSessions = useMemo(() => {
    const base = data?.results || [];
    const filtered =
      category === "All"
        ? base
        : base.filter((s) => inferSessionCategory(s) === category);

    const sorted = [...filtered];
    if (sortBy === "price_asc") {
      sorted.sort((a, b) => a.price_paise - b.price_paise);
    } else if (sortBy === "seats_desc") {
      sorted.sort((a, b) => b.seats_available - a.seats_available);
    }
    return sorted;
  }, [data, category, sortBy]);

  return (
    <div className="space-y-10">
      {/* Editorial Hero */}
      <section className="relative overflow-hidden rounded-[1.75rem] border border-sand-200 bg-gradient-to-br from-sage-50 via-ivory to-sand-100 p-7 shadow-soft sm:p-12">
        <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-sage-200/35 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-16 left-1/3 h-56 w-56 rounded-full bg-terracotta-50 blur-3xl" />

        <div className="relative max-w-2xl">
          <span className="inline-flex items-center rounded-full border border-sage-200 bg-white/80 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-sage-700">
            Mindful Live Gatherings
          </span>
          <h1 className="mt-4 font-serif text-3xl leading-[1.12] text-charcoal sm:text-5xl">
            Quiet spaces for breath, stillness, and reflection.
          </h1>
          <p className="mt-4 max-w-xl text-sm leading-relaxed text-stone-600 sm:text-base">
            Join small-group guided sessions led by trusted practitioners. Seats are atomically
            reserved, cancellations are transparent, and meeting links stay private to confirmed
            guests.
          </p>

          <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="flex flex-1 max-w-md items-center rounded-full border border-sand-300 bg-white px-4 py-2.5 shadow-sm transition-smooth focus-within:border-sage-600 focus-within:ring-2 focus-within:ring-sage-100">
              <Search className="mr-2.5 h-4 w-4 shrink-0 text-stone-400" />
              <input
                id="catalog-search"
                name="q"
                aria-label="Search sessions"
                value={rawSearch}
                onChange={(e) => setRawSearch(e.target.value)}
                placeholder="Search breathwork, sound bath, meditation…"
                className="w-full bg-transparent text-sm outline-none placeholder:text-stone-400"
              />
            </div>
            <div className="flex items-center gap-2 text-xs text-stone-500">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <select
                id="catalog-sort"
                name="sort"
                aria-label="Sort sessions"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                className="rounded-full border border-sand-300 bg-white px-3.5 py-2 text-xs font-medium text-charcoal outline-none focus:border-sage-600"
              >
                <option value="soonest">
                  {debouncedSearch ? "Sort: Best match" : "Sort: Soonest"}
                </option>
                <option value="price_asc">Price: Low to High</option>
                <option value="seats_desc">Availability: Most Seats</option>
              </select>
            </div>
          </div>
        </div>
      </section>

      {/* Category Chips */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {CATEGORY_OPTIONS.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={cn(
                "rounded-full px-4 py-1.5 text-xs font-medium transition-smooth",
                category === cat
                  ? "bg-sage-600 text-white shadow-sm"
                  : "border border-sand-200 bg-white text-stone-600 hover:border-sage-400 hover:text-charcoal"
              )}
            >
              {cat}
            </button>
          ))}
        </div>
        {data && (
          <span className="text-xs text-stone-500">
            {isFetching ? "Updating…" : `${visibleSessions.length} session${visibleSessions.length !== 1 ? "s" : ""}`}
          </span>
        )}
      </div>

      {/* Loading Skeletons */}
      {isLoading && (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="overflow-hidden rounded-2xl border border-sand-200 bg-white">
              <Skeleton className="h-44 w-full rounded-none" />
              <div className="space-y-3 p-5">
                <Skeleton className="h-5 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-10 w-full" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Error State */}
      {isError && (
        <div className="flex items-center justify-between rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800">
          <span>Could not load sessions right now. Please try again.</span>
          <Button variant="danger" size="sm" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      )}

      {/* Empty State */}
      {!isLoading && !isError && visibleSessions.length === 0 && (
        <div className="rounded-2xl border border-sand-200 bg-white p-12 text-center shadow-soft">
          <h2 className="font-serif text-xl text-charcoal">No sessions match this filter</h2>
          <p className="mt-1.5 text-sm text-stone-500">
            Try clearing your search or choosing another category.
          </p>
          <Button
            variant="outline"
            size="sm"
            className="mt-4"
            onClick={() => {
              setRawSearch("");
              setDebouncedSearch("");
              setCategory("All");
              setPage(1);
            }}
          >
            Reset filters
          </Button>
        </div>
      )}

      {/* Session Cards */}
      {visibleSessions.length > 0 && (
        <>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {visibleSessions.map((s) => (
              <Link
                key={s.id}
                to={`/sessions/${s.id}`}
                className="group flex flex-col overflow-hidden rounded-2xl border border-sand-200/90 bg-white shadow-soft transition-smooth hover:-translate-y-0.5 hover:border-sage-300 hover:shadow-lift"
              >
                <SessionCover session={s} className="h-44 w-full" />

                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-serif text-xl leading-snug text-charcoal group-hover:text-sage-700">
                      {s.title}
                    </h2>
                    <span className="shrink-0 rounded-full bg-sage-50 px-2.5 py-0.5 text-xs font-semibold text-sage-700">
                      {formatPrice(s.price_paise)}
                    </span>
                  </div>

                  <div className="mt-2.5 flex items-center gap-2 text-xs text-stone-500">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-sand-100 text-[10px] font-semibold text-sage-800">
                      {getInitials(s.creator_name)}
                    </span>
                    <span>{s.creator_name || "Ahoum Guide"}</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {formatDuration(s.starts_at, s.ends_at)}
                    </span>
                  </div>

                  <p className="mt-3 line-clamp-2 flex-1 text-sm leading-relaxed text-stone-600">
                    {s.description}
                  </p>

                  <div className="mt-5 flex items-center justify-between border-t border-sand-100 pt-3.5 text-xs text-stone-500">
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-sage-600" />
                      {formatLocalDateTime(s.starts_at)}
                    </span>
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 font-medium",
                        s.seats_available <= 3 ? "text-terracotta-600" : "text-stone-700"
                      )}
                    >
                      <Users className="h-3.5 w-3.5" />
                      {s.seats_available > 0 ? `${s.seats_available} left` : "Full"}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>

          {(data?.previous || data?.next) && (
            <div className="flex items-center justify-center gap-3 pt-2">
              <Button
                variant="outline"
                size="sm"
                disabled={!data.previous}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <span className="text-xs text-stone-500">Page {page}</span>
              <Button
                variant="outline"
                size="sm"
                disabled={!data.next}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
