import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Bookmark, CheckCircle2, Clock, Compass } from "lucide-react";
import { toast } from "sonner";
import { apiFetch, ApiError } from "../api/client";
import type { PracticeItem } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { EmptyState } from "../components/EmptyState";
import { ErrorState } from "../components/ErrorState";
import { Button } from "../components/ui/button";
import { Skeleton } from "../components/ui/skeleton";
import { cn } from "../lib/utils";

const MODALITY_TABS = [
  { id: "", label: "All" },
  { id: "breathwork", label: "Breathwork" },
  { id: "meditation", label: "Meditation" },
  { id: "journaling", label: "Journaling" },
  { id: "reflection", label: "Reflection" },
] as const;

const INTENTION_CHIPS = [
  { id: "", label: "Any intention" },
  { id: "calm", label: "Find calm" },
  { id: "focus", label: "Build focus" },
  { id: "reflect", label: "Reflect" },
  { id: "rest", label: "Rest & reset" },
] as const;

export function PracticesPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [modality, setModality] = useState("");
  const [intention, setIntention] = useState("");

  const { data: practices, isLoading, isError, refetch } = useQuery({
    queryKey: ["practices", user?.id ?? "anon"],
    queryFn: ({ signal }) => apiFetch<PracticeItem[]>("/api/practices", { signal }),
  });

  const saveMutation = useMutation({
    mutationFn: (slug: string) =>
      apiFetch<PracticeItem>(`/api/practices/${slug}/save`, { method: "POST" }),
    onSuccess: (updated) => {
      qc.invalidateQueries({ queryKey: ["practices"] });
      toast.success(updated.user_saved ? "Saved to your practices." : "Removed from saved.");
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : "Could not update saved state.");
    },
  });

  const visible = useMemo(() => {
    return (practices || []).filter((p) => {
      if (modality && p.modality !== modality) return false;
      if (intention && p.intention !== intention) return false;
      return true;
    });
  }, [practices, modality, intention]);

  return (
    <div className="space-y-8 pb-20 md:pb-8">
      <header className="space-y-2 border-b border-linen pb-6">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-ivory px-3 py-1 text-xs font-semibold text-olive">
          <Compass className="h-3.5 w-3.5" aria-hidden="true" />
          Self-guided library
        </span>
        <h1 className="font-serif text-4xl font-medium text-ink sm:text-5xl">
          Guided Practices
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-stone-600 sm:text-base">
          Short interactive breathing rhythms and quiet journaling guides you can practice on your
          own—clearly distinguished from live human sessions.
        </p>
      </header>

      {/* Modality switcher tabs */}
      <div className="space-y-3">
        <div
          className="scrollbar-none flex gap-2 overflow-x-auto pb-1"
          role="tablist"
          aria-label="Filter practices by modality"
        >
          {MODALITY_TABS.map((tab) => {
            const active = modality === tab.id;
            return (
              <button
                key={tab.id || "all"}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setModality(tab.id)}
                className={cn(
                  "min-h-[44px] shrink-0 rounded-full border px-4 text-sm font-medium transition-smooth",
                  active
                    ? "border-forest bg-forest text-cream"
                    : "border-linen bg-white text-stone-700 hover:border-olive"
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Intention chips */}
        <div className="flex flex-wrap gap-2">
          {INTENTION_CHIPS.map((chip) => {
            const active = intention === chip.id;
            return (
              <button
                key={chip.id || "any"}
                type="button"
                onClick={() => setIntention(chip.id)}
                className={cn(
                  "min-h-[36px] rounded-full px-3.5 text-xs font-medium transition-smooth",
                  active
                    ? "bg-ivory text-forest ring-1 ring-forest/40"
                    : "bg-transparent text-stone-600 hover:bg-ivory"
                )}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </div>

      {isLoading && (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="space-y-3 rounded-[20px] border border-linen bg-white p-6">
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-7 w-3/4" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ))}
        </div>
      )}

      {isError && (
        <ErrorState
          message="We couldn't load guided practices right now."
          onRetry={() => refetch()}
        />
      )}

      {!isLoading && !isError && visible.length === 0 && (
        <EmptyState
          message="No practices match these filters right now."
          action={
            <Button
              variant="outline"
              onClick={() => {
                setModality("");
                setIntention("");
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
            <article
              key={p.id}
              className="flex flex-col justify-between rounded-[20px] border border-linen bg-white p-6 shadow-soft transition-smooth hover:-translate-y-0.5 hover:border-olive hover:shadow-lift"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="rounded-full bg-ivory px-2.5 py-0.5 font-semibold capitalize text-forest">
                      {p.modality}
                    </span>
                    <span className="rounded-full border border-linen px-2.5 py-0.5 text-stone-600">
                      {p.format === "interactive" ? "Interactive" : "Text guide"}
                    </span>
                  </div>
                  {user && (
                    <button
                      type="button"
                      onClick={() => saveMutation.mutate(p.slug)}
                      aria-label={p.user_saved ? `Remove ${p.title} from saved` : `Save ${p.title}`}
                      className={cn(
                        "flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition-smooth",
                        p.user_saved
                          ? "border-forest bg-ivory text-forest"
                          : "border-linen bg-white text-stone-500 hover:border-olive"
                      )}
                    >
                      <Bookmark
                        className={cn("h-4 w-4", p.user_saved && "fill-current")}
                        aria-hidden="true"
                      />
                    </button>
                  )}
                </div>

                <h2 className="font-serif text-2xl font-medium text-ink">{p.title}</h2>
                <p className="text-sm leading-relaxed text-stone-600">{p.description}</p>

                <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-stone-500">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5 text-olive" aria-hidden="true" />
                    {p.duration_minutes} min
                  </span>
                  <span className="capitalize">{p.level}</span>
                  {p.user_completed_count > 0 && (
                    <span className="inline-flex items-center gap-1 font-medium text-forest">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Completed {p.user_completed_count}×
                    </span>
                  )}
                </div>
              </div>

              <Link to={`/practices/${p.slug}`} className="mt-5 inline-block">
                <Button
                  variant="primary"
                  size="md"
                  className="w-full"
                  rightIcon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}
                >
                  Begin practice
                </Button>
              </Link>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
