import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  Feather,
  HeartHandshake,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  Users,
  Zap,
} from "lucide-react";
import { apiFetch } from "../api/client";
import { formatLocalDateTime, formatPrice, type Paginated, type SessionItem } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { BRAND_IMAGES } from "../lib/images";
import { cn, formatDuration, getInitials } from "../lib/utils";
import {
  FaqSection,
  InteractiveDomainsSection,
  JourneyTimelineSection,
} from "../components/LandingSections";
import { ErrorState } from "../components/ErrorState";
import { SessionCover } from "../components/SessionCover";
import { Button } from "../components/ui/button";
import { SessionCardSkeleton } from "../components/ui/skeleton";

export function CatalogPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["sessions-featured"],
    queryFn: ({ signal }) => apiFetch<Paginated<SessionItem>>("/api/sessions?page=1", { signal }),
  });

  const featuredSessions = (data?.results || []).slice(0, 3);

  return (
    <div className="space-y-14 sm:space-y-16">
      {/* 1. Editorial Brand Hero — soft rounded canvas with living animated backdrop */}
      <section className="relative overflow-hidden rounded-[24px] border border-linen/80 bg-ivory shadow-soft">
        {!heroImgFailed && (
          <img
            src={BRAND_IMAGES.heroDesktop}
            alt="Peaceful sunrise meditation overlooking misty mountains"
            onError={() => setHeroImgFailed(true)}
            className="animate-kenburns pointer-events-none absolute inset-0 h-full w-full object-cover object-right opacity-85"
          />
        )}

        {/* Ambient drifting botanical & warm-sun orbs */}
        <div
          aria-hidden="true"
          className="animate-drift-slow pointer-events-none absolute -left-24 -top-28 h-[420px] w-[420px] rounded-full bg-mist/40 blur-3xl sm:h-[540px] sm:w-[540px]"
        />
        <div
          aria-hidden="true"
          className="animate-drift-reverse pointer-events-none absolute -bottom-32 right-0 h-[380px] w-[380px] rounded-full bg-terracotta-400/25 blur-3xl sm:h-[520px] sm:w-[520px]"
        />

        {/* Large concentric breath rings */}
        <div
          aria-hidden="true"
          className="animate-breath-ring pointer-events-none absolute left-[72%] top-1/2 h-[360px] w-[360px] rounded-full border border-forest/15 sm:h-[560px] sm:w-[560px]"
        />
        <div
          aria-hidden="true"
          className="animate-breath-ring-delayed pointer-events-none absolute left-[72%] top-1/2 h-[240px] w-[240px] rounded-full border border-olive/20 sm:h-[380px] sm:w-[380px]"
        />

        <div
          className={cn(
            "pointer-events-none absolute inset-0",
            heroImgFailed
              ? "bg-ivory/60"
              : "bg-gradient-to-r from-cream via-cream/80 to-cream/15"
          )}
        />

        <div className="relative px-5 py-14 sm:px-10 sm:py-20 lg:px-14 lg:py-24">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.22em] text-olive">
              <Feather className="h-3.5 w-3.5" aria-hidden="true" />
              Your journey, your way
            </span>
            <h1 className="mt-4 font-serif text-5xl font-semibold leading-[1.03] tracking-tight text-ink sm:text-6xl lg:text-7xl">
              Understand yourself.{" "}
              <em className="font-medium italic text-forest">Find your direction.</em>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-stone-700 sm:text-lg">
              One connected space bringing together live human practitioners, self-guided practices,
              and thoughtful reflection—built to move at your own pace.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <Link to={user ? "/journey" : "/auth/done?mode=signup"} className="w-full sm:w-auto">
                <Button
                  size="lg"
                  className="w-full sm:w-auto"
                  rightIcon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}
                >
                  Begin your journey
                </Button>
              </Link>
              <Link to="/explore" className="w-full sm:w-auto">
                <Button variant="outline" size="lg" className="w-full bg-white sm:w-auto">
                  Explore experiences
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Three Ways to Grow — warm highlighted band with soft rounded pillar cards */}
      <section
        id="pillars"
        className="scroll-mt-20 space-y-7 rounded-[28px] border border-linen/80 bg-ivory/80 p-5 sm:p-8 lg:p-10"
      >
        <div className="max-w-2xl space-y-2">
          <span className="inline-flex rounded-full bg-terracotta-50 px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-brand-clay-text">
            One connected ecosystem
          </span>
          <h2 className="font-serif text-3xl font-semibold text-ink sm:text-4xl">
            Three ways to grow
          </h2>
          <p className="text-sm leading-relaxed text-stone-600 sm:text-base">
            Every form of support is clearly labeled so you always know whether you are booking a
            real person, practicing on your own, or reflecting with AI.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {/* Human Practitioners — crisp photography-friendly rounded card */}
          <article className="group flex flex-col justify-between overflow-hidden rounded-[20px] border border-linen border-t-4 border-t-forest bg-white shadow-soft transition-smooth hover:-translate-y-0.5 hover:shadow-lift">
            <div>
              <div className="aspect-[16/9] w-full overflow-hidden bg-ivory">
                <img
                  src={BRAND_IMAGES.practitionersEditorial}
                  alt="Two adults talking warmly over tea in a sunlit room"
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
              </div>
              <div className="space-y-3 p-6 pb-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-ivory px-3 py-1 text-xs font-semibold text-forest">
                    <Users className="h-3.5 w-3.5" aria-hidden="true" />
                    Human-led
                  </span>
                  <span className="text-xs font-medium text-olive">Available now</span>
                </div>
                <h3 className="font-serif text-2xl font-semibold text-ink">Human Practitioners</h3>
                <p className="text-sm leading-relaxed text-stone-600">
                  Join live breathwork, meditation, sound healing, and journaling sessions hosted by
                  real guides with transparent capacity and booking holds.
                </p>
              </div>
            </div>
            <div className="p-6 pt-5">
              <Link to="/practitioners" className="inline-block w-full sm:w-auto">
                <Button
                  variant="primary"
                  size="md"
                  className="w-full sm:w-auto"
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                >
                  Meet practitioners
                </Button>
              </Link>
            </div>
          </article>

          {/* Guided Practices — botanical sage-tinted rounded card */}
          <article className="group flex flex-col justify-between overflow-hidden rounded-[20px] border border-sage-200/70 border-t-4 border-t-olive bg-sage-50 shadow-soft transition-smooth hover:-translate-y-0.5 hover:shadow-lift">
            <div>
              <div className="aspect-[16/9] w-full overflow-hidden bg-sage-100">
                <img
                  src={BRAND_IMAGES.practicesStudio}
                  alt="Sunlit wellness room with linen cushions, tea, and eucalyptus"
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
              </div>
              <div className="space-y-3 p-6 pb-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold text-olive">
                    <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                    Self-guided
                  </span>
                  <span className="text-xs font-medium text-olive">Available now</span>
                </div>
                <h3 className="font-serif text-2xl font-semibold text-ink">Guided Practices</h3>
                <p className="text-sm leading-relaxed text-stone-600">
                  Short breathing timers and quiet journaling prompts you can save and revisit between
                  live gatherings.
                </p>
              </div>
            </div>
            <div className="p-6 pt-5">
              <Link to="/practices" className="inline-block w-full sm:w-auto">
                <Button
                  variant="outline"
                  size="md"
                  className="w-full bg-white sm:w-auto"
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                >
                  Begin a practice
                </Button>
              </Link>
            </div>
          </article>

          {/* AI Companion — warm cream editorial rounded card with living orb */}
          <article className="group flex flex-col justify-between overflow-hidden rounded-[20px] border border-linen border-t-4 border-t-brand-clay-text bg-white shadow-soft transition-smooth hover:-translate-y-0.5 hover:shadow-lift">
            <div>
              <div className="relative flex aspect-[16/9] w-full items-center justify-center overflow-hidden bg-gradient-to-br from-cream via-linen/60 to-mist/30">
                <div
                  aria-hidden="true"
                  className="animate-drift-slow absolute h-40 w-40 rounded-full bg-mist/45 blur-2xl"
                />
                <div
                  aria-hidden="true"
                  className="animate-breath-ring absolute left-1/2 top-1/2 h-28 w-28 rounded-full border border-brand-clay-text/25"
                />
                <div
                  aria-hidden="true"
                  className="animate-breath-ring-delayed absolute left-1/2 top-1/2 h-16 w-16 rounded-full border border-olive/30"
                />
                <Sparkles className="relative h-8 w-8 text-forest" aria-hidden="true" />
              </div>
              <div className="space-y-3 p-6 pb-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold text-forest">
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    AI-powered
                  </span>
                  <span className="text-xs font-medium text-olive">Preview</span>
                </div>
                <h3 className="font-serif text-2xl font-semibold text-ink">AI Companion</h3>
                <p className="text-sm leading-relaxed text-stone-600">
                  A private, clearly labeled conversational space for organizing thoughts—never
                  pretending to be a human guide or therapist.
                </p>
              </div>
            </div>
            <div className="p-6 pt-5">
              <Link to="/companion" className="inline-block w-full sm:w-auto">
                <Button
                  variant="outline"
                  size="md"
                  className="w-full bg-white sm:w-auto"
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                >
                  Start conversation
                </Button>
              </Link>
            </div>
          </article>
        </div>
      </section>

      {/* 3. Featured Live Experiences (Real API data, max 3) */}
      <section id="sessions" className="scroll-mt-20 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-linen pb-4">
          <div>
            <h2 className="font-serif text-3xl font-medium text-ink sm:text-4xl">
              Featured live experiences
            </h2>
            <p className="mt-1 text-xs text-stone-500">
              Upcoming gatherings led by human practitioners.
            </p>
          </div>
          <Link
            to="/explore"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-forest hover:underline"
          >
            View all in Explore <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        {isLoading && (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            <SessionCardSkeleton />
            <SessionCardSkeleton />
            <SessionCardSkeleton />
          </div>
        )}

        {isError && (
          <ErrorState
            message="We couldn't load featured sessions right now."
            onRetry={() => refetch()}
          />
        )}

        {!isLoading && !isError && featuredSessions.length > 0 && (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {featuredSessions.map((s) => (
              <Link
                key={s.id}
                to={`/sessions/${s.id}`}
                className="group flex flex-col overflow-hidden rounded-[20px] border border-linen bg-white shadow-soft transition-smooth hover:-translate-y-0.5 hover:border-olive hover:shadow-lift"
              >
                <SessionCover session={s} className="h-44 w-full" />

                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-center justify-between gap-2 text-xs text-stone-500">
                    <span className="flex items-center gap-2 truncate">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-ivory text-xs font-semibold text-forest">
                        {getInitials(s.creator_name)}
                      </span>
                      <span className="truncate font-medium text-ink">
                        {s.creator_name || "Ahoum Guide"}
                      </span>
                    </span>
                    <span className="shrink-0 font-medium text-olive">Human-led</span>
                  </div>

                  <h3 className="mt-2.5 font-serif text-2xl font-medium leading-snug text-ink group-hover:text-forest">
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

                  <p className="mt-3 line-clamp-2 flex-1 text-sm leading-relaxed text-stone-600">
                    {s.description}
                  </p>

                  <div className="mt-5 flex items-center justify-between border-t border-ivory pt-3.5">
                    <div>
                      <div className="font-serif text-xl font-semibold text-ink">
                        {formatPrice(s.price_paise)}
                      </div>
                      <div className="text-xs text-stone-500">
                        <Calendar className="mr-1 inline h-3.5 w-3.5 text-olive" aria-hidden="true" />
                        {formatLocalDateTime(s.starts_at)}
                      </div>
                    </div>
                    <span
                      className={cn(
                        "inline-flex min-h-[36px] shrink-0 items-center rounded-full px-4 text-xs font-semibold transition-smooth",
                        s.seats_available > 0
                          ? "bg-forest text-cream"
                          : "bg-linen text-stone-600"
                      )}
                    >
                      {s.seats_available > 0 ? "View" : "Waitlist"}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* 4. Explore by Intention / Life Domains */}
      <InteractiveDomainsSection
        onSelectQuery={(q) => navigate(`/explore?q=${encodeURIComponent(q)}`)}
      />

      {/* 5. How Your Journey Works */}
      <div id="how-it-works" className="scroll-mt-20">
        <JourneyTimelineSection />
      </div>

      {/* 6. Trust & Reliability Strip */}
      <section className="overflow-hidden rounded-[20px] bg-forest px-6 py-8 text-cream shadow-soft sm:px-10">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="font-serif text-2xl italic leading-snug sm:text-3xl lg:max-w-[200px]">
            Built with care & clarity
          </div>
          <div className="grid flex-1 grid-cols-2 gap-4 sm:grid-cols-4 lg:gap-6">
            {[
              { icon: Zap, label: "Atomic Booking", sub: "No double-booked seats" },
              { icon: ShieldCheck, label: "Verified Payments", sub: "Handled via Razorpay" },
              { icon: HeartHandshake, label: "Human & AI Clear", sub: "Never mixed together" },
              { icon: MessageCircle, label: "Private by Default", sub: "Confirmed guests only" },
            ].map(({ icon: Icon, label, sub }) => (
              <div key={label} className="flex items-start gap-2.5">
                <Icon className="mt-0.5 h-5 w-5 shrink-0 text-mist stroke-[1.5]" aria-hidden="true" />
                <div>
                  <div className="text-xs font-semibold text-cream">{label}</div>
                  <div className="text-xs text-mist">{sub}</div>
                </div>
              </div>
            ))}
          </div>
          <Link
            to="/explore"
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-full bg-cream px-5 text-xs font-semibold text-forest transition-smooth hover:bg-ivory"
          >
            Explore now <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </section>

      {/* 7. FAQ Accordion */}
      <FaqSection />

      {/* Quiet closing note */}
      <div className="flex items-center justify-center gap-2 text-xs text-stone-500">
        <CheckCircle2 className="h-4 w-4 text-olive" aria-hidden="true" />
        <span>Come as you are. Move at your own pace.</span>
      </div>
    </div>
  );
}
