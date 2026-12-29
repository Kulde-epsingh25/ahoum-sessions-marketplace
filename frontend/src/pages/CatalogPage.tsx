import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  Feather,
  HeartHandshake,
  MessageCircle,
  Music,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  Wind,
  Zap,
} from "lucide-react";
import { apiFetch } from "../api/client";
import { formatLocalDateTime, formatPrice, type Paginated, type SessionItem } from "../api/types";
import { BRAND_IMAGES } from "../lib/images";
import { CATEGORY_OPTIONS, inferSessionCategory, type CategoryFilter } from "../lib/media";
import { cn, formatDuration, getInitials } from "../lib/utils";
import {
  FaqSection,
  InteractiveDomainsSection,
  JourneyTimelineSection,
} from "../components/LandingSections";
import { SessionCover } from "../components/SessionCover";
import { Skeleton } from "../components/ui/skeleton";
import { Button } from "../components/ui/button";

type SortKey = "soonest" | "price_asc" | "seats_desc";

const CATEGORY_CARDS: { label: CategoryFilter; display: string; icon: typeof Wind }[] = [
  { label: "Meditation", display: "Meditation", icon: Sun },
  { label: "Breathwork", display: "Breathwork", icon: Wind },
  { label: "Sound Healing", display: "Sound Healing", icon: Music },
  { label: "Journaling", display: "Journaling", icon: BookOpen },
  { label: "All", display: "All Sessions", icon: Compass },
];

const INTENTIONS = [
  { label: "Feel calmer", query: "breathwork", desc: "Slow the nervous system with guided breath." },
  { label: "Deep rest", query: "sound", desc: "Unwind with restorative sound immersion." },
  { label: "Clearer mind", query: "meditation", desc: "Build a steady daily stillness habit." },
  { label: "Reflect inward", query: "journaling", desc: "Put thoughts on paper with gentle prompts." },
];

export function CatalogPage() {
  const [params, setParams] = useSearchParams();
  const initialQ = params.get("q") || "";
  const initialCat = (params.get("category") as CategoryFilter) || "All";
  const initialFormat = params.get("format") || "";
  const initialPage = Number(params.get("page") || "1") || 1;

  const [rawSearch, setRawSearch] = useState(initialQ);
  const [debouncedSearch, setDebouncedSearch] = useState(initialQ);
  const [category, setCategory] = useState<CategoryFilter>(
    CATEGORY_OPTIONS.includes(initialCat) ? initialCat : "All"
  );
  const [sessionFormat, setSessionFormat] = useState<string>(initialFormat);
  const [sortBy, setSortBy] = useState<SortKey>("soonest");
  const [page, setPage] = useState(initialPage);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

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
    if (sessionFormat) next.set("format", sessionFormat);
    if (page > 1) next.set("page", String(page));
    setParams(next, { replace: true });
  }, [debouncedSearch, category, sessionFormat, page, setParams]);

  const { data, isLoading, isFetching, isError, refetch } = useQuery({
    queryKey: ["sessions", debouncedSearch, sessionFormat, page],
    queryFn: ({ signal }) => {
      const qs = new URLSearchParams({ page: String(page) });
      if (debouncedSearch) qs.set("q", debouncedSearch);
      if (sessionFormat) qs.set("format", sessionFormat);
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

  const resetAllFilters = () => {
    setRawSearch("");
    setDebouncedSearch("");
    setCategory("All");
    setSessionFormat("");
    setPage(1);
  };

  return (
    <div className="space-y-12">
      {/* Editorial Hero + Floating Discovery Bar */}
      <div className="relative">
        <section className="relative overflow-hidden rounded-[1.75rem] border border-linen bg-gradient-to-br from-ivory via-cream to-linen shadow-soft">
          {!heroImgFailed && (
            <img
              src={BRAND_IMAGES.heroDesktop}
              alt="Peaceful sunrise meditation overlooking misty mountains"
              onError={() => setHeroImgFailed(true)}
              className="pointer-events-none absolute inset-0 h-full w-full object-cover object-right opacity-85"
            />
          )}
          <div
            className={cn(
              "pointer-events-none absolute inset-0",
              heroImgFailed
                ? "bg-gradient-to-br from-ivory via-cream to-sage-100/70"
                : "bg-gradient-to-r from-cream/95 via-cream/80 to-cream/15"
            )}
          />

          <div className="relative px-6 py-12 sm:px-12 sm:py-16 lg:py-20">
            <div className="max-w-xl">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-olive">
                <Feather className="h-3.5 w-3.5" />
                Make room for stillness
              </span>
              <h1 className="mt-4 font-serif text-4xl font-medium leading-[1.05] text-ink sm:text-6xl">
                Discover. Practice. <em className="font-normal italic text-forest">Transform.</em>
              </h1>
              <p className="mt-4 max-w-md text-sm leading-relaxed text-stone-600 sm:text-[15px]">
                Explore live breathwork, meditation, sound healing, and mindful journaling sessions
                guided by thoughtful practitioners.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <a
                  href="#sessions"
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-forest px-6 text-xs font-semibold text-cream shadow-sm transition-smooth hover:bg-sage-700"
                >
                  Explore Sessions <ArrowRight className="h-3.5 w-3.5" />
                </a>
                <a
                  href="#how-it-works"
                  className="inline-flex h-11 items-center rounded-full border border-stone-300 bg-white/80 px-5 text-xs font-medium text-ink backdrop-blur-sm transition-smooth hover:bg-white"
                >
                  Discover Our Approach
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* Floating Multi-Field Discovery Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setDebouncedSearch(rawSearch.trim());
            setPage(1);
            document.getElementById("sessions")?.scrollIntoView({ behavior: "smooth" });
          }}
          className="relative z-10 mx-auto -mt-7 max-w-5xl px-3 sm:px-6"
        >
          <div className="grid grid-cols-1 gap-2.5 rounded-2xl border border-linen bg-white p-2.5 shadow-lift sm:grid-cols-12 sm:items-center sm:rounded-full sm:p-2">
            <div className="flex items-center px-3 sm:col-span-5">
              <Search className="mr-2.5 h-4 w-4 shrink-0 text-stone-400" />
              <input
                id="catalog-search"
                name="q"
                aria-label="Search sessions"
                value={rawSearch}
                onChange={(e) => setRawSearch(e.target.value)}
                placeholder="What would you like to explore?"
                className="w-full bg-transparent text-sm text-ink outline-none placeholder:text-stone-400"
              />
            </div>

            <select
              id="catalog-category-select"
              aria-label="Filter by category"
              value={category}
              onChange={(e) => setCategory(e.target.value as CategoryFilter)}
              className="rounded-full border border-linen bg-ivory/70 px-3.5 py-2 text-xs font-medium text-ink outline-none focus:border-forest sm:col-span-3"
            >
              {CATEGORY_OPTIONS.map((c) => (
                <option key={c} value={c}>
                  {c === "All" ? "All Categories" : c}
                </option>
              ))}
            </select>

            <select
              id="catalog-format-select"
              aria-label="Filter by format"
              value={sessionFormat}
              onChange={(e) => {
                setSessionFormat(e.target.value);
                setPage(1);
              }}
              className="rounded-full border border-linen bg-ivory/70 px-3.5 py-2 text-xs font-medium text-ink outline-none focus:border-forest sm:col-span-2"
            >
              <option value="">All Formats</option>
              <option value="remote">Online</option>
              <option value="in_person">In Person</option>
              <option value="hybrid">Hybrid</option>
            </select>

            <Button type="submit" className="h-10 w-full rounded-full sm:col-span-2">
              Search
            </Button>
          </div>
        </form>
      </div>

      {/* Category Discovery Circles */}
      <section id="categories" className="scroll-mt-20">
        <div className="flex flex-wrap items-center justify-center gap-5 sm:gap-9">
          {CATEGORY_CARDS.map(({ label, display, icon: Icon }) => {
            const active = category === label;
            return (
              <button
                key={label}
                type="button"
                onClick={() => setCategory(label)}
                className="group flex flex-col items-center gap-2.5 focus:outline-none"
              >
                <span
                  className={cn(
                    "flex h-16 w-16 items-center justify-center rounded-full border transition-smooth",
                    active
                      ? "border-forest bg-forest text-cream shadow-soft"
                      : "border-linen bg-ivory text-forest group-hover:border-sage-400 group-hover:bg-white"
                  )}
                >
                  <Icon className="h-6 w-6 stroke-[1.5]" />
                </span>
                <span
                  className={cn(
                    "text-xs font-medium transition-smooth",
                    active ? "text-forest" : "text-stone-600 group-hover:text-ink"
                  )}
                >
                  {display}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Featured Sessions Grid */}
      <section id="sessions" className="scroll-mt-20 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-linen pb-4">
          <div>
            <h2 className="font-serif text-3xl font-medium text-ink sm:text-4xl">
              Featured Sessions
            </h2>
            <p className="mt-1 text-xs text-stone-500">
              {isFetching
                ? "Updating…"
                : `${visibleSessions.length} live session${visibleSessions.length !== 1 ? "s" : ""} available`}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              id="catalog-sort"
              name="sort"
              aria-label="Sort sessions"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="rounded-full border border-linen bg-white px-3.5 py-2 text-xs font-medium text-ink outline-none focus:border-forest"
            >
              <option value="soonest">
                {debouncedSearch ? "Sort: Best match" : "Sort: Soonest"}
              </option>
              <option value="price_asc">Price: Low to High</option>
              <option value="seats_desc">Most Seats Available</option>
            </select>
            {(debouncedSearch || category !== "All" || sessionFormat) && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="text-xs font-medium text-terracotta-600 hover:underline"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {isLoading && (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="overflow-hidden rounded-2xl border border-linen bg-white">
                <Skeleton className="h-44 w-full rounded-none" />
                <div className="space-y-3 p-5">
                  <Skeleton className="h-5 w-3/4" />
                  <Skeleton className="h-4 w-1/2" />
                  <Skeleton className="h-9 w-full" />
                </div>
              </div>
            ))}
          </div>
        )}

        {isError && (
          <div className="flex items-center justify-between rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800">
            <span>Could not load sessions right now. Please try again.</span>
            <Button variant="danger" size="sm" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        )}

        {!isLoading && !isError && visibleSessions.length === 0 && (
          <div className="rounded-2xl border border-linen bg-white p-12 text-center shadow-soft">
            <h3 className="font-serif text-2xl text-ink">No sessions match this filter</h3>
            <p className="mt-1.5 text-sm text-stone-500">
              Try clearing your search or choosing another category.
            </p>
            <Button variant="outline" size="sm" className="mt-4" onClick={resetAllFilters}>
              Reset filters
            </Button>
          </div>
        )}

        {visibleSessions.length > 0 && (
          <>
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {visibleSessions.map((s) => (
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

                    <h3 className="mt-2.5 font-serif text-2xl font-medium leading-snug text-ink group-hover:text-forest">
                      {s.title}
                    </h3>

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

                    <p className="mt-3 line-clamp-2 flex-1 text-[13px] leading-relaxed text-stone-600">
                      {s.description}
                    </p>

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
                          "inline-flex h-9 shrink-0 items-center rounded-full px-4 text-xs font-semibold transition-smooth",
                          s.seats_available > 0
                            ? "bg-forest text-cream group-hover:bg-sage-700"
                            : "bg-linen text-stone-600"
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
      </section>

      {/* Explore by Intention */}
      <section className="space-y-5">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-olive">
            Explore by Intention
          </span>
          <h2 className="mt-1 font-serif text-3xl text-ink">
            Practices that meet you where you are
          </h2>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {INTENTIONS.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => {
                setRawSearch(item.query);
                setDebouncedSearch(item.query);
                setCategory("All");
                document.getElementById("sessions")?.scrollIntoView({ behavior: "smooth" });
              }}
              className="group rounded-2xl border border-linen bg-ivory/70 p-5 text-left transition-smooth hover:border-sage-400 hover:bg-white hover:shadow-soft"
            >
              <div className="font-serif text-xl text-ink group-hover:text-forest">
                {item.label}
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-stone-600">{item.desc}</p>
              <span className="mt-3 inline-flex items-center gap-1 text-[11px] font-semibold text-olive">
                Browse sessions <ArrowRight className="h-3 w-3" />
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* More Than a Marketplace / How Ahoum Works */}
      <section
        id="how-it-works"
        className="scroll-mt-20 grid grid-cols-1 gap-6 rounded-[1.75rem] border border-linen bg-ivory p-7 sm:p-10 lg:grid-cols-12"
      >
        <div className="lg:col-span-5">
          <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-olive">
            How Ahoum Works
          </span>
          <h2 className="mt-2 font-serif text-3xl leading-tight text-ink sm:text-4xl">
            More than a <em className="italic text-forest">marketplace</em>
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-stone-600">
            A quiet, trustworthy space where practitioners share live experiences without noise —
            protected by atomic seat reservations and private meeting links.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:col-span-7">
          {[
            {
              step: "01",
              title: "Choose your practice",
              text: "Search by keyword, intention, category, or format in seconds.",
            },
            {
              step: "02",
              title: "Reserve safely",
              text: "Seats are held atomically in PostgreSQL with transparent cancellation terms.",
            },
            {
              step: "03",
              title: "Join privately",
              text: "Confirmed guests unlock the live meeting link and .ics calendar invite.",
            },
          ].map((card) => (
            <div key={card.step} className="rounded-2xl border border-linen bg-white p-5">
              <div className="font-serif text-2xl text-terracotta-500">{card.step}</div>
              <div className="mt-2 font-serif text-lg text-ink">{card.title}</div>
              <p className="mt-1.5 text-xs leading-relaxed text-stone-600">{card.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Interactive Life Domains */}
      <InteractiveDomainsSection
        onSelectQuery={(q) => {
          setRawSearch(q);
          setDebouncedSearch(q);
          setCategory("All");
          document.getElementById("sessions")?.scrollIntoView({ behavior: "smooth" });
        }}
      />

      {/* Journey Timeline */}
      <JourneyTimelineSection />

      {/* Why Choose Ahoum? Deep Forest Strip */}
      <section className="overflow-hidden rounded-[1.75rem] bg-forest px-6 py-8 text-cream shadow-soft sm:px-10">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="font-serif text-2xl italic leading-snug sm:text-3xl lg:max-w-[180px]">
            Why Choose Ahoum?
          </div>
          <div className="grid flex-1 grid-cols-2 gap-4 sm:grid-cols-4 lg:gap-6">
            {[
              { icon: Zap, label: "Instant Booking", sub: "In seconds" },
              { icon: ShieldCheck, label: "Secure Payments", sub: "Via Razorpay" },
              { icon: HeartHandshake, label: "Small Groups", sub: "Guided with care" },
              { icon: MessageCircle, label: "Private Links", sub: "Confirmed guests only" },
            ].map(({ icon: Icon, label, sub }) => (
              <div key={label} className="flex items-start gap-2.5">
                <Icon className="mt-0.5 h-5 w-5 shrink-0 text-sage-200 stroke-[1.5]" />
                <div>
                  <div className="text-xs font-semibold text-cream">{label}</div>
                  <div className="text-[11px] text-sage-200">{sub}</div>
                </div>
              </div>
            ))}
          </div>
          <a
            href="#sessions"
            className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full bg-cream px-5 text-xs font-semibold text-forest transition-smooth hover:bg-ivory"
          >
            Explore Now <ArrowRight className="h-3.5 w-3.5" />
          </a>
        </div>
      </section>

      {/* FAQ Accordion */}
      <FaqSection />

      {/* Quiet Check */}
      <div className="flex items-center justify-center gap-2 text-xs text-stone-500">
        <CheckCircle2 className="h-3.5 w-3.5 text-olive" />
        <span>Come as you are. Leave a little lighter.</span>
        <Sparkles className="h-3.5 w-3.5 text-terracotta-500" />
      </div>
    </div>
  );
}
