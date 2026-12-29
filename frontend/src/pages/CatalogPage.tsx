import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Calendar, Search, Users } from "lucide-react";
import { apiFetch } from "../api/client";
import { formatLocalDateTime, formatPrice, type Paginated, type SessionItem } from "../api/types";

export function CatalogPage() {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  // TanStack Query passes AbortSignal automatically to prevent stale search races (P21)
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["sessions", search, page],
    queryFn: ({ signal }) => {
      const qs = new URLSearchParams({ page: String(page) });
      if (search.trim()) qs.set("q", search.trim());
      return apiFetch<Paginated<SessionItem>>(`/api/sessions?${qs.toString()}`, { signal });
    },
  });

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-sand-200 bg-gradient-to-br from-sage-50 to-sand-100 p-6 sm:p-10">
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-sage-800">
          Mindful sessions, thoughtfully held.
        </h1>
        <p className="mt-2 max-w-xl text-sm sm:text-base text-stone-600">
          Discover guided breathwork, sound baths, journaling circles, and meditation sessions.
          Every seat is atomically reserved, and meeting links stay private to confirmed guests.
        </p>

        <div className="mt-6 flex max-w-md items-center rounded-xl border border-sand-200 bg-white px-3 py-2 shadow-sm focus-within:border-sage-600">
          <Search className="mr-2 h-4 w-4 text-stone-400" />
          <input
            aria-label="Search sessions"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search sessions…"
            className="w-full bg-transparent text-sm outline-none placeholder:text-stone-400"
          />
        </div>
      </section>

      {isLoading && (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-56 animate-pulse rounded-2xl border border-sand-200 bg-white/70" />
          ))}
        </div>
      )}

      {isError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 flex items-center justify-between">
          <span>Could not load sessions right now.</span>
          <button
            onClick={() => refetch()}
            className="rounded-md bg-rose-700 px-3 py-1 text-xs font-medium text-white hover:bg-rose-800"
          >
            Retry
          </button>
        </div>
      )}

      {!isLoading && !isError && data?.results.length === 0 && (
        <div className="rounded-2xl border border-sand-200 bg-white p-10 text-center text-sm text-stone-500">
          No published sessions match your search yet.
        </div>
      )}

      {data && data.results.length > 0 && (
        <>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {data.results.map((s) => (
              <Link
                key={s.id}
                to={`/sessions/${s.id}`}
                className="group flex flex-col justify-between rounded-2xl border border-sand-200 bg-white p-5 shadow-sm transition hover:border-sage-600/50 hover:shadow-md"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-base font-semibold text-stone-900 group-hover:text-sage-800">
                      {s.title}
                    </h2>
                    <span className="shrink-0 rounded-full bg-sage-50 px-2.5 py-0.5 text-xs font-semibold text-sage-800">
                      {formatPrice(s.price_paise)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-stone-500">
                    with {s.creator_name || "Ahoum Guide"}
                  </p>
                  <p className="mt-3 line-clamp-2 text-sm text-stone-600">{s.description}</p>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-sand-100 pt-3 text-xs text-stone-500">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5" />
                    {formatLocalDateTime(s.starts_at)}
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium text-stone-700">
                    <Users className="h-3.5 w-3.5" />
                    {s.seats_available} left
                  </span>
                </div>
              </Link>
            ))}
          </div>

          {(data.previous || data.next) && (
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                disabled={!data.previous}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-stone-200 bg-white px-3.5 py-1.5 text-xs font-medium disabled:opacity-40"
              >
                Previous
              </button>
              <span className="text-xs text-stone-500">Page {page}</span>
              <button
                disabled={!data.next}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-lg border border-stone-200 bg-white px-3.5 py-1.5 text-xs font-medium disabled:opacity-40"
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
