import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { BookOpen, Calendar, Clock, Compass, Music, Search, Sun, Wind } from "lucide-react";
import { apiFetch } from "../api/client";
import { formatLocalDateTime, formatPrice, type Paginated, type SessionItem } from "../api/types";
import { CATEGORY_OPTIONS, type CategoryFilter } from "../lib/media";
import { cn, formatDuration, getInitials } from "../lib/utils";
import { CategoryChip, CategoryChipStrip } from "../components/CategoryChip";
import { SessionCover } from "../components/SessionCover";
import { Skeleton } from "../components/ui/skeleton";
import { Button } from "../components/ui/button";

type SortKey = "soonest" | "price_asc" | "seats_desc";

export function ExplorePage() {
  const [params, setParams] = useSearchParams();
  const qParam = params.get("q") || "";
  const catParam = (params.get("category") as CategoryFilter) || "All";
  const formatParam = params.get("format") || "";
  const freeParam = params.get("free") === "1";
  const pageParam = Number(params.get("page") || "1") || 1;

  const [rawSearch, setRawSearch] = useState(qParam);
  const [debouncedSearch, setDebouncedSearch] = useState(qParam);
  const [category, setCategory] = useState<CategoryFilter>(
    CATEGORY_OPTIONS.includes(catParam) ? catParam : "All"
  );
  const [sessionFormat, setSessionFormat] = useState(formatParam);
  const [freeOnly, setFreeOnly] = useState(freeParam);
  const [sortBy, setSortBy] = useState<SortKey>("soonest");
  const [page, setPage] = useState(pageParam);

  // Sync component state when user navigates with browser Back/Forward
  useEffect(() => {
    setRawSearch(qParam);
    setDebouncedSearch(qParam);
    setCategory(CATEGORY_OPTIONS.includes(catParam) ? catParam : "All");
    setSessionFormat(formatParam);
    setFreeOnly(freeParam);
    setPage(pageParam);
  }, [qParam, catParam, formatParam, freeParam, pageParam]);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(rawSearch.trim());
    }, 250);
    return () => clearTimeout(t);
  }, [rawSearch]);

  useEffect(() => {
    const next = new URLSearchParams();
    if (debouncedSearch) next.set("q", debouncedSearch);
    if (category !== "All") next.set("category", category);
    if (sessionFormat) next.set("format", sessionFormat);
    if (freeOnly) next.set("free", "1");
    if (page > 1) next.set("page", String(page));
    setParams(next, { replace: true });
  }, [debouncedSearch, category, sessionFormat, freeOnly, page, setParams]);

  const categorySlug =
    category === "All" ? "" : category.toLowerCase().replace(/\s+/g, "-");

  // Every active server filter is included in the React Query key
  const { data, isLoading, isFetching, isError, refetch } = useQuery({
    queryKey: ["sessions", "explore", debouncedSearch, categorySlug, sessionFormat, freeOnly, page],
    queryFn: ({ signal }) => {
      const qs = new URLSearchParams({ page: String(page) });
      if (debouncedSearch) qs.set("q", debouncedSearch);
      if (categorySlug) qs.set("category", categorySlug);
      if (sessionFormat) qs.set("format", sessionFormat);
      if (freeOnly) qs.set("free", "1");
      return apiFetch<Paginated<SessionItem>>(`/api/sessions?${qs.toString()}`, { signal });
    },
    placeholderData: keepPreviousData,
  });

  const sortedSessions = useMemo(() => {
    const list = [...(data?.results || [])];
    if (sortBy === "price_asc") list.sort((a, b) => a.price_paise - b.price_paise);
    if (sortBy === "seats_desc") list.sort((a, b) => b.seats_available - a.seats_available);
    return list;
  }, [data, sortBy]);

  const resetAll = () => {
    setRawSearch("");
    setDebouncedSearch("");
    setCategory("All");
    setSessionFormat("");
    setFreeOnly(false);
    setPage(1);
  };

  return (
    <div className="space-y-8">
      <div className="border-b border-linen pb-6">
        <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-olive">
          Session Directory
        </span>
        <h1 className="mt-1 font-serif text-4xl font-medium text-ink">
          Find a practice that feels right.
        </h1>
        <p className="mt-1.5 text-sm text-stone-600">
          Search, filter, and sort upcoming live sessions across breathwork, meditation, sound
          healing, and journaling.
        </p>

        {/* Functional Filter Bar */}
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="flex items-center rounded-full border border-linen bg-white px-4 py-2 shadow-sm focus-within:border-forest sm:col-span-5">
            <Search className="mr-2.5 h-4 w-4 shrink-0 text-stone-400" />
            <input
              type="search"
              aria-label="Search sessions"
              value={rawSearch}
              onChange={(e) => {
                setRawSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search breathwork, sound bath, host…"
              className="w-full bg-transparent text-sm text-ink outline-none placeholder:text-stone-400"
            />
          </div>

          <select
            aria-label="Filter by format"
            value={sessionFormat}
            onChange={(e) => {
              setSessionFormat(e.target.value);
              setPage(1);
            }}
            className="rounded-full border border-linen bg-white px-3.5 py-2 text-xs font-medium text-ink outline-none focus:border-forest sm:col-span-3"
          >
            <option value="">All Formats</option>
            <option value="remote">Online</option>
            <option value="in_person">In Person</option>
            <option value="hybrid">Hybrid</option>
          </select>

          <select
            aria-label="Sort loaded results"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            className="rounded-full border border-linen bg-white px-3.5 py-2 text-xs font-medium text-ink outline-none focus:border-forest sm:col-span-2"
          >
            <option value="soonest">{debouncedSearch ? "Best match" : "Soonest"}</option>
            <option value="price_asc">Price: Low–High</option>
            <option value="seats_desc">Most Seats</option>
          </select>

          <button
            type="button"
            onClick={() => {
              setFreeOnly((v) => !v);
              setPage(1);
            }}
            className={cn(
              "rounded-full border px-4 py-2 text-xs font-medium transition-smooth sm:col-span-2",
              freeOnly
                ? "border-forest bg-forest text-cream"
                : "border-linen bg-white text-stone-600 hover:border-sage-400"
            )}
          >
            Free only
          </button>
        </div>

        {/* Category Filter Chips + Count */}
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CategoryChipStrip className="min-w-0 flex-1">
            {CATEGORY_OPTIONS.map((c) => {
              const Icon =
                c === "Breathwork"
                  ? Wind
                  : c === "Meditation"
                    ? Sun
                    : c === "Sound Healing"
                      ? Music
                      : c === "Journaling"
                        ? BookOpen
                        : Compass;
              return (
                <CategoryChip
                  key={c}
                  label={c}
                  icon={<Icon className="h-4 w-4" aria-hidden="true" />}
                  selected={category === c}
                  onClick={() => {
                    setCategory(c);
                    setPage(1);
                  }}
                />
              );
            })}
          </CategoryChipStrip>
          <div className="flex items-center gap-3 text-xs text-stone-500">
            <span>
              {isFetching
                ? "Updating…"
                : `${data?.count ?? 0} result${(data?.count ?? 0) !== 1 ? "s" : ""}`}
            </span>
            {(debouncedSearch || category !== "All" || sessionFormat || freeOnly) && (
              <button
                type="button"
                onClick={resetAll}
                className="font-medium text-terracotta-600 hover:underline"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="overflow-hidden rounded-2xl border border-linen bg-white">
              <Skeleton className="h-44 w-full rounded-none" />
              <div className="space-y-3 p-5">
                <Skeleton className="h-5 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
              </div>
            </div>
          ))}
        </div>
      ) : isError ? (
        <div className="flex items-center justify-between rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800">
          <span>Could not load sessions.</span>
          <Button variant="danger" size="sm" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      ) : sortedSessions.length === 0 ? (
        <div className="rounded-2xl border border-linen bg-white p-12 text-center shadow-soft">
          <h2 className="font-serif text-2xl text-ink">No matching sessions</h2>
          <p className="mt-1 text-sm text-stone-500">
            Adjust your filters or search query to see available live sessions.
          </p>
          <Button variant="outline" size="sm" className="mt-4" onClick={resetAll}>
            Clear all filters
          </Button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {sortedSessions.map((s) => (
              <Link
                key={s.id}
                to={`/sessions/${s.id}`}
                className="group flex flex-col overflow-hidden rounded-2xl border border-linen bg-white shadow-soft transition-smooth hover:-translate-y-0.5 hover:border-sage-400 hover:shadow-lift"
              >
                <SessionCover session={s} className="h-44 w-full" />
                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-center gap-2 text-xs text-stone-500">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-ivory text-[10px] font-semibold text-forest">
                      {getInitials(s.creator_name)}
                    </span>
                    <span className="truncate font-medium text-ink">
                      {s.creator_name || "Ahoum Guide"}
                    </span>
                  </div>
                  <h2 className="mt-2.5 font-serif text-2xl font-medium leading-snug text-ink group-hover:text-forest">
                    {s.title}
                  </h2>
                  <div className="mt-1.5 flex items-center gap-2 text-xs text-stone-500">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {formatDuration(s.starts_at, s.ends_at)}
                    </span>
                    <span>·</span>
                    <span className="capitalize">
                      {(s.session_format || "remote").replace("_", " ")}
                    </span>
                  </div>
                  <div className="mt-5 flex items-center justify-between border-t border-ivory pt-3.5">
                    <div>
                      <div className="font-serif text-xl font-semibold text-ink">
                        {formatPrice(s.price_paise)}
                      </div>
                      <div className="text-[11px] text-stone-500">
                        <Calendar className="mr-1 inline h-3 w-3 text-olive" />
                        {formatLocalDateTime(s.starts_at)}
                      </div>
                    </div>
                    <span
                      className={cn(
                        "inline-flex h-9 shrink-0 items-center rounded-full px-4 text-xs font-semibold",
                        s.seats_available > 0 ? "bg-forest text-cream" : "bg-linen text-stone-600"
                      )}
                    >
                      {s.seats_available > 0 ? "Book Now" : "Waitlist"}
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
